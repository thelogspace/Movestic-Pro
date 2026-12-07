import { S } from '../core/state';
import type { Params, Wire } from '../core/types';
import type { ProjectFile } from '../graph/project';

export type TNode = [key: string, type: string, x: number, y: number, p?: Params];
export type TWire = [a: string, b: string, slot: number | string, lo?: number, hi?: number];
/** Zaman çizelgesi: "kısaAnahtar|ayar" → [zaman, değer, yumuşatma?] anahtarları. */
export interface TAnim {
  len: number;
  mode?: number;
  tracks: Record<string, [t: number, v: number, e?: number][]>;
}

/** Kısa anahtarlardan proje kurar; id'ler tip+sıra ile üretilir. Saf fonksiyon. */
/** Geniş perde oranları (32:9, 48:9) yalnızca onları isteyen örneklerde: öbür örnekler 16:9'a döner. */
export const WIDE = 4;

/** Bileşen: ad, üye kısa anahtarları, yayımlanan ayarlar ["kısaAnahtar", "ayar"], açık mı. */
export type TComp = [name: string, keys: string[], pub?: [key: string, param: string][], open?: boolean];

export function build(nodes: TNode[], wires: TWire[], anim?: TAnim, comps?: TComp[]): ProjectFile {
  const g: ProjectFile = {
    app: 'ilmek',
    v: 2,
    res: { q: S.res.q, a: S.res.a >= WIDE ? 0 : S.res.a },
    nodes: [],
    wires: [],
  };
  const ids: Record<string, string> = {};
  const cnt: Record<string, number> = {};
  for (const [key, type, x, y, p] of nodes) {
    cnt[type] = (cnt[type] ?? 0) + 1;
    const id = type + cnt[type];
    ids[key] = id;
    g.nodes.push({ id, type, x, y, p: p ?? {} });
  }
  for (const [a, b, s, lo, hi] of wires) {
    const w: Wire = { a: ids[a] ?? a, b: ids[b] ?? b };
    if (typeof s === 'number') w.i = s;
    else {
      w.k = s;
      w.lo = lo;
      w.hi = hi;
    }
    g.wires.push(w);
  }
  if (anim) {
    const tracks: Record<string, { t: number; v: number; e: number }[]> = {};
    for (const [id, keys] of Object.entries(anim.tracks)) {
      const [k = '', param = ''] = id.split('|');
      tracks[`${ids[k] ?? k}|${param}`] = keys.map(([t, v, e]) => ({ t, v, e: e ?? 1 }));
    }
    g.anim = { len: anim.len, mode: anim.mode ?? 0, tracks };
  }
  if (comps?.length)
    g.comps = comps.map(([name, keys, pub, open], i) => ({
      id: 'cmp' + (i + 1),
      name,
      open: !!open,
      nodes: keys.map((k) => ids[k] ?? k),
      pub: (pub ?? []).map(([k, p]) => ({ n: ids[k] ?? k, k: p })),
    }));
  return g;
}

/** Galeri kategorileri ve gereksinim etiketleri. */
export type TplCat =
  'yazi' | 'parcacik' | 'bulut' | 'generatif' | 'efekt' | 'ses' | 'canli' | 'd3' | 'mapping' | 'takip';
export type TplTag = 'ses' | 'kamera' | 'dosya' | 'midi' | 'klavye' | 'dokun' | 'seri' | 'ag' | 'telefon' | 'webgpu';
export const TPL_CATS: readonly TplCat[] = [
  'mapping',
  'yazi',
  'parcacik',
  'bulut',
  'generatif',
  'efekt',
  'ses',
  'canli',
  'takip',
  'd3',
];

export interface Template {
  key: string;
  cat: TplCat;
  tags?: TplTag[];
  g: () => ProjectFile;
}
