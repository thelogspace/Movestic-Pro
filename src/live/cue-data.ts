import type { GraphNode, NodeDef, ParamDef, Params } from '../core/types';
import { clamp, lerp, rgb } from '../core/math';

/**
 * Sahne hafızası verisi (saf fonksiyonlar). Bir sahne, modül kimliği → ayar değerleri haritasıdır.
 * Yalnızca sayı, seçim, aç/kapa ve renk ayarları saklanır (metin, kod ve eğriler sahneye girmez).
 */
export const CUE_SLOTS = 8;
export type Cue = Record<string, Params>;
export type Cues = (Cue | null)[];

const cueable = (p: ParamDef): boolean => p.t === 'num' || p.t === 'sel' || p.t === 'bool' || p.t === 'col';
const HEX = /^#[0-9a-f]{6}$/i;

/** O anki ayarların anlık görüntüsü. */
export function snapshot(nodes: GraphNode[], defOf: (type: string) => NodeDef | undefined): Cue {
  const out: Cue = {};
  for (const n of nodes) {
    const d = defOf(n.type);
    if (!d) continue;
    const p: Params = {};
    for (const q of d.ps) if (cueable(q) && 'k' in q && n.p[q.k] !== undefined) p[q.k] = n.p[q.k] as number | string;
    if (Object.keys(p).length) out[n.id] = p;
  }
  return out;
}

const hex = (c: [number, number, number]): string =>
  '#' +
  c
    .map((x) =>
      Math.round(clamp(x, 0, 1) * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('');

/** Geçişin t (0–1) anındaki ayarlar: sayılar ve renkler doğrusal, seçim ve aç/kapa yarıda değişir. */
export function morph(from: Params, to: Params, ps: ParamDef[], t: number): Params {
  const out: Params = { ...from };
  for (const q of ps) {
    if (!cueable(q) || !('k' in q)) continue;
    const a = from[q.k];
    const b = to[q.k];
    if (b === undefined) continue;
    if (q.t === 'num') out[q.k] = lerp(Number(a ?? b), Number(b), t);
    else if (q.t === 'col') {
      const ca = rgb(a ?? b);
      const cb = rgb(b);
      out[q.k] = hex([lerp(ca[0], cb[0], t), lerp(ca[1], cb[1], t), lerp(ca[2], cb[2], t)]);
    } else out[q.k] = t >= 0.5 ? b : (a ?? b);
  }
  return out;
}

/** Dosyadan / depodan gelen sahne listesini doğrular: yalnız var olan modüller ve geçerli değerler kalır. */
export function normalizeCues(input: unknown, nodes: GraphNode[], defOf: (type: string) => NodeDef | undefined): Cues {
  const out: Cues = Array.from({ length: CUE_SLOTS }, () => null);
  if (!Array.isArray(input)) return out;
  const byId = new Map(nodes.map((n) => [n.id, n]));
  input.slice(0, CUE_SLOTS).forEach((raw, i) => {
    if (!raw || typeof raw !== 'object') return;
    const cue: Cue = {};
    for (const [id, ps] of Object.entries(raw as Record<string, unknown>)) {
      const n = byId.get(id);
      const d = n && defOf(n.type);
      if (!d || !ps || typeof ps !== 'object') continue;
      const p: Params = {};
      for (const q of d.ps) {
        if (!cueable(q) || !('k' in q)) continue;
        const v = (ps as Record<string, unknown>)[q.k];
        if (v === undefined) continue;
        if (q.t === 'col') {
          if (typeof v === 'string' && HEX.test(v)) p[q.k] = v;
        } else if (q.t === 'sel') p[q.k] = clamp(Number(v) | 0, 0, q.count - 1);
        else if (q.t === 'bool') p[q.k] = v ? 1 : 0;
        else if (isFinite(Number(v))) p[q.k] = Number(v);
      }
      if (Object.keys(p).length) cue[id] = p;
    }
    out[i] = Object.keys(cue).length ? cue : null;
  });
  return out;
}

/** Geçiş eğrisi (yavaş başla, yavaş bitir). */
export const ease = (t: number): number => {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
};
