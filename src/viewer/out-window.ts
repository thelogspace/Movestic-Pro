import { t } from '../core/i18n';
import { KEYS, LS } from '../core/storage';
import { G, S, invalidate } from '../core/state';
import type { GraphNode } from '../core/types';
import { toast } from '../editor/toast';
import { openPop, type PopItem } from '../editor/popover';
import { fitRect, type Fit } from './fit-rect';

/**
 * Çıkış pencereleri: her Çıkış modülünün görüntüsünü ayrı bir pencerede (projeksiyon, ikinci ekran, LED duvar)
 * tam ekran gösterir. Birden çok Çıkış varsa her biri kendi ekranına gider (çoklu projektör). Düzenleyici bu ekranda kalır; çalışma sırasında ayarlar canlı değiştirilebilir.
 * Ekran seçimi tarayıcının Window Management API'siyle (Chrome / Edge); yoksa pencere elle taşınır.
 */

/** Window Management API'nin kullandığımız kısmı (TypeScript'in DOM tanımlarında henüz yok). */
interface ScreenInfo {
  availLeft: number;
  availTop: number;
  availWidth: number;
  availHeight: number;
  width: number;
  height: number;
  isPrimary: boolean;
  isInternal: boolean;
  label: string;
}
interface ScreenList {
  screens: ScreenInfo[];
  currentScreen: ScreenInfo;
}
const screenApi = (): (() => Promise<ScreenList>) | null => {
  const f = (window as unknown as { getScreenDetails?: () => Promise<ScreenList> }).getScreenDetails;
  return typeof f === 'function' ? f.bind(window) : null;
};

interface OutWin {
  id: string;
  win: Window;
  cv: HTMLCanvasElement;
  cx: CanvasRenderingContext2D | null;
  fit: Fit;
  idEl: HTMLElement;
  idTimer: number;
}

/** Açık çıkış pencereleri, Çıkış modülünün kimliğine göre (her Çıkış kendi ekranına / projektörüne). */
const wins = new Map<string, OutWin>();
let defFit: Fit = (Number(LS.get(KEYS.outFit) ?? 0) % 3) as Fit;
const closers = new Set<() => void>();

/** Projedeki Çıkış modülleri, grafikteki sırasıyla (Çıkış 1, Çıkış 2 …). */
export const outputs = (): GraphNode[] => G.nodes.filter((n) => n.type === 'cikis');
export const outNo = (id: string): number => outputs().findIndex((n) => n.id === id) + 1;
const outLabel = (id: string): string => t('out.n', { n: outNo(id) || 1 });

function sync(): void {
  S.outIds = [...wins.keys()];
  S.liveOut = wins.size > 0;
}

/** Açık herhangi bir çıkış penceresi (sekme gizliyken döngü onun saatine bağlanır). */
export const outWindow = (): Window | null => {
  for (const o of wins.values()) if (!o.win.closed) return o.win;
  return null;
};
export const outOpen = (): boolean => wins.size > 0;
export const outIsOpen = (id: string): boolean => wins.has(id);
/** Bir pencere kapanınca (döngü, gerekirse başka pencerenin ya da kendi rAF'ine döner). */
export function onOutClose(fn: () => void): void {
  closers.add(fn);
}

function closed(id: string): void {
  if (!wins.delete(id)) return;
  sync();
  for (const fn of closers) fn();
  invalidate();
}

/** Bir çıkışı ya da (id yoksa) hepsini kapatır. */
export function closeOut(id?: string): void {
  for (const k of id ? [id] : [...wins.keys()]) {
    const w = wins.get(k)?.win;
    closed(k);
    try {
      w?.close();
    } catch {
      /* zaten kapalı */
    }
  }
}

/** Silinen Çıkış modüllerinin pencereleri kapanır. */
export function pruneOut(): void {
  if (!wins.size) return;
  for (const k of wins.keys()) if (!G.nodes.some((n) => n.id === k && n.type === 'cikis')) closeOut(k);
}

/** Her karede çağrılır: tuvalin o anki içeriğini o çıkışın penceresine çizer. */
export function pushOut(id: string, src: HTMLCanvasElement, aspect = src.width / src.height): void {
  const o = wins.get(id);
  if (!o) return;
  const w = o.win;
  if (w.closed) {
    closed(id);
    return;
  }
  const { cv, cx } = o;
  if (!cx) return;
  const dpr = Math.min(w.devicePixelRatio || 1, 2);
  const W = Math.max(1, Math.round(w.innerWidth * dpr));
  const H = Math.max(1, Math.round(w.innerHeight * dpr));
  if (cv.width !== W || cv.height !== H) {
    cv.width = W;
    cv.height = H;
  }
  // kaynak, gösterim oranında sayılır (Projektör Bölme parçası kendi oranıyla)
  const [x, y, dw, dh] = fitRect(src.height * aspect, src.height, W, H, o.fit);
  if (o.fit === 0) cx.clearRect(0, 0, W, H);
  cx.drawImage(src, 0, 0, src.width, src.height, x, y, dw, dh);
}

const CSS = `html,body{margin:0;height:100%;background:#000;overflow:hidden}canvas{display:block;width:100%;height:100%}
#h{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);font:600 14px system-ui,sans-serif;color:#fff;background:#000a;
padding:10px 16px;border-radius:999px;transition:opacity .6s;pointer-events:none;white-space:nowrap}body.idle{cursor:none}body.idle #h{opacity:0}
#id{position:fixed;inset:0;display:grid;place-items:center;pointer-events:none;font:800 38vh system-ui,sans-serif;color:#fff;
text-shadow:0 0 4vh #000,0 0 1vh #000;opacity:0;transition:opacity .4s}#id.on{opacity:1}`;

function setupWindow(id: string, w: Window, screenFs: boolean): OutWin {
  const d = w.document;
  d.title = `${t('out.title')} · ${outLabel(id)}`;
  const style = d.createElement('style');
  style.textContent = CSS;
  d.head.appendChild(style);
  d.body.replaceChildren();
  const cv = d.createElement('canvas');
  const hint = d.createElement('div');
  hint.id = 'h';
  hint.textContent = `${outLabel(id)} · ${t('out.hint')}`;
  const idEl = d.createElement('div');
  idEl.id = 'id';
  d.body.append(cv, idEl, hint);
  const cx = cv.getContext('2d', { alpha: false });
  const fs = () => {
    if (d.fullscreenElement) void d.exitFullscreen().catch(() => {});
    else void d.documentElement.requestFullscreen().catch(() => {});
  };
  d.addEventListener('dblclick', fs);
  d.addEventListener('keydown', (e) => {
    if (e.key === 'f' || e.key === 'F' || e.key === 'Enter') fs();
  });
  let idle = 0;
  const wake = () => {
    d.body.classList.remove('idle');
    w.clearTimeout(idle);
    idle = w.setTimeout(() => d.body.classList.add('idle'), 2500);
  };
  d.addEventListener('pointermove', wake);
  wake();
  w.addEventListener('pagehide', () => {
    if (wins.get(id)?.win === w) closed(id);
  });
  if (screenFs) void d.documentElement.requestFullscreen().catch(() => {}); // izin varsa doğrudan tam ekran
  return { id, win: w, cv, cx, fit: defFit, idEl, idTimer: 0 };
}

function open(id: string, target: ScreenInfo | null, quiet = false): boolean {
  if (wins.has(id)) closeOut(id);
  const feat = target
    ? `popup,left=${target.availLeft},top=${target.availTop},width=${target.availWidth},height=${target.availHeight}`
    : `popup,width=${Math.min(1280, screen.availWidth)},height=${Math.min(720, screen.availHeight)}`;
  const w = window.open('', 'ilmek-out-' + id, feat);
  if (!w) {
    toast(t('out.blocked'), null, null, 5000);
    return false;
  }
  try {
    wins.set(id, setupWindow(id, w, !!target));
  } catch {
    closeOut(id);
    try {
      w.close();
    } catch {
      /* yok */
    }
    toast(t('out.blocked'), null, null, 5000);
    return false;
  }
  sync();
  invalidate();
  if (!quiet) toast(t(target ? 'out.opened_screen' : 'out.opened'), null, null, 6000);
  return true;
}

/** Her açık pencerede çıkış numarası birkaç saniye büyük yazılır: hangi projektör hangi çıkış, görülür. */
export function identifyOut(ms = 3000): void {
  for (const o of wins.values()) {
    o.idEl.textContent = String(outNo(o.id) || 1);
    o.idEl.classList.add('on');
    o.win.clearTimeout(o.idTimer);
    o.idTimer = o.win.setTimeout(() => o.idEl.classList.remove('on'), ms);
  }
}

function setFit(id: string, f: Fit): void {
  defFit = f;
  LS.set(KEYS.outFit, String(f));
  const o = wins.get(id);
  if (o) o.fit = f;
  invalidate();
}

function screenName(s: ScreenInfo, i: number): string {
  return s.label || t('out.screen_n', { n: i + 1 });
}

/** Ekran listesi (Window Management API); izin yoksa ya da desteklenmiyorsa null. */
async function screens(): Promise<ScreenList | null> {
  const api = screenApi();
  if (!api) return null;
  try {
    return await api();
  } catch {
    return null; // izin verilmedi: pencere elle taşınır
  }
}

/** Her Çıkış'ı sırayla ayrı bir ekranda açar (düzenleyicinin ekranı atlanır). */
async function arrange(): Promise<void> {
  const det = await screens();
  const outs = outputs();
  const others = det ? det.screens.filter((s) => s !== det.currentScreen) : [];
  let n = 0;
  outs.forEach((o, i) => {
    if (open(o.id, others[i] ?? null, true)) n++;
  });
  if (n) {
    toast(t('out.arranged', { n }), null, null, 6000);
    identifyOut();
  }
}

/** Tek bir çıkışın menüsü: açıkken sığdırma ayarları, kapalıyken ekran listesi. */
async function outputMenu(id: string, x: number, y: number): Promise<void> {
  const title = outputs().length > 1 ? `${t('out.title')} · ${outLabel(id)}` : t('out.title');
  const o = wins.get(id);
  if (o) {
    const f = (k: Fit) => (o.fit === k ? '● ' : '') + t(`out.fit${k}`);
    openPop(x, y, title, [
      { label: f(0), sub: t('out.fit0_sub'), act: () => setFit(id, 0) },
      { label: f(1), sub: t('out.fit1_sub'), act: () => setFit(id, 1) },
      { label: f(2), sub: t('out.fit2_sub'), act: () => setFit(id, 2) },
      { sep: ' ' },
      { label: t('out.focus'), act: () => o.win.focus() },
      { label: t('out.identify'), sub: t('out.identify_sub'), act: () => identifyOut() },
      { label: t('out.close'), act: () => closeOut(id) },
    ]);
    return;
  }
  const items: PopItem[] = [];
  const api = screenApi();
  const det = await screens();
  const multi = !!det && det.screens.length > 1;
  det?.screens.forEach((s, i) => {
    if (s === det.currentScreen && det.screens.length > 1) return;
    items.push({
      label: screenName(s, i),
      sub: `${s.width}×${s.height}${s.isPrimary ? ' · ' + t('out.primary') : ''}${s.isInternal ? ' · ' + t('out.internal') : ''}`,
      act: () => open(id, s),
    });
  });
  if (items.length) items.unshift({ sep: t('out.pick_screen') });
  items.push({ label: t('out.window'), sub: t('out.window_sub'), act: () => open(id, null) });
  if (!multi && !api) items.push({ label: t('out.no_api'), sub: t('out.no_api_sub') });
  openPop(x, y, title, items);
}

/** Bir Çıkış modülünün kendi menüsü (modül panelindeki "Ekrana gönder"): ekranın ortasında açılır. */
export async function outMenuFor(id: string): Promise<void> {
  await outputMenu(id, innerWidth / 2 - 130, innerHeight / 3);
}

/** "Ekrana gönder" menüsü. Tek Çıkış varsa doğrudan onun menüsü; birden çoksa çıkış listesi. */
export async function outMenu(x: number, y: number): Promise<void> {
  pruneOut();
  const outs = outputs();
  if (outs.length <= 1) {
    const id = outs[0]?.id;
    if (!id) {
      toast(t('out.none'), null, null, 4000);
      return;
    }
    await outputMenu(id, x, y);
    return;
  }
  const items: PopItem[] = [{ sep: t('out.outputs', { n: outs.length }) }];
  outs.forEach((n, i) => {
    const o = wins.get(n.id);
    items.push({
      label: (o ? '● ' : '') + t('out.n', { n: i + 1 }),
      sub: o ? `${t('out.is_open')} · ${t(`out.fit${o.fit}`)}` : t('out.is_closed'),
      act: () => void outputMenu(n.id, x, y),
    });
  });
  items.push({ sep: ' ' });
  items.push({ label: t('out.arrange'), sub: t('out.arrange_sub'), act: () => void arrange() });
  if (wins.size) {
    items.push({ label: t('out.identify'), sub: t('out.identify_sub'), act: () => identifyOut() });
    items.push({ label: t('out.close_all'), act: () => closeOut() });
  }
  openPop(x, y, t('out.title'), items);
}
