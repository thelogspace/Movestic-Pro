/**
 * OSC 1.0 kodlama / çözme (açık belirtim; kendi kodumuz). Mesaj: adres, tür etiketi (",fis…"), argümanlar;
 * her alan 4 bayta tamamlanır, sayılar büyük uçlu (big-endian). Çözerken "#bundle" içindeki mesajlar düzleştirilir.
 * Saf fonksiyonlar (test edilir).
 */
export type OscArg = number | string;
export interface OscMsg {
  addr: string;
  args: OscArg[];
}

const enc = new TextEncoder();
const dec = new TextDecoder();
const pad4 = (n: number) => (n + 3) & ~3;

function oscString(s: string): Uint8Array {
  const b = enc.encode(s);
  const out = new Uint8Array(pad4(b.length + 1));
  out.set(b);
  return out;
}

/** Sayılar tamsayıysa ve int olarak isteniyorsa 'i', değilse 'f' (float32); yazı 's'. */
export function encodeOsc(addr: string, args: OscArg[], ints = false): Uint8Array {
  const tags = ',' + args.map((a) => (typeof a === 'string' ? 's' : ints && Number.isInteger(a) ? 'i' : 'f')).join('');
  const parts: Uint8Array[] = [oscString(addr), oscString(tags)];
  for (const a of args) {
    if (typeof a === 'string') parts.push(oscString(a));
    else {
      const b = new Uint8Array(4);
      const dv = new DataView(b.buffer);
      if (ints && Number.isInteger(a)) dv.setInt32(0, a, false);
      else dv.setFloat32(0, a, false);
      parts.push(b);
    }
  }
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

function readStr(b: Uint8Array, o: number): [string, number] {
  let e = o;
  while (e < b.length && b[e] !== 0) e++;
  if (e >= b.length) throw new Error('osc');
  return [dec.decode(b.subarray(o, e)), pad4(e + 1)];
}

/** Paketi çözer: tek mesaj ya da bundle (iç içe de olur). Bozuk pakette boş dizi. */
export function decodeOsc(b: Uint8Array, depth = 0): OscMsg[] {
  try {
    if (depth > 8 || b.length < 4) return [];
    const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    const [head, o0] = readStr(b, 0);
    if (head === '#bundle') {
      const out: OscMsg[] = [];
      let o = o0 + 8; // zaman etiketi
      while (o + 4 <= b.length) {
        const len = dv.getInt32(o, false);
        o += 4;
        if (len <= 0 || o + len > b.length) break;
        out.push(...decodeOsc(b.subarray(o, o + len), depth + 1));
        o += len;
      }
      return out;
    }
    if (!head.startsWith('/')) return [];
    let o = o0;
    let tags = ',';
    if (o < b.length) [tags, o] = readStr(b, o);
    const args: OscArg[] = [];
    for (const t of tags.slice(1)) {
      if (t === 'f') {
        args.push(dv.getFloat32(o, false));
        o += 4;
      } else if (t === 'i') {
        args.push(dv.getInt32(o, false));
        o += 4;
      } else if (t === 'd') {
        args.push(dv.getFloat64(o, false));
        o += 8;
      } else if (t === 'h') {
        args.push(Number(dv.getBigInt64(o, false)));
        o += 8;
      } else if (t === 's' || t === 'S') {
        let s: string;
        [s, o] = readStr(b, o);
        args.push(s);
      } else if (t === 'T') args.push(1);
      else if (t === 'F' || t === 'N') args.push(0);
      else if (t === 'b') {
        const n = dv.getInt32(o, false);
        o += 4 + pad4(n);
      } else if (t === 'm' || t === 'c' || t === 'r') o += 4;
      else break; // bilinmeyen tür: kalanı okunmaz
    }
    return [{ addr: head, args }];
  } catch {
    return [];
  }
}

/** Adres eşleşmesi: tam eşitlik, sonda "*" ile önek. */
export const oscMatch = (pattern: string, addr: string): boolean =>
  pattern.endsWith('*') ? addr.startsWith(pattern.slice(0, -1)) : pattern === addr;
