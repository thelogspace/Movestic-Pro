import { t } from '../core/i18n';
import { G, IDX, S } from '../core/state';
import type { GraphNode } from '../core/types';
import { defOf } from '../graph/defs';
import { addNode, connect, deleteNode, graphChanged } from '../graph/model';
import { commit, undo } from '../graph/history';
import { GR, NODE_W, freeSpot, lay, posNode, viewCenter } from './node-view';
import { nodeName, paramName, portName } from './labels';
import { openPop, type PopItem } from './popover';
import { toast } from './toast';
import { renderPanel, select } from './panel';

export function duplicate(id: string): void {
  const n = IDX.byId.get(id);
  if (!n) return;
  const [x, y] = freeSpot(n.x + 30, n.y + 40, n.type);
  const m = addNode(n.type, x, y, JSON.parse(JSON.stringify(n.p)));
  select(m.id);
  commit();
}

export function deleteSelected(id: string): void {
  const n = deleteNode(id);
  if (!n) return;
  select(S.sel);
  commit();
  toast(t('toast.deleted', { name: nodeName(n.type) }), t('common.undo'), undo);
}

/** Sürüklenen kablo bir modüle bırakıldı: uygun girişi ya da (sayı için) ayarı seç. */
export function tryConnect(a: string, b: string, pin: number | null, cx: number, cy: number): void {
  if (a === b) return;
  const s = IDX.byId.get(a);
  const dn = IDX.byId.get(b);
  if (!s || !dn) return;
  const so = defOf(s.type).out;
  const dt = defOf(dn.type);
  const done = (ok: boolean) => {
    if (ok) {
      commit();
      if (S.sel === a || S.sel === b) renderPanel();
    }
  };
  if (!so) return;
  if (so === 'num') {
    if (pin != null && dt.ins[pin]?.t === 'num') return done(connect(a, b, pin));
    const opts: PopItem[] = [];
    dt.ins.forEach((p, i) => {
      if (p.t === 'num')
        opts.push({ label: t('connect.input', { name: String(i + 1) }), act: () => done(connect(a, b, i)) });
    });
    for (const p of dt.ps)
      if (p.t === 'num' && (!p.when || p.when(dn.p)))
        opts.push({
          label: paramName(dn.type, p.k),
          sub: IDX.paramWire.has(b + '|' + p.k) ? t('connect.taken') : '',
          act: () => done(connect(a, b, p.k)),
        });
    if (!opts.length) return toast(t('connect.no_params', { name: nodeName(dn.type) }));
    if (opts.length === 1) return opts[0]?.act?.();
    return openPop(cx, cy, t('connect.which', { a: nodeName(s.type), b: nodeName(dn.type) }), opts);
  }
  const c = dt.ins.map((p, i) => (p.t === so ? i : -1)).filter((i) => i >= 0);
  if (!c.length) return toast(t('connect.no_input', { name: nodeName(dn.type), type: portName(so) }));
  const i = pin != null && c.includes(pin) ? pin : (c.find((i) => !IDX.inWire.has(b + '|' + i)) ?? c[0] ?? 0);
  done(connect(a, b, i));
}

export type PickCtx =
  | { mode: 'free'; pos?: [number, number] }
  | { mode: 'chain'; src: string; pos?: [number, number] }
  | { mode: 'from'; src: string; pos: [number, number] }
  | { mode: 'to'; dst: string; i: number; pos?: [number, number] };

const screenOf = (n: GraphNode): [number, number] => [
  GR.left + S.view.x + (n.x + 40) * S.view.z,
  GR.top + S.view.y + (n.y + 40) * S.view.z,
];

/** Seçiciden modül oluştur ve bağlama bağlamına göre bağla / araya ekle. */
export function createFrom(type: string, c: PickCtx): void {
  const d = defOf(type);
  const L2 = lay(type);
  let n: GraphNode;
  const src = 'src' in c ? IDX.byId.get(c.src) : undefined;
  if (c.mode === 'chain' && src) {
    const so = defOf(src.type).out;
    const L = lay(src.type);
    const down =
      d.out === so && so !== 'num' && d.ins.some((i) => i.t === so)
        ? G.wires.filter((w) => w.a === src.id && w.k == null)
        : [];
    const nx = src.x + L.w + 60;
    if (down.length) {
      const seen = new Set<string>();
      const st = down.map((w) => w.b);
      while (st.length) {
        const id = st.pop() as string;
        if (seen.has(id)) continue;
        seen.add(id);
        for (const w of IDX.outOf.get(id) ?? []) st.push(w.b);
      }
      const minx = Math.min(...down.map((w) => IDX.byId.get(w.b)?.x ?? 0));
      const dx = Math.max(0, nx + NODE_W + 60 - minx);
      if (dx)
        for (const id of seen) {
          const m = IDX.byId.get(id);
          if (m) {
            m.x += dx;
            posNode(m);
          }
        }
    }
    n = addNode(type, nx, src.y + L.my - L2.my);
    if (down.length) {
      down.forEach((w) => (w.a = n.id));
      graphChanged();
    }
    const [sx, sy] = screenOf(n);
    tryConnect(src.id, n.id, null, sx, sy);
    if (down.length) toast(t('toast.inserted', { name: nodeName(type) }), t('common.undo'), undo);
  } else if (c.mode === 'from' && src) {
    n = addNode(type, c.pos[0] - 10, c.pos[1] - L2.my);
    const [sx, sy] = screenOf(n);
    tryConnect(src.id, n.id, null, sx, sy);
  } else if (c.mode === 'to' && IDX.byId.get(c.dst)) {
    const dn = IDX.byId.get(c.dst) as GraphNode;
    const L = lay(dn.type);
    const [x, y] = c.pos
      ? [c.pos[0] - L2.w, c.pos[1] - L2.my]
      : freeSpot(dn.x - L2.w - 70, dn.y + (L.iy[c.i] ?? 0) - L2.my, type);
    n = addNode(type, x, y);
    connect(n.id, dn.id, c.i);
  } else {
    const [x, y] = c.pos ?? viewCenter();
    const f = c.pos ? [x - 20, y - L2.my] : freeSpot(x - L2.w / 2, y - L2.h / 2, type);
    n = addNode(type, f[0] ?? 0, f[1] ?? 0);
  }
  select(n.id);
  commit();
  if (d.hint) toast(t(d.hint), null, null, 4000);
}
