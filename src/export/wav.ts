/** WAV (16 bit PCM) yazıcı ve döngülü ses kesiti. Saf fonksiyonlar. */

/** t0'dan başlayan sec saniyelik kesit; ses döngüde çaldığı için sona gelince başa sarar. */
export function sliceLoop(chs: readonly Float32Array[], rate: number, t0: number, sec: number): Float32Array[] {
  const n = Math.max(0, Math.round(sec * rate));
  return chs.map((c) => {
    const out = new Float32Array(n);
    const len = c.length;
    if (!len) return out;
    let idx = ((Math.floor(t0 * rate) % len) + len) % len;
    for (let i = 0; i < n; i++) {
      out[i] = c[idx] ?? 0;
      if (++idx >= len) idx = 0;
    }
    return out;
  });
}

export function encodeWav(chs: readonly Float32Array[], rate: number): Uint8Array<ArrayBuffer> {
  const ch = Math.max(1, chs.length);
  const n = chs[0]?.length ?? 0;
  const data = n * ch * 2;
  const b = new Uint8Array(44 + data);
  const v = new DataView(b.buffer);
  const str = (o: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i));
  };
  str(0, 'RIFF');
  v.setUint32(4, 36 + data, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, ch, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * ch * 2, true);
  v.setUint16(32, ch * 2, true);
  v.setUint16(34, 16, true);
  str(36, 'data');
  v.setUint32(40, data, true);
  let o = 44;
  for (let i = 0; i < n; i++)
    for (let c = 0; c < ch; c++) {
      const s = Math.max(-1, Math.min(1, chs[c]?.[i] ?? 0));
      v.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      o += 2;
    }
  return b;
}
