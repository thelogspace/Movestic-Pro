#!/usr/bin/env node
/**
 * ilmek köprüsü: tarayıcıdaki ilmek ile ağdaki OSC / Art-Net aygıtları arasında aracı.
 *
 * Tarayıcılar UDP gönderemez. Bu betik aynı bilgisayarda çalışır, ilmek'ten WebSocket ile gelen paketleri
 * UDP'ye aktarır (OSC: ışık masaları, Resolume, QLab, TouchOSC…; Art-Net: DMX düğümleri, LED denetleyicileri)
 * ve dinlemesi istenen UDP kapılarına gelen paketleri ilmek'e geri yollar.
 *
 * Çalıştırma (Node.js 18 ya da üstü, başka bir şey kurmak gerekmez):
 *   node ilmek-kopru.mjs
 *   node ilmek-kopru.mjs --port 8090 --origin http://localhost:5180
 *
 * Güvenlik: yalnız bu bilgisayardan (127.0.0.1) bağlanılır ve yalnız ilmek'in adreslerinden gelen sayfalar
 * kabul edilir; başka bir web sitesi köprüyü kullanamaz. Bağımlılık yok: Node'un kendi http, crypto ve dgram
 * modülleri. ilmek projesinin parçasıdır.
 */
import http from 'node:http';
import crypto from 'node:crypto';
import dgram from 'node:dgram';
import process from 'node:process';
import { Buffer } from 'node:buffer';

const args = process.argv.slice(2);
const opt = (k, d) => {
  const i = args.indexOf('--' + k);
  return i >= 0 && args[i + 1] ? args[i + 1] : d;
};
const PORT = Number(opt('port', 8090));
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

/** Dinlenen kapılar: kapı → soket */
const listeners = new Map();
const clients = new Set();

function listen(port) {
  if (listeners.has(port) || !(port > 0 && port < 65536)) return;
  const s = dgram.createSocket({ type: 'udp4', reuseAddr: true });
  s.on('error', (e) => console.error(`UDP ${port} dinlenemedi:`, e.message));
  s.on('message', (msg, rinfo) => {
    const text = JSON.stringify({ from: `${rinfo.address}:${rinfo.port}`, port, b: msg.toString('base64') });
    for (const c of clients) sendText(c, text);
  });
  s.bind(port, () => console.log(`UDP ${port} dinleniyor`));
  listeners.set(port, s);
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
  if (typeof m.listen === 'number') listen(m.listen);
  if (typeof m.to === 'string' && typeof m.b === 'string') {
    const i = m.to.lastIndexOf(':');
    const host = m.to.slice(0, i);
    const port = Number(m.to.slice(i + 1));
    if (!host || !(port > 0 && port < 65536)) return;
    udp.send(Buffer.from(m.b, 'base64'), port, host, (e) => e && console.error('gönderilemedi:', e.message));
  }
}

function attach(sock) {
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
  sendText(sock, JSON.stringify({ hello: 'ilmek-kopru', v: 1 }));
}

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
  res.end("ilmek köprüsü çalışıyor. ilmek'i açık tut; bu pencereyi kapatma.\n");
});
server.on('upgrade', (req, sock) => {
  // Origin yoksa (tarayıcı dışı) ya da 'null' ise (herhangi bir sitenin korumalı iframe'i) reddedilir
  const origin = String(req.headers.origin ?? '');
  const key = req.headers['sec-websocket-key'];
  if (!ORIGINS.has(origin) || typeof key !== 'string') {
    console.warn('reddedildi, kaynak:', origin);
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
  attach(sock);
  console.log('ilmek bağlandı:', origin);
});
server.listen(PORT, '127.0.0.1', () => {
  console.log(`ilmek köprüsü hazır: ws://127.0.0.1:${PORT}`);
  console.log("ilmek'te OSC ya da Art-Net modülü kullanınca kendiliğinden bağlanır. Durdurmak için Ctrl+C.");
});
