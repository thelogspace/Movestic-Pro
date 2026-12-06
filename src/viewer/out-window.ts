import { t } from '../core/i18n';
import { KEYS, LS } from '../core/storage';
import { S, invalidate } from '../core/state';
import { toast } from '../editor/toast';
import { openPop } from '../editor/popover';
import { fitRect, type Fit } from './fit-rect';

/**
 * Çıkış penceresi: Çıkış modülünün görüntüsünü ayrı bir pencerede (projeksiyon, ikinci ekran, LED duvar)
 * tam ekran gösterir. Düzenleyici bu ekranda kalır; çalışma sırasında ayarlar canlı değiştirilebilir.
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

let win: Window | null = null;
let cv: HTMLCanvasElement | null = null;
let cx: CanvasRenderingContext2D | null = null;
let fit: Fit = (Number(LS.get(KEYS.outFit) ?? 0) % 3) as Fit;
const closers = new Set<() => void>();

export const outWindow = (): Window | null => (win && !win.closed ? win : null);
export const outOpen = (): boolean => !!outWindow();
/** Pencere kapanınca (döngü, yeniden kendi rAF'ine döner). */
export function onOutClose(fn: () => void): void {
  closers.add(fn);
}

function closed(): void {
  win = null;
  cv = null;
  cx = null;
  S.liveOut = false;
  for (const fn of closers) fn();
  invalidate();
}

export function closeOut(): void {
  const w = win;
  closed();
  try {
    w?.close();
  } catch {
    /* zaten kapalı */
  }
}

/** Her karede çağrılır: tuvalin o anki içeriğini çıkış penceresine çizer. */
export function pushOut(src: HTMLCanvasElement): void {
  const w = win;
  if (!w || !cv || !cx) return;
  if (w.closed) {
    closed();
    return;
  }
  const dpr = Math.min(w.devicePixelRatio || 1, 2);
  const W = Math.max(1, Math.round(w.innerWidth * dpr));
  const H = Math.max(1, Math.round(w.innerHeight * dpr));
  if (cv.width !== W || cv.height !== H) {
    cv.width = W;
    cv.height = H;
  }
  const [x, y, dw, dh] = fitRect(src.width, src.height, W, H, fit);
  if (fit === 0) cx.clearRect(0, 0, W, H);
  cx.drawImage(src, 0, 0, src.width, src.height, x, y, dw, dh);
}

const CSS = `html,body{margin:0;height:100%;background:#000;overflow:hidden}canvas{display:block;width:100%;height:100%}
#h{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);font:600 14px system-ui,sans-serif;color:#fff;background:#000a;
padding:10px 16px;border-radius:999px;transition:opacity .6s;pointer-events:none;white-space:nowrap}body.idle{cursor:none}body.idle #h{opacity:0}`;

function setupWindow(w: Window, screenFs: boolean): void {
  const d = w.document;
  d.title = t('out.title');
  const style = d.createElement('style');
  style.textContent = CSS;
  d.head.appendChild(style);
  d.body.replaceChildren();
  cv = d.createElement('canvas');
  const hint = d.createElement('div');
  hint.id = 'h';
  hint.textContent = t('out.hint');
  d.body.append(cv, hint);
  cx = cv?.getContext('2d', { alpha: false }) ?? null;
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
    if (win === w) closed();
  });
  if (screenFs) void d.documentElement.requestFullscreen().catch(() => {}); // izin varsa doğrudan tam ekran
}

function open(target: ScreenInfo | null): void {
  if (outOpen()) closeOut();
  const feat = target
    ? `popup,left=${target.availLeft},top=${target.availTop},width=${target.availWidth},height=${target.availHeight}`
    : `popup,width=${Math.min(1280, screen.availWidth)},height=${Math.min(720, screen.availHeight)}`;
  const w = window.open('', 'ilmek-out', feat);
  if (!w) {
    toast(t('out.blocked'), null, null, 5000);
    return;
  }
  win = w;
  try {
    setupWindow(w, !!target);
  } catch {
    closeOut();
    toast(t('out.blocked'), null, null, 5000);
    return;
  }
  S.liveOut = true;
  invalidate();
  toast(t(target ? 'out.opened_screen' : 'out.opened'), null, null, 6000);
}

function setFit(f: Fit): void {
  fit = f;
  LS.set(KEYS.outFit, String(f));
  invalidate();
}

function screenName(s: ScreenInfo, i: number): string {
  return s.label || t('out.screen_n', { n: i + 1 });
}

/** "Ekrana gönder" menüsü: açıkken ayarlar, kapalıyken ekran listesi. */
export async function outMenu(x: number, y: number): Promise<void> {
  if (outOpen()) {
    const f = (k: Fit) => (fit === k ? '● ' : '') + t(`out.fit${k}`);
    openPop(x, y, t('out.title'), [
      { label: f(0), sub: t('out.fit0_sub'), act: () => setFit(0) },
      { label: f(1), sub: t('out.fit1_sub'), act: () => setFit(1) },
      { label: f(2), sub: t('out.fit2_sub'), act: () => setFit(2) },
      { sep: ' ' },
      { label: t('out.focus'), act: () => outWindow()?.focus() },
      { label: t('out.close'), act: closeOut },
    ]);
    return;
  }
  const items: { label?: string; sub?: string; sep?: string; act?: () => void }[] = [];
  let multi = false;
  const api = screenApi();
  if (api) {
    try {
      const det = await api();
      multi = det.screens.length > 1;
      det.screens.forEach((s, i) => {
        if (s === det.currentScreen && det.screens.length > 1) return;
        items.push({
          label: screenName(s, i),
          sub: `${s.width}×${s.height}${s.isPrimary ? ' · ' + t('out.primary') : ''}${s.isInternal ? ' · ' + t('out.internal') : ''}`,
          act: () => open(s),
        });
      });
    } catch {
      /* izin verilmedi: pencere elle taşınır */
    }
  }
  if (items.length) items.unshift({ sep: t('out.pick_screen') });
  items.push({ label: t('out.window'), sub: t('out.window_sub'), act: () => open(null) });
  if (!multi && !api) items.push({ label: t('out.no_api'), sub: t('out.no_api_sub') });
  openPop(x, y, t('out.title'), items);
}
