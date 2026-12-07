/**
 * Zaman çizelgesi verisi (anahtar kareler). Saf fonksiyonlar, test edilir.
 * Her iz bir modülün bir sayısal ayarıdır: anahtar "modülKimliği|ayar". Anahtar kare: zaman (sn), değer,
 * kendinden sonraki parçanın yumuşatması. Zaman çizelgesi proje zamanından türetilir (döngü / bir kez / gidip gel).
 */
export interface Key {
  t: number;
  v: number;
  /** sonraki anahtara geçiş: 0 doğrusal, 1 yumuşak, 2 hızlanarak, 3 yavaşlayarak, 4 basamak (bekle) */
  e: number;
}
export interface Anim {
  /** süre (sn) */
  len: number;
  /** 0 döngü, 1 bir kez (sonda kalır), 2 gidip gel */
  mode: number;
  tracks: Record<string, Key[]>;
}

export const EASES = 5;
export const MAX_LEN = 600;
export const MIN_LEN = 0.5;
export const MAX_KEYS = 256;
/** Bu kadar yakın iki anahtar aynı sayılır (yaklaşık bir kare). */
export const KEY_EPS = 1 / 30;

export const emptyAnim = (): Anim => ({ len: 10, mode: 0, tracks: {} });
export const trackId = (node: string, param: string): string => node + '|' + param;

/** Parça içi oran (0–1) yumuşatmayla. */
export function easeK(e: number, x: number): number {
  switch (e) {
    case 1:
      return x * x * (3 - 2 * x);
    case 2:
      return x * x * x;
    case 3: {
      const y = 1 - x;
      return 1 - y * y * y;
    }
    case 4:
      return 0;
    default:
      return x;
  }
}

/** Proje zamanından zaman çizelgesi zamanı. */
export function animTime(time: number, len: number, mode: number): number {
  const L = Math.max(len, MIN_LEN);
  if (time <= 0) return 0;
  if (mode === 1) return Math.min(time, L);
  if (mode === 2) {
    const k = time % (2 * L);
    return k > L ? 2 * L - k : k;
  }
  return time % L;
}

/** İzin t anındaki değeri (anahtarlar zamana göre sıralı). İlkinden önce ilki, sonuncusundan sonra sonuncusu. */
export function sample(keys: readonly Key[], t: number): number {
  const n = keys.length;
  const a0 = keys[0];
  if (!a0) return 0;
  if (n === 1 || t <= a0.t) return a0.v;
  const last = keys[n - 1] as Key;
  if (t >= last.t) return last.v;
  // ikili arama: t'yi içeren parça
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if ((keys[m] as Key).t <= t) lo = m;
    else hi = m;
  }
  const a = keys[lo] as Key;
  const b = keys[hi] as Key;
  const d = b.t - a.t;
  const x = d > 1e-9 ? (t - a.t) / d : 1;
  return a.v + (b.v - a.v) * easeK(a.e, x);
}

/** t'ye en yakın anahtarın sırası (eps içinde değilse -1). */
export function keyAt(keys: readonly Key[], t: number, eps = KEY_EPS): number {
  let best = -1;
  let bd = eps;
  keys.forEach((k, i) => {
    const d = Math.abs(k.t - t);
    if (d <= bd) {
      bd = d;
      best = i;
    }
  });
  return best;
}

/** Anahtar ekler ya da (yakınında varsa) değerini değiştirir; sıralı yeni dizi döner. Yeni anahtar önceki parçanın yumuşatmasını alır. */
export function setKey(keys: readonly Key[], t: number, v: number, e?: number): Key[] {
  const i = keyAt(keys, t);
  const out = keys.map((k) => ({ ...k }));
  if (i >= 0) {
    const k = out[i] as Key;
    k.v = v;
    if (e !== undefined) k.e = e;
    return out;
  }
  if (out.length >= MAX_KEYS) return out;
  let prevE = 1;
  for (const k of out) if (k.t < t) prevE = k.e;
  out.push({ t, v, e: e ?? prevE });
  return out.sort((a, b) => a.t - b.t);
}

/** Anahtarı taşır (sıra korunarak yeniden sıralanır); yeni sırasını döndürür. */
export function moveKey(keys: Key[], i: number, t: number): number {
  const k = keys[i];
  if (!k) return i;
  k.t = Math.min(Math.max(t, 0), MAX_LEN);
  keys.sort((a, b) => a.t - b.t);
  return keys.indexOf(k);
}

const num = (v: unknown, d: number): number => {
  const x = Number(v);
  return Number.isFinite(x) ? x : d;
};

/**
 * Dışarıdan gelen veriyi doğrular: yalnız var olan modüllerin sayısal ayarlarının izleri kalır, değerler
 * ayarın sınırına kısılır, anahtarlar sıralanır. Boşsa null.
 */
export function normalizeAnim(
  raw: unknown,
  numParam: (node: string, param: string) => { min: number; max: number } | null,
): Anim | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const out = emptyAnim();
  out.len = Math.min(Math.max(num(r.len, 10), MIN_LEN), MAX_LEN);
  out.mode = Math.min(Math.max(num(r.mode, 0) | 0, 0), 2);
  const tr = r.tracks && typeof r.tracks === 'object' ? (r.tracks as Record<string, unknown>) : {};
  for (const [id, list] of Object.entries(tr)) {
    const bar = id.indexOf('|');
    if (bar < 1 || !Array.isArray(list)) continue;
    const p = numParam(id.slice(0, bar), id.slice(bar + 1));
    if (!p) continue;
    const keys: Key[] = [];
    for (const k of list.slice(0, MAX_KEYS)) {
      if (!k || typeof k !== 'object') continue;
      const o = k as Record<string, unknown>;
      const t = num(o.t, NaN);
      const v = num(o.v, NaN);
      if (!Number.isFinite(t) || !Number.isFinite(v)) continue;
      keys.push({
        t: Math.min(Math.max(t, 0), MAX_LEN),
        v: Math.min(Math.max(v, p.min), p.max),
        e: Math.min(Math.max(num(o.e, 0) | 0, 0), EASES - 1),
      });
    }
    keys.sort((a, b) => a.t - b.t);
    if (keys.length) out.tracks[id] = keys;
  }
  const changed = out.len !== 10 || out.mode !== 0;
  return Object.keys(out.tracks).length || changed ? out : null;
}
