/** Katmanlı yerleşim (saf; tidy.ts kullanır, test edilir). */

export interface Unit {
  id: string;
  w: number;
  h: number;
  x: number;
  y: number;
}
export interface Edge {
  a: string;
  b: string;
}

const GX = 70;
const GY = 34;

/** Saf yerleşim: birimlerin yeni sol üst köşeleri (test edilir). */
export function layout(units: Unit[], edges: Edge[]): Map<string, [number, number]> {
  const ids = units.map((u) => u.id);
  const byId = new Map(units.map((u) => [u.id, u]));
  const preds = new Map<string, string[]>(ids.map((i) => [i, []]));
  const succs = new Map<string, string[]>(ids.map((i) => [i, []]));
  for (const e of edges) {
    if (e.a === e.b || !byId.has(e.a) || !byId.has(e.b)) continue;
    if (!succs.get(e.a)?.includes(e.b)) {
      succs.get(e.a)?.push(e.b);
      preds.get(e.b)?.push(e.a);
    }
  }
  // topolojik sıra (döngü olmaz; olursa kalanlar sona)
  const indeg = new Map(ids.map((i) => [i, preds.get(i)?.length ?? 0]));
  const order: string[] = [];
  const q = ids.filter((i) => !indeg.get(i));
  while (q.length) {
    const i = q.shift() as string;
    order.push(i);
    for (const s of succs.get(i) ?? []) {
      indeg.set(s, (indeg.get(s) ?? 0) - 1);
      if (!indeg.get(s)) q.push(s);
    }
  }
  for (const i of ids) if (!order.includes(i)) order.push(i);
  const layer = new Map<string, number>();
  for (const i of order) layer.set(i, Math.max(0, ...(preds.get(i) ?? []).map((p) => (layer.get(p) ?? 0) + 1)));
  // kaynakları beslediklerinin hemen soluna çek (sondan başa)
  for (const i of [...order].reverse()) {
    const ss = succs.get(i) ?? [];
    if (!(preds.get(i) ?? []).length && ss.length)
      layer.set(i, Math.max(0, Math.min(...ss.map((s) => layer.get(s) ?? 0)) - 1));
  }
  const nL = Math.max(0, ...layer.values()) + 1;
  const cols: string[][] = Array.from({ length: nL }, () => []);
  // başlangıç sırası: şimdiki dikey konum (kullanıcının düzeni korunmaya çalışılır)
  for (const i of [...ids].sort((a, b) => (byId.get(a)?.y ?? 0) - (byId.get(b)?.y ?? 0)))
    cols[layer.get(i) ?? 0]?.push(i);
  const pos = new Map<string, number>();
  const index = () => cols.forEach((c) => c.forEach((id, k) => pos.set(id, k)));
  index();
  const bary = (i: string, nb: string[]) =>
    nb.length ? nb.reduce((s, x) => s + (pos.get(x) ?? 0), 0) / nb.length : (pos.get(i) ?? 0);
  for (let pass = 0; pass < 2; pass++) {
    for (let l = 1; l < nL; l++) {
      cols[l]?.sort((a, b) => bary(a, preds.get(a) ?? []) - bary(b, preds.get(b) ?? []));
      index();
    }
    for (let l = nL - 2; l >= 0; l--) {
      cols[l]?.sort((a, b) => bary(a, succs.get(a) ?? []) - bary(b, succs.get(b) ?? []));
      index();
    }
  }
  const x0 = Math.min(...units.map((u) => u.x));
  const y0 = Math.min(...units.map((u) => u.y));
  const heights = cols.map((c) => c.reduce((s, id) => s + (byId.get(id)?.h ?? 0), 0) + Math.max(0, c.length - 1) * GY);
  const tallest = Math.max(0, ...heights);
  const out = new Map<string, [number, number]>();
  let x = x0;
  cols.forEach((c, l) => {
    let y = y0 + (tallest - (heights[l] ?? 0)) / 2;
    let w = 0;
    for (const id of c) {
      const u = byId.get(id);
      if (!u) continue;
      out.set(id, [Math.round(x), Math.round(y)]);
      y += u.h + GY;
      w = Math.max(w, u.w);
    }
    x += w + GX;
  });
  return out;
}
