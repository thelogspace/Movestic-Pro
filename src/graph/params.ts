import type {
  ActParam,
  BoolParam,
  ColParam,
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
export const F = (k: string, acc: string): FileParam => ({ k, t: 'file', acc });
export const A = (k: string, when?: When): ActParam => ({ k, t: 'act', when });
/** Grup başlığı; etiketi groups.<anahtar> */
export const Grp = (k: string, closed = false): GroupParam => ({ k, t: 'grp', closed });
export const I = (t: PortType): InputDef => ({ t });
export const IMG: InputDef[] = [I('img')];

export const hasValue = (p: ParamDef): p is ValueParam =>
  p.t === 'num' || p.t === 'sel' || p.t === 'col' || p.t === 'bool' || p.t === 'text';

/** Tanımdan varsayılan ayar değerleri. */
export function defaults(ps: ParamDef[]): Record<string, number | string> {
  const out: Record<string, number | string> = {};
  for (const p of ps) if (hasValue(p)) out[p.k] = p.v;
  return out;
}
