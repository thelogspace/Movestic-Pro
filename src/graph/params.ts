import type {
  ActParam,
  BoolParam,
  ColParam,
  CurveParam,
  FileParam,
  GroupParam,
  InputDef,
  NumParam,
  ParamDef,
  PortType,
  SelParam,
  TextParam,
  ValueParam,
  When,
} from '../core/types';

/** Ayar tanımı kısayolları. Etiketler i18n'den gelir: nodes.<modül>.p.<anahtar> */
export const N = (k: string, min: number, max: number, v: number, step = 0.01, when?: When): NumParam => ({
  k,
  t: 'num',
  min,
  max,
  v,
  step,
  when,
});
export const S = (k: string, count: number, v = 0, when?: When): SelParam => ({ k, t: 'sel', count, v, when });
export const C = (k: string, v: string, when?: When): ColParam => ({ k, t: 'col', v, when });
export const B = (k: string, v = 0, when?: When): BoolParam => ({ k, t: 'bool', v, when });
export const X = (k: string, v: string, when?: When): TextParam => ({ k, t: 'text', v, when });
/** Tek satırlık yazı (ağ adresi, IP). */
export const XL = (k: string, v: string, when?: When): TextParam => ({ k, t: 'text', v, when, line: true });
/** Kod alanı (özel shader). */
export const Code = (k: string, v: string): TextParam => ({ k, t: 'text', v, code: true });
export const K = (k: string, v: string, when?: When): CurveParam => ({ k, t: 'curve', v, when });
export const F = (k: string, acc: string, when?: When): FileParam => ({ k, t: 'file', acc, when });
export const A = (k: string, when?: When, ic?: string): ActParam => ({ k, t: 'act', when, ic });
/** Grup başlığı; etiketi groups.<anahtar> */
export const Grp = (k: string, closed = false): GroupParam => ({ k, t: 'grp', closed });
export const I = (t: PortType): InputDef => ({ t });
export const IMG: InputDef[] = [I('img')];

export const hasValue = (p: ParamDef): p is ValueParam =>
  p.t === 'num' || p.t === 'sel' || p.t === 'col' || p.t === 'bool' || p.t === 'text' || p.t === 'curve';

/** Eğri nokta sayısı (eşit aralıklı, t = 0 … 1). */
export const CURVE_N = 8;
/** Eğri metnini CURVE_N sayıya çevirir; bozuk / eksik değerler varsayılandan (yoksa 1) tamamlanır, 0–1'e kırpılır. */
export function curveVals(s: unknown, fallback = ''): number[] {
  const a = String(s ?? '').split(',');
  const b = fallback.split(',');
  const out: number[] = [];
  for (let i = 0; i < CURVE_N; i++) {
    let x = parseFloat(a[i] ?? '');
    if (!isFinite(x)) x = parseFloat(b[i] ?? '');
    if (!isFinite(x)) x = 1;
    out.push(Math.min(1, Math.max(0, x)));
  }
  return out;
}
export const curveStr = (v: number[]): string => v.map((x) => Math.round(x * 100) / 100).join(',');
/** Eğrinin t (0–1) noktasındaki değeri (doğrusal ara değer; shader'daki ile aynı). */
export function curveAt(v: number[], t: number): number {
  const x = Math.min(1, Math.max(0, t)) * (v.length - 1);
  const i = Math.min(Math.floor(x), v.length - 2);
  return (v[i] ?? 0) + ((v[i + 1] ?? 0) - (v[i] ?? 0)) * (x - i);
}

/** Tanımdan varsayılan ayar değerleri. */
export function defaults(ps: ParamDef[]): Record<string, number | string> {
  const out: Record<string, number | string> = {};
  for (const p of ps) if (hasValue(p)) out[p.k] = p.v;
  return out;
}
