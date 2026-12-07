import { t } from '../core/i18n';
import { IDX } from '../core/state';
import type { GraphNode, NodeDef, ParamDef, Params } from '../core/types';
import { defOf } from '../graph/defs';
import { defaults } from '../graph/params';
import { keyState } from '../live/timeline';
import { TEMPLATES } from '../templates/templates';
import { THUMBS } from '../templates/thumbs';

/**
 * Görünümler: bir modülün hazır ayar takımları. Elle ayrıca yazılmaz; örnek sahnelerde o modül için ince
 * ayarlanmış değerlerden çıkarılır (adı ve küçük görseli sahneden gelir). İçerik ayarları (yazı, dosya)
 * görünüme dahil değildir: uygulanınca kullanıcının metni ve dosyası korunur. "Şans" temel ayarları makul bir
 * aralıkta rastgele değiştirir (bağlı / anahtar kareli ayarlara dokunmaz). Hepsi geri alınabilir.
 */
export interface Look {
  /** sahne anahtarı (ad ve görsel için) */
  key: string;
  p: Params;
}

const MAX_LOOKS = 6;
/** görünüme dahil olmayan ayar türleri */
const CONTENT = new Set(['text', 'file', 'act', 'grp']);
let cache: Map<string, Look[]> | null = null;

/** Sahnelerden görünümleri toplar (ilk çağrıda bir kez). (saf kısım: lookParams). */
function build(): Map<string, Look[]> {
  const out = new Map<string, Look[]>();
  const seen = new Set<string>();
  for (const tp of TEMPLATES) {
    if (tp.key === 'empty') continue;
    let nodes: { type: string; p: Params }[];
    try {
      nodes = tp.g().nodes;
    } catch {
      continue;
    }
    for (const n of nodes) {
      const d = defOfSafe(n.type);
      if (!d) continue;
      const p = lookParams(d, n.p);
      if (!p) continue;
      const sig = n.type + JSON.stringify(p);
      if (seen.has(sig)) continue;
      seen.add(sig);
      const list = out.get(n.type) ?? [];
      // aynı sahneden ikinci bir takım (ör. iki yazı) adı karıştırır: sahne başına bir görünüm
      if (list.length < MAX_LOOKS && !list.some((l) => l.key === tp.key)) list.push({ key: tp.key, p });
      out.set(n.type, list);
    }
  }
  return out;
}

const defOfSafe = (type: string): NodeDef | null => {
  try {
    return defOf(type);
  } catch {
    return null;
  }
};

/** Sahnedeki değerlerden görünüm: varsayılandan farklı en az iki görünüm ayarı; yoksa null. Saf (test edilir). */
export function lookParams(d: NodeDef, p: Params): Params | null {
  const out: Params = {};
  for (const q of d.ps) {
    if (CONTENT.has(q.t) || !(q.k in p)) continue;
    const v = p[q.k];
    if (v === undefined || String(v) === String((q as { v?: unknown }).v)) continue;
    out[q.k] = v as number | string;
  }
  return Object.keys(out).length >= 2 ? out : null;
}

export function looksFor(type: string): Look[] {
  cache ??= build();
  return cache.get(type) ?? [];
}

export const lookName = (l: Look): string => t(`tpl.${l.key}.name`);
export const lookImg = (l: Look): string | undefined => THUMBS[l.key];

/** Görünümü uygular: görünüm ayarları varsayılana döner, sonra görünümün değerleri yazılır; içerik korunur. */
export function applyLook(n: GraphNode, l: Look): void {
  const d = defOf(n.type);
  const base = defaults(d.ps.filter((q) => !CONTENT.has(q.t)));
  Object.assign(n.p, base, l.p);
}

/** "Şans"ta değişebilen ayarlar: panelin temel bölümündeki sayılar ve renkler (sayaç gibi büyük tamsayılar hariç). */
function luckParams(n: GraphNode): ParamDef[] {
  const d = defOf(n.type);
  const grouped = d.ps.some((p) => p.t === 'grp');
  const out: ParamDef[] = [];
  let gi = -1;
  let shown = 0;
  for (const p of d.ps) {
    if (p.t === 'grp') {
      gi++;
      continue;
    }
    if (grouped ? gi >= 3 : shown >= 6) break;
    if (p.when && !p.when(n.p)) continue;
    shown++;
    if (p.t === 'col') out.push(p);
    if (p.t !== 'num') continue;
    if (IDX.paramWire.has(n.id + '|' + p.k) || keyState(n, p.k)) continue;
    if (p.step >= 1 && p.max - p.min > 64) continue;
    out.push(p);
  }
  return out;
}

export const canLuck = (n: GraphNode): boolean => luckParams(n).length >= 2;

/** Temel ayarları varsayılan çevresinde rastgele değiştirir (aralığın ±%35'i, adıma yuvarlı). */
export function luck(n: GraphNode, rnd: () => number = Math.random): void {
  for (const p of luckParams(n)) {
    if (p.t === 'num') {
      const span = p.max - p.min;
      let v = Number(p.v) + (rnd() * 2 - 1) * span * 0.35;
      v = Math.min(p.max, Math.max(p.min, v));
      const st = p.step > 0 ? p.step : 0.001;
      n.p[p.k] = Math.round(Math.round(v / st) * st * 1e6) / 1e6;
    } else if (p.t === 'col') {
      const h = Math.floor(rnd() * 360);
      n.p[p.k] = hslHex(h, 0.75, 0.6);
    }
  }
}

function hslHex(h: number, s: number, l: number): string {
  const f = (k: number) => {
    const a = s * Math.min(l, 1 - l);
    const x = (k + h / 30) % 12;
    const c = l - a * Math.max(-1, Math.min(x - 3, 9 - x, 1));
    return Math.round(c * 255)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}
