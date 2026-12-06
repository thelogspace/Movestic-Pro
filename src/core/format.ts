/** Ayar değerini kısa gösterir. */
export function fmt(v: unknown, step?: number): string {
  const x = Number(v);
  if (!isFinite(x)) return '0';
  if (step !== undefined && step >= 1) return String(Math.round(x));
  const a = Math.abs(x);
  return a >= 100 ? x.toFixed(0) : a >= 10 ? x.toFixed(1) : a > 0 && a < 0.1 ? x.toFixed(3) : x.toFixed(2);
}

export function mmss(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}

export function stamp(d = new Date()): string {
  const p = (x: number) => String(x).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}
