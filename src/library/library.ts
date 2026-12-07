import { G } from '../core/state';
import { MAX_NAME, serialize } from '../graph/project';
import { getData, listMeta, put, remove, storeAvailable, type ProjMeta } from './store';

/**
 * Proje geçmişi. Her otomatik kayıtta (geri al geçmişiyle aynı an) açık proje, kimliğiyle (G.sid) depoya yazılır.
 * - Kaydedilen projeler kalıcıdır; kaydedilmeyenlerden en yeni KEEP_UNSAVED tanesi tutulur.
 * - Yeni yüklenen bir proje (hazır sahne, boş proje) değiştirilene kadar geçmişe eklenmez: göz atmak listeyi doldurmaz.
 * - Eğitim sürerken kayıt yapılmaz (eğitim sahneleri geçmişi kirletmez); eğitim bitince devam eden çalışma kaydedilir.
 * - Küçük görsel en çok THUMB_MS'de bir, önizlemenin o anki karesinden alınır.
 */
export const KEEP_UNSAVED = 24;
const DEBOUNCE_MS = 1200;
const THUMB_MS = 20000;
const TW = 192;
const TH = 108;

const metas = new Map<string, ProjMeta>();
const base = new Map<string, string>();
const thumbAt = new Map<string, number>();
const subs = new Set<() => void>();
let guard: () => boolean = () => true;
type ThumbSource = (cb: (c: HTMLCanvasElement) => void) => void;
let requestThumb: ThumbSource = () => undefined;
/** Önizleme karesini veren kaynak (viewer; testlerde DOM'suz kalsın diye main bağlar). */
export const setThumbSource = (fn: ThumbSource): void => void (requestThumb = fn);
let pending: string | null = null;
let timer = 0;
let avail = true;
let ready: Promise<void> = Promise.resolve();

const emit = (): void => subs.forEach((f) => f());
export const onLibraryChange = (fn: () => void): void => void subs.add(fn);
/** Kayıt yapılabilir mi (ör. eğitim sürmüyor). */
export const setRecordGuard = (fn: () => boolean): void => void (guard = fn);
export const libraryAvailable = (): boolean => avail;
export const libraryReady = (): Promise<void> => ready;

export function initLibrary(): Promise<void> {
  ready = (async () => {
    avail = await storeAvailable();
    for (const m of await listMeta()) metas.set(m.id, m);
    emit();
  })();
  return ready;
}

/** Hazır sahne / boş proje gibi yeni yüklenen projeyi işaretler: değişene kadar geçmişe yazılmaz. */
export function markBaseline(): void {
  base.set(G.sid, JSON.stringify(serialize()));
}

/** Geri al geçmişinin her kalıcı kaydında çağrılır. */
export function noteSaved(json: string): void {
  pending = json;
  clearTimeout(timer);
  timer = window.setTimeout(() => void flush(), DEBOUNCE_MS);
}

/** Bekleyen kaydı hemen yazar (Başla ekranı açılınca liste güncel olsun). */
export async function flush(): Promise<void> {
  clearTimeout(timer);
  const json = pending;
  pending = null;
  if (!json || !avail || !guard()) return;
  await ready;
  let g: { sid?: string; name?: string; nodes?: unknown[] };
  try {
    g = JSON.parse(json) as typeof g;
  } catch {
    return;
  }
  const sid = g.sid;
  const n = Array.isArray(g.nodes) ? g.nodes.length : 0;
  if (!sid) return;
  const now = Date.now();
  let m = metas.get(sid);
  if (!m) {
    if (base.get(sid) === json || n <= 1) return; // değişmemiş hazır sahne ya da boş proje
    m = { id: sid, name: g.name ?? '', saved: false, created: now, updated: now, nodes: n, thumb: '' };
  } else m = { ...m, name: g.name ?? '', updated: now, nodes: n };
  base.delete(sid);
  metas.set(sid, m);
  await put(m, json);
  if (sid === G.sid && now - (thumbAt.get(sid) ?? 0) > THUMB_MS) captureThumb(sid);
  await prune();
  emit();
}

function captureThumb(sid: string): void {
  thumbAt.set(sid, Date.now());
  requestThumb((src) => {
    const m = metas.get(sid);
    if (!m || G.sid !== sid || !src.width || !src.height) return;
    const c = document.createElement('canvas');
    c.width = TW;
    c.height = TH;
    const x = c.getContext('2d');
    if (!x) return;
    x.fillStyle = '#0b0a10';
    x.fillRect(0, 0, TW, TH);
    // kırpmadan sığdır (dikey projeler de tanınsın)
    const k = Math.min(TW / src.width, TH / src.height);
    const w = src.width * k;
    const h = src.height * k;
    x.drawImage(src, (TW - w) / 2, (TH - h) / 2, w, h);
    const thumb = c.toDataURL('image/webp', 0.6);
    const next = { ...m, thumb };
    metas.set(sid, next);
    void put(next).then(emit);
  });
}

async function prune(): Promise<void> {
  const old = [...metas.values()]
    .filter((m) => !m.saved && m.id !== G.sid)
    .sort((a, b) => b.updated - a.updated)
    .slice(KEEP_UNSAVED);
  if (!old.length) return;
  old.forEach((m) => metas.delete(m.id));
  await remove(old.map((m) => m.id));
}

/** En yeni önce. */
export const projects = (): ProjMeta[] => [...metas.values()].sort((a, b) => b.updated - a.updated);
export const projectMeta = (id: string): ProjMeta | undefined => metas.get(id);

const cleanName = (s: string): string => s.trim().replace(/\s+/g, ' ').slice(0, MAX_NAME);

/** Açık projeyi adıyla kalıcı kaydeder (geçmişte yoksa önce eklenir). */
export async function saveCurrent(name: string): Promise<void> {
  await ready;
  G.name = cleanName(name);
  const now = Date.now();
  const json = JSON.stringify(serialize());
  const m: ProjMeta = metas.get(G.sid) ?? {
    id: G.sid,
    name: '',
    saved: true,
    created: now,
    updated: now,
    nodes: G.nodes.length,
    thumb: '',
  };
  const next = { ...m, name: G.name, saved: true, updated: now, nodes: G.nodes.length };
  base.delete(G.sid);
  metas.set(G.sid, next);
  await put(next, json);
  captureThumb(G.sid);
  emit();
}

/** Ad ve kayıt durumu (açık projeyse ad projeye de yazılır). */
export async function updateMeta(id: string, patch: { name?: string; saved?: boolean }): Promise<void> {
  const m = metas.get(id);
  if (!m) return;
  const next = { ...m, ...patch, ...(patch.name !== undefined ? { name: cleanName(patch.name) } : {}) };
  if (id === G.sid && patch.name !== undefined) G.name = next.name;
  metas.set(id, next);
  await put(next);
  emit();
}

/** Siler; geri almak için çağrılacak fonksiyonu döndürür. */
export async function deleteProject(id: string): Promise<() => void> {
  const m = metas.get(id);
  const json = await getData(id);
  metas.delete(id);
  await remove([id]);
  emit();
  return () => {
    if (!m) return;
    metas.set(id, m);
    void put(m, json ?? undefined).then(emit);
  };
}

/** Proje verisi (adı listedeki adla) ya da null. */
export async function projectData(id: string): Promise<Record<string, unknown> | null> {
  const json = await getData(id);
  if (!json) return null;
  try {
    const g = JSON.parse(json) as Record<string, unknown>;
    const m = metas.get(id);
    return { ...g, sid: id, name: m?.name ?? g.name };
  } catch {
    return null;
  }
}
