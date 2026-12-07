/**
 * WebRTC eşleme kodu. Sunucu yoktur: iki cihaz tanışma bilgisini QR kodla (ya da kopyala / yapıştır) değiş
 * tokuş eder. Tam SDP birkaç kilobayt olduğundan QR'a sığmaz; ilk bağlantı yalnız bir veri kanalıyla kurulur ve
 * onun SDP'sinden yalnız gerekenler paketlenir (~100 bayt): ICE kullanıcı adı / parolası, DTLS parmak izi
 * (SHA-256), rol ve yerel ağ adayları. Karşı taraf bunlardan geçerli bir SDP kurar. Görüntü izleri bağlantı
 * kurulduktan sonra veri kanalı üzerinden yeniden anlaşmayla eklenir. Yalnız aynı yerel ağ (dış sunucu yok).
 */

export type DescType = 'offer' | 'answer';

export interface Cand {
  /** IPv4 / IPv6 adresi ya da mDNS adı (xxxxxxxx-....local) */
  addr: string;
  port: number;
}

export interface Desc {
  type: DescType;
  /** oturum: cevap aynı teklife ait mi */
  sid: number;
  ufrag: string;
  pwd: string;
  /** 32 bayt SHA-256 */
  fp: Uint8Array;
  setup: 'actpass' | 'active' | 'passive';
  cands: Cand[];
}

const SETUPS = ['actpass', 'active', 'passive'] as const;
export const MAX_CANDS = 5;
/** Kodun başı (cevap kodları bunu taşır; bağlantıdaki teklif #rtc= ile gelir). */
export const CODE_PREFIX = 'ilmek-rtc:';

/** SDP metninden gerekli alanlar (yalnız UDP host / srflx adaylar). */
export function parseSdp(sdp: string, type: DescType, sid: number): Desc | null {
  const line = (k: string) => new RegExp(`^a=${k}:(.+)$`, 'm').exec(sdp)?.[1]?.trim();
  const ufrag = line('ice-ufrag');
  const pwd = line('ice-pwd');
  const fpl = /^a=fingerprint:sha-256 ([0-9A-Fa-f:]+)$/m.exec(sdp)?.[1];
  const setup = (line('setup') ?? 'actpass') as Desc['setup'];
  if (!ufrag || !pwd || !fpl) return null;
  const fp = Uint8Array.from(fpl.split(':').map((h) => parseInt(h, 16)));
  if (fp.length !== 32) return null;
  const cands: Cand[] = [];
  for (const m of sdp.matchAll(/^a=candidate:\S+ 1 udp \d+ (\S+) (\d+) typ (host|srflx)/gim)) {
    const addr = m[1] ?? '';
    const port = Number(m[2]);
    if (!addr || !port || cands.some((c) => c.addr === addr && c.port === port)) continue;
    cands.push({ addr, port });
    if (cands.length >= MAX_CANDS) break;
  }
  return { type, sid, ufrag, pwd, fp, setup: SETUPS.includes(setup) ? setup : 'actpass', cands };
}

/* ---------- ikili paket ---------- */

const UUID = /^([0-9a-f]{8})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{12})\.local$/i;

function ipv6Bytes(a: string): Uint8Array | null {
  const parts = a.split('::');
  if (parts.length > 2) return null;
  const head = parts[0] ? parts[0].split(':') : [];
  const tail = parts.length === 2 && parts[1] ? parts[1].split(':') : [];
  const fill = parts.length === 2 ? 8 - head.length - tail.length : 0;
  const groups = [...head, ...Array<string>(fill).fill('0'), ...tail];
  if (groups.length !== 8 || groups.some((g) => !/^[0-9a-f]{1,4}$/i.test(g))) return null;
  const out = new Uint8Array(16);
  groups.forEach((g, i) => {
    const v = parseInt(g, 16);
    out[i * 2] = v >> 8;
    out[i * 2 + 1] = v & 255;
  });
  return out;
}

function ipv6Text(b: Uint8Array): string {
  const g: string[] = [];
  for (let i = 0; i < 16; i += 2) g.push((((b[i] ?? 0) << 8) | (b[i + 1] ?? 0)).toString(16));
  return g.join(':');
}

const b64u = (u: Uint8Array): string => {
  let s = '';
  for (const b of u) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const unb64u = (s: string): Uint8Array | null => {
  try {
    const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
};

/** Paketi kısa metne çevirir (base64url). */
export function packDesc(d: Desc): string {
  const out: number[] = [];
  const ascii = (s: string) => {
    const b = new TextEncoder().encode(s).slice(0, 255);
    out.push(b.length, ...b);
  };
  out.push(0x10 | (d.type === 'answer' ? 0x08 : 0) | SETUPS.indexOf(d.setup));
  out.push((d.sid >>> 24) & 255, (d.sid >>> 16) & 255, (d.sid >>> 8) & 255, d.sid & 255);
  ascii(d.ufrag);
  ascii(d.pwd);
  out.push(...d.fp);
  const cs = d.cands.slice(0, MAX_CANDS);
  out.push(cs.length);
  for (const c of cs) {
    const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(c.addr);
    const uu = UUID.exec(c.addr);
    const v6 = c.addr.includes(':') ? ipv6Bytes(c.addr) : null;
    if (v4) out.push(4, ...v4.slice(1, 5).map(Number));
    else if (uu) {
      const hex = uu.slice(1, 6).join('');
      out.push(0x6d);
      for (let i = 0; i < 32; i += 2) out.push(parseInt(hex.slice(i, i + 2), 16));
    } else if (v6) out.push(6, ...v6);
    else {
      out.push(0x68);
      ascii(c.addr);
    }
    out.push(c.port >> 8, c.port & 255);
  }
  return b64u(Uint8Array.from(out));
}

/** Kısa metinden paket; bozuksa null. */
export function unpackDesc(s: string): Desc | null {
  const u = unb64u(s.trim().replace(new RegExp(`^${CODE_PREFIX}`), ''));
  if (!u || u.length < 40) return null;
  let i = 0;
  const byte = () => {
    if (i >= u.length) throw new Error('short');
    return u[i++] ?? 0;
  };
  const bytes = (n: number) => {
    if (i + n > u.length) throw new Error('short');
    const b = u.slice(i, i + n);
    i += n;
    return b;
  };
  const ascii = () => new TextDecoder().decode(bytes(byte()));
  try {
    const h = byte();
    if (h >> 4 !== 1) return null;
    const setup = SETUPS[h & 3];
    if (!setup) return null;
    const sid = ((byte() << 24) | (byte() << 16) | (byte() << 8) | byte()) >>> 0;
    const ufrag = ascii();
    const pwd = ascii();
    const fp = bytes(32);
    const n = byte();
    const cands: Cand[] = [];
    for (let k = 0; k < Math.min(n, MAX_CANDS); k++) {
      const kind = byte();
      let addr = '';
      if (kind === 4) addr = [...bytes(4)].join('.');
      else if (kind === 6) addr = ipv6Text(bytes(16));
      else if (kind === 0x6d) {
        const hx = [...bytes(16)].map((b) => b.toString(16).padStart(2, '0')).join('');
        addr = `${hx.slice(0, 8)}-${hx.slice(8, 12)}-${hx.slice(12, 16)}-${hx.slice(16, 20)}-${hx.slice(20)}.local`;
      } else if (kind === 0x68) addr = ascii();
      else return null;
      const port = (byte() << 8) | byte();
      cands.push({ addr, port });
    }
    if (!/^[\x21-\x7e]{4,256}$/.test(ufrag) || !/^[\x21-\x7e]{22,256}$/.test(pwd)) return null;
    return { type: h & 0x08 ? 'answer' : 'offer', sid, ufrag, pwd, fp, setup, cands };
  } catch {
    return null;
  }
}

/** Paketten yalnız veri kanalı içeren geçerli bir SDP kurar. */
export function buildSdp(d: Desc): string {
  const fp = [...d.fp].map((b) => b.toString(16).toUpperCase().padStart(2, '0')).join(':');
  const L = [
    'v=0',
    `o=- ${d.sid} 2 IN IP4 127.0.0.1`,
    's=-',
    't=0 0',
    'a=group:BUNDLE 0',
    'a=msid-semantic: WMS',
    'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
    'c=IN IP4 0.0.0.0',
  ];
  d.cands.forEach((c, i) => L.push(`a=candidate:${i + 1} 1 udp ${2122260223 - i * 256} ${c.addr} ${c.port} typ host`));
  L.push(
    `a=ice-ufrag:${d.ufrag}`,
    `a=ice-pwd:${d.pwd}`,
    'a=ice-options:trickle',
    `a=fingerprint:sha-256 ${fp}`,
    `a=setup:${d.setup}`,
    'a=mid:0',
    'a=sctp-port:5000',
    'a=max-message-size:262144',
  );
  if (d.cands.length) L.push('a=end-of-candidates');
  return L.join('\r\n') + '\r\n';
}
