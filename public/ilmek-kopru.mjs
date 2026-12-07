#!/usr/bin/env node
/**
 * ilmek köprüsü: tarayıcıdaki ilmek ile ağdaki OSC / Art-Net aygıtları arasında aracı.
 *
 * Tarayıcılar UDP gönderemez. Bu betik aynı bilgisayarda çalışır, ilmek'ten WebSocket ile gelen paketleri
 * UDP'ye aktarır (OSC: ışık masaları, Resolume, QLab, TouchOSC…; Art-Net: DMX düğümleri, LED denetleyicileri)
 * ve dinlemesi istenen UDP kapılarına (gerekirse sACN çoklu yayın gruplarına) gelen paketleri ilmek'e geri yollar.
 *
 * Çalıştırma (Node.js 18 ya da üstü, başka bir şey kurmak gerekmez):
 *   node ilmek-kopru.mjs
 *   node ilmek-kopru.mjs --port 8090 --origin http://localhost:5180
 *   node ilmek-kopru.mjs --lan          (telefon ve tabletler de aynı ağdan bağlanır)
 *
 * Güvenlik: normalde yalnız bu bilgisayardan (127.0.0.1) bağlanılır ve yalnız ilmek'in adreslerinden gelen
 * sayfalar kabul edilir; başka bir web sitesi köprüyü kullanamaz. --lan ile ayrıca yerel ağda şifreli
 * (wss, TLS) bir kapı açılır: oraya yalnız eşleme anahtarını bilen ilmek sayfaları bağlanır. Sertifika ilk
 * çalıştırmada bu bilgisayarda üretilir (kendinden imzalı, ECDSA P-256), anahtarla birlikte
 * ilmek-kopru-lan.json dosyasında durur; silinirse yenisi üretilir ve cihazlar yeniden eşlenir.
 * Bağımlılık yok: Node'un kendi http, https, crypto, os ve dgram modülleri. ilmek projesinin parçasıdır.
 */
import http from 'node:http';
import https from 'node:https';
import crypto from 'node:crypto';
import dgram from 'node:dgram';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { Buffer } from 'node:buffer';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const opt = (k, d) => {
  const i = args.indexOf('--' + k);
  return i >= 0 && args[i + 1] ? args[i + 1] : d;
};
const PORT = Number(opt('port', 8090));
const LAN = args.includes('--lan');
const LAN_PORT = Number(opt('lan-port', PORT + 1));
/** Telefonun eşlemeden sonra döneceği ilmek adresi */
const APP = opt('app', 'https://thelogspace.github.io/Movestic-Pro/');
const ORIGINS = new Set([
  'https://thelogspace.github.io',
  'http://localhost:5180',
  'http://127.0.0.1:5180',
  'http://localhost:4173',
  ...String(opt('origin', '')).split(',').filter(Boolean),
]);
const MAX_FRAME = 1 << 20;

const udp = dgram.createSocket({ type: 'udp4', reuseAddr: true });
udp.on('error', (e) => console.error('UDP hata:', e.message));
udp.bind(0, () => udp.setBroadcast(true));

/** Dinlenen kapılar: kapı → { soket, çoklu yayın grupları } */
const listeners = new Map();
const clients = new Set();

/** Kapıyı dinler; grup verilirse (sACN: 239.255.x.y) o çoklu yayın grubuna da katılır. */
function listen(port, group) {
  if (!(port > 0 && port < 65536)) return;
  const okGroup = typeof group === 'string' && /^239\.255\.\d{1,3}\.\d{1,3}$/.test(group);
  let e = listeners.get(port);
  if (!e) {
    const s = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    e = { s, groups: new Set(), bound: false };
    listeners.set(port, e);
    s.on('error', (err) => console.error(`UDP ${port} dinlenemedi:`, err.message));
    s.on('message', (msg, rinfo) => {
      const text = JSON.stringify({ from: `${rinfo.address}:${rinfo.port}`, port, b: msg.toString('base64') });
      for (const c of clients) sendText(c, text);
    });
    const ent = e;
    s.bind(port, () => {
      ent.bound = true;
      console.log(`UDP ${port} dinleniyor`);
      for (const g of ent.groups) join(ent.s, g);
    });
  }
  if (okGroup && !e.groups.has(group)) {
    e.groups.add(group);
    if (e.bound) join(e.s, group);
  }
}

/** Çoklu yayın grubuna bütün IPv4 arayüzlerinden katılır (hangi ağ kartından geleceği bilinmez). */
function join(s, group) {
  const ifs = [];
  for (const list of Object.values(os.networkInterfaces()))
    for (const a of list ?? []) if (a.family === 'IPv4' && !a.internal) ifs.push(a.address);
  for (const ip of ifs.length ? ifs : [undefined]) {
    try {
      s.addMembership(group, ip);
    } catch {
      /* bu arayüzde katılamadı */
    }
  }
  console.log(`sACN grubu: ${group}`);
}

/* ---------- WebSocket (RFC 6455, yalnız gereken kadarı) ---------- */
function sendText(sock, text) {
  const data = Buffer.from(text);
  const n = data.length;
  const head = n < 126 ? Buffer.from([0x81, n]) : n < 65536 ? Buffer.alloc(4) : Buffer.alloc(10);
  if (n >= 126 && n < 65536) {
    head[0] = 0x81;
    head[1] = 126;
    head.writeUInt16BE(n, 2);
  } else if (n >= 65536) {
    head[0] = 0x81;
    head[1] = 127;
    head.writeBigUInt64BE(BigInt(n), 2);
  }
  if (!sock.destroyed) sock.write(Buffer.concat([head, data]));
}

function onMessage(text) {
  let m;
  try {
    m = JSON.parse(text);
  } catch {
    return;
  }
  if (typeof m.listen === 'number') listen(m.listen, m.group);
  if (typeof m.to === 'string' && typeof m.b === 'string') {
    const i = m.to.lastIndexOf(':');
    const host = m.to.slice(0, i);
    const port = Number(m.to.slice(i + 1));
    if (!host || !(port > 0 && port < 65536)) return;
    udp.send(Buffer.from(m.b, 'base64'), port, host, (e) => e && console.error('gönderilemedi:', e.message));
  }
}

function attach(sock, lan) {
  clients.add(sock);
  let buf = Buffer.alloc(0);
  let parts = [];
  sock.on('data', (chunk) => {
    buf = Buffer.concat([buf, chunk]);
    for (;;) {
      if (buf.length < 2) return;
      const fin = (buf[0] & 0x80) !== 0;
      const op = buf[0] & 0x0f;
      const masked = (buf[1] & 0x80) !== 0;
      let len = buf[1] & 0x7f;
      let o = 2;
      if (len === 126) {
        if (buf.length < 4) return;
        len = buf.readUInt16BE(2);
        o = 4;
      } else if (len === 127) {
        if (buf.length < 10) return;
        len = Number(buf.readBigUInt64BE(2));
        o = 10;
      }
      if (len > MAX_FRAME || !masked) return sock.destroy();
      if (buf.length < o + 4 + len) return;
      const mask = buf.subarray(o, o + 4);
      const data = Buffer.from(buf.subarray(o + 4, o + 4 + len));
      for (let i = 0; i < data.length; i++) data[i] ^= mask[i & 3];
      buf = buf.subarray(o + 4 + len);
      if (op === 0x8) return sock.end(Buffer.from([0x88, 0]));
      if (op === 0x9) {
        sock.write(Buffer.concat([Buffer.from([0x8a, data.length]), data]));
        continue;
      }
      if (op === 0x1 || op === 0x0) {
        parts.push(data);
        if (fin) {
          onMessage(Buffer.concat(parts).toString());
          parts = [];
        }
      }
    }
  });
  sock.on('close', () => clients.delete(sock));
  sock.on('error', () => clients.delete(sock));
  // yerel bağlantıya telefon eşleme adresleri de söylenir (QR için); yerel ağdakine söylenmez
  sendText(sock, JSON.stringify({ hello: 'ilmek-kopru', v: 3, lan: lan ? [] : lanLinks() }));
}

/** WebSocket el sıkışması (RFC 6455). Kaynak ilmek'in adreslerinden biri olmalı; yerel ağ kapısında anahtar da. */
function upgrade(req, sock, lan) {
  // Origin yoksa (tarayıcı dışı) ya da 'null' ise (herhangi bir sitenin korumalı iframe'i) reddedilir
  const origin = String(req.headers.origin ?? '');
  const key = req.headers['sec-websocket-key'];
  if (!ORIGINS.has(origin) || typeof key !== 'string' || (lan && !tokenOk(req.url))) {
    console.warn('reddedildi, kaynak:', origin, lan ? '(yerel ağ)' : '');
    sock.end('HTTP/1.1 403 Forbidden\r\n\r\n');
    return;
  }
  const accept = crypto
    .createHash('sha1')
    .update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
    .digest('base64');
  sock.write(
    'HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' +
      `Sec-WebSocket-Accept: ${accept}\r\n\r\n`,
  );
  sock.setNoDelay(true);
  attach(sock, lan);
  console.log(lan ? 'cihaz bağlandı (yerel ağ):' : 'ilmek bağlandı:', origin, lan ? sock.remoteAddress : '');
}

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
  res.end("ilmek köprüsü çalışıyor. ilmek'i açık tut; bu pencereyi kapatma.\n");
});
server.on('upgrade', (req, sock) => upgrade(req, sock, false));
server.listen(PORT, '127.0.0.1', () => {
  console.log(`ilmek köprüsü hazır: ws://127.0.0.1:${PORT}`);
  console.log("ilmek'te OSC ya da Art-Net modülü kullanınca kendiliğinden bağlanır. Durdurmak için Ctrl+C.");
});

/* ---------- Yerel ağ kapısı (--lan): kendinden imzalı sertifika + eşleme anahtarı ---------- */

/** Bu bilgisayarın yerel ağ IPv4 adresleri (sanal / bağlantı-yerel olanlar sona). */
function lanIPs() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces()))
    for (const a of list ?? []) if (a.family === 'IPv4' && !a.internal) out.push(a.address);
  const priv = (ip) => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip);
  return out.sort((a, b) => Number(priv(b)) - Number(priv(a)));
}

// DER (X.690) kodlayıcı: sertifika için gereken kadarı
function der(tag, ...parts) {
  const body = Buffer.concat(parts);
  const n = body.length;
  let len;
  if (n < 128) len = Buffer.from([n]);
  else {
    const b = [];
    for (let v = n; v > 0; v >>= 8) b.unshift(v & 0xff);
    len = Buffer.from([0x80 | b.length, ...b]);
  }
  return Buffer.concat([Buffer.from([tag]), len, body]);
}
const seq = (...p) => der(0x30, ...p);
function oid(s) {
  const a = s.split('.').map(Number);
  const out = [40 * a[0] + a[1]];
  for (const v of a.slice(2)) {
    const b = [v & 0x7f];
    for (let x = v >>> 7; x > 0; x >>>= 7) b.unshift((x & 0x7f) | 0x80);
    out.push(...b);
  }
  return der(0x06, Buffer.from(out));
}
function uint(buf) {
  let b = buf;
  while (b.length > 1 && b[0] === 0 && !(b[1] & 0x80)) b = b.subarray(1);
  return der(0x02, b[0] & 0x80 ? Buffer.concat([Buffer.from([0]), b]) : b);
}
const time = (d) => {
  const z = d.toISOString().replace(/[-:T]/g, '').slice(2, 14) + 'Z'; // YYMMDDhhmmssZ (2049'a kadar)
  return der(0x17, Buffer.from(z));
};
const name = (cn) => seq(der(0x31, seq(oid('2.5.4.3'), der(0x0c, Buffer.from(cn)))));

/** Kendinden imzalı sunucu sertifikası (ECDSA P-256 + SHA-256, 397 gün, adlar: localhost + yerel IP'ler). */
export function makeCert(ips, days = 397) {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const alg = seq(oid('1.2.840.10045.4.3.2'));
  const now = Date.now();
  const san = seq(
    der(0x82, Buffer.from('localhost')),
    ...ips.map((ip) => der(0x87, Buffer.from(ip.split('.').map(Number)))),
  );
  const exts = der(
    0xa3,
    seq(
      seq(oid('2.5.29.17'), der(0x04, san)),
      seq(oid('2.5.29.37'), der(0x04, seq(oid('1.3.6.1.5.5.7.3.1')))),
      seq(oid('2.5.29.19'), der(0x04, seq())),
    ),
  );
  const tbs = seq(
    der(0xa0, uint(Buffer.from([2]))),
    uint(crypto.randomBytes(16)),
    alg,
    name('ilmek-kopru'),
    seq(time(new Date(now - 3600e3)), time(new Date(now + days * 864e5))),
    name('ilmek-kopru'),
    publicKey.export({ type: 'spki', format: 'der' }),
    exts,
  );
  const sig = crypto.sign('sha256', tbs, privateKey);
  const cert = seq(tbs, alg, der(0x03, Buffer.from([0]), sig));
  const pem = `-----BEGIN CERTIFICATE-----\n${cert.toString('base64').replace(/.{64}/g, '$&\n').trim()}\n-----END CERTIFICATE-----\n`;
  return { key: privateKey.export({ type: 'pkcs8', format: 'pem' }), cert: pem };
}

const STORE = path.join(path.dirname(fileURLToPath(import.meta.url)), 'ilmek-kopru-lan.json');
let TOKEN = '';

/** Sertifika ve anahtar: dosyada varsa, süresi dolmadıysa ve IP'ler değişmediyse aynısı; yoksa yenisi. */
function lanIdentity(ips) {
  try {
    const j = JSON.parse(fs.readFileSync(STORE, 'utf8'));
    const x = new crypto.X509Certificate(j.cert);
    const left = new Date(x.validTo).getTime() - Date.now();
    const names = String(x.subjectAltName ?? '');
    if (left > 7 * 864e5 && ips.every((ip) => names.includes(`IP Address:${ip}`)) && /^[0-9a-f]{32}$/.test(j.token))
      return j;
  } catch {
    /* yok ya da bozuk: yenisi üretilir */
  }
  let token = '';
  try {
    token = JSON.parse(fs.readFileSync(STORE, 'utf8')).token; // anahtar korunur: eşli cihazlar bağlı kalır
  } catch {
    /* ilk kez */
  }
  if (!/^[0-9a-f]{32}$/.test(token)) token = crypto.randomBytes(16).toString('hex');
  const j = { ...makeCert(ips), token };
  fs.writeFileSync(STORE, JSON.stringify(j, null, 2), { mode: 0o600 });
  console.log('yeni sertifika üretildi:', STORE);
  return j;
}

function tokenOk(url) {
  const a = Buffer.from(new URL(String(url ?? '/'), 'https://x').searchParams.get('k') ?? '');
  const b = Buffer.from(TOKEN);
  return b.length > 0 && a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** Yerel ağ adresleri (telefon bu sayfayı açar, sertifikayı onaylar, ilmek'e döner). */
export const lanLinks = () => (LAN && TOKEN ? lanIPs().map((ip) => `https://${ip}:${LAN_PORT}/?k=${TOKEN}`) : []);

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function pairPage(host) {
  const back = `${APP.split('#')[0]}#kopru=${host}~${TOKEN}`;
  return `<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ilmek köprüsü</title>
<style>body{font:17px/1.5 system-ui,sans-serif;background:#16131b;color:#ece2cf;margin:0;display:grid;place-items:center;min-height:100vh}main{max-width:420px;padding:24px}a{display:block;text-align:center;background:#ff7a59;color:#1a0f0b;font-weight:700;padding:16px;border-radius:14px;text-decoration:none;margin:22px 0 12px}small{color:#a99f8f}</style>
<main><h1>ilmek köprüsü hazır</h1><p>Bu cihaz köprüye bağlanabilir. ilmek'e dön; OSC ve Art-Net modülleri bu bilgisayar üzerinden ağa çıkar.</p>
<a href="${esc(back)}">ilmek'e dön</a><small>The bridge is ready: go back to ilmek. ${esc(host)}</small></main></html>`;
}

if (LAN) {
  const ips = lanIPs();
  const id = lanIdentity(ips);
  TOKEN = id.token;
  const lan = https.createServer({ key: id.key, cert: id.cert }, (req, res) => {
    if (!tokenOk(req.url)) {
      res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' });
      res.end("Eşleme anahtarı yok ya da yanlış. Bilgisayardaki ilmek'te Köprü › Telefonu bağla QR'ını okut.\n");
      return;
    }
    res.writeHead(200, {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'referrer-policy': 'no-referrer',
    });
    res.end(pairPage(String(req.headers.host ?? '')));
  });
  lan.on('upgrade', (req, sock) => upgrade(req, sock, true));
  lan.on('tlsClientError', () => {
    /* sertifika henüz onaylanmadı: tarayıcı bağlantıyı keser, olağan */
  });
  lan.listen(LAN_PORT, '0.0.0.0', () => {
    console.log(`yerel ağ kapısı (wss) hazır: ${LAN_PORT}. Telefonda şu adreslerden birini aç`);
    console.log("(ya da bilgisayardaki ilmek'te OSC / Art-Net modülü › Köprü › QR'ı okut):");
    for (const u of lanLinks()) console.log('  ' + u);
    console.log('Tarayıcı sertifika uyarısı verirse "Gelişmiş › Devam et" de: sertifika bu bilgisayarda üretildi.');
  });
}
