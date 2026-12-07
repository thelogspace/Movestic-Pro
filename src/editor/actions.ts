import { t } from '../core/i18n';
import { ui } from '../core/bus';
import { G, IDX, S } from '../core/state';
import type { GraphNode } from '../core/types';
import { defOf } from '../graph/defs';
import { addNode, connect, deleteNode, graphChanged, removeWire } from '../graph/model';
import { commit, undo } from '../graph/history';
import { GR, NODE_W, compLay, compName, freeSpot, lay, posNode, viewCenter } from './node-view';
import { inputName, nodeName, paramName, portName } from './labels';
import { compById, compPorts, deleteComp, instantiate, mainOut, snapshot, type CompSnap } from '../graph/comps';
import { openPop, type PopItem } from './popover';
import { toast } from './toast';
import { renderPanel, select } from './panel';

export function duplicate(id: string): void {
  const c = compById(id);
  if (c) {
    const L = compLay(c);
    const m = instantiate(snapshot(c), L.x + 40, L.y + L.h + 50);
    if (m) {
      select(m.id);
      commit();
    }
    return;
  }
  const n = IDX.byId.get(id);
  if (!n) return;
  const [x, y] = freeSpot(n.x + 30, n.y + 40, n.type);
  const m = addNode(n.type, x, y, JSON.parse(JSON.stringify(n.p)));
  select(m.id);
  commit();
}

export function deleteSelected(id: string): void {
  const c = compById(id);
  if (c) {
    deleteComp(id);
    select(null);
    commit();
    toast(t('toast.deleted', { name: compName(c) }), t('common.undo'), undo);
    return;
  }
  const n = deleteNode(id);
  if (!n) return;
  select(S.sel);
  commit();
  if (!G.nodes.length) ui.onBlank(); // her şey silindi: başlangıç kartı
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
          sub: IDX.paramWire.has(b + '|' + p.k) ? t('comp.in_use') : '',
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

/** Kablo bir bileşen kutusuna bırakıldı: türü uyan giriş (birden çoksa menü); sayı için yayımlanan ayarlar da. */
export function compTryConnect(a: string, cid: string, cx: number, cy: number): void {
  const c = compById(cid);
  const s = IDX.byId.get(a);
  if (!c || !s || c.nodes.includes(a)) return;
  const so = defOf(s.type).out;
  if (!so) return;
  const done = (ok: boolean) => {
    if (ok) {
      commit();
      if (S.sel === c.id || S.sel === a) renderPanel();
    }
  };
  const opts: PopItem[] = [];
  const free: (() => void)[] = [];
  for (const p of compPorts(c).ins) {
    if (p.t !== so) continue;
    const n = IDX.byId.get(p.n);
    if (!n) continue;
    const taken = IDX.inWire.has(p.n + '|' + p.i);
    const act = () => done(connect(a, p.n, p.i));
    if (!taken) free.push(act);
    opts.push({
      label: inputName(n.type, p.i) || nodeName(n.type),
      sub: nodeName(n.type) + (taken ? ' · ' + t('comp.in_use') : ''),
      act,
    });
  }
  if (so === 'num')
    for (const p of c.pub) {
      const n = IDX.byId.get(p.n);
      const q = n && defOf(n.type).ps.find((x) => x.k === p.k);
      if (!n || q?.t !== 'num') continue;
      opts.push({
        label: paramName(n.type, p.k),
        sub: nodeName(n.type) + (IDX.paramWire.has(p.n + '|' + p.k) ? ' · ' + t('comp.in_use') : ''),
        act: () => done(connect(a, p.n, p.k)),
      });
    }
  if (!opts.length) return toast(t('comp.no_input', { name: compName(c), type: portName(so) }));
  if (opts.length === 1) return opts[0]?.act?.();
  if (so !== 'num' && free.length === 1) return free[0]?.();
  openPop(cx, cy, t('connect.which', { a: nodeName(s.type), b: compName(c) }), opts);
}

/** Kütüphaneden ya da hazırlardan bileşen ekler; seçici bir kaynaktan / hedefe açıldıysa bağlar. */
export function insertComp(snap: CompSnap, c: PickCtx): void {
  const src = 'src' in c ? IDX.byId.get(c.src) : undefined;
  const dst = c.mode === 'to' || c.mode === 'wire' ? IDX.byId.get(c.dst) : undefined;
  if (c.mode === 'wire') {
    const old = G.wires.find((w) => w.a === c.src && w.b === c.dst && (w.i ?? 0) === c.i && w.k == null);
    if (old) removeWire(old);
  }
  let pos = c.pos;
  if (!pos && src) pos = [src.x + lay(src.type).w + 60, src.y];
  if (!pos && dst) pos = [dst.x - 300, dst.y];
  const [x0, y0] = pos ?? viewCenter();
  // kapalı kutu ilk üyenin yerinde çizilir: boş bir yer aranır
  const [x, y] = freeSpot(x0, y0, snap.nodes[0]?.type ?? '');
  const m = instantiate(snap, x, y);
  if (!m) return toast(t('comp.bad'));
  if (src) {
    const L = compLay(m);
    compTryConnect(src.id, m.id, GR.left + S.view.x + L.x * S.view.z, GR.top + S.view.y + L.y * S.view.z);
    const o = mainOut(m);
    if (dst && c.mode === 'wire' && o) connect(o, dst.id, c.i);
  } else if (dst && c.mode === 'to') {
    const o = mainOut(m);
    if (o) connect(o, dst.id, c.i);
  }
  commit();
  select(m.id);
  toast(t('comp.inserted', { name: compName(m) }), t('common.undo'), undo);
}

export type PickCtx =
  | { mode: 'free'; pos?: [number, number] }
  | { mode: 'chain'; src: string; pos?: [number, number] }
  | { mode: 'from'; src: string; pos: [number, number] }
  | { mode: 'to'; dst: string; i: number; pos?: [number, number] }
  /** kablonun arasına (kaynak → hedef girişi) */
  | { mode: 'wire'; src: string; dst: string; i: number; pos?: [number, number] };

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
  } else if (c.mode === 'wire' && src && IDX.byId.get(c.dst)) {
    const [x, y] = c.pos ?? [src.x + lay(src.type).w + 60, src.y];
    n = addNode(type, x - L2.w / 2, y - L2.my);
    const tp = defOf(src.type).out;
    const old = G.wires.find((w) => w.a === c.src && w.b === c.dst && (w.i ?? 0) === c.i && w.k == null);
    if (old) removeWire(old);
    connect(
      src.id,
      n.id,
      Math.max(
        0,
        d.ins.findIndex((p) => p.t === tp),
      ),
    );
    connect(n.id, c.dst, c.i);
    toast(t('toast.inserted', { name: nodeName(type) }), t('common.undo'), undo);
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
