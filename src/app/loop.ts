import { S } from '../core/state';
import { computeNeeded, evaluate } from '../graph/evaluate';
import { computeVisible } from '../editor/node-view';
import { livePanel } from '../editor/panel';
import { tickTimecode } from '../editor/topbar';
import { drawScopes, drawThumbs, drawViewer, feedOutput, tickFps, viewTarget } from '../viewer/viewer';
import { onOutClose, outWindow } from '../viewer/out-window';
import { exportTick } from '../export/export-dialog';
import { tlTick } from '../live/timeline';
import { effectiveRate, syncTransport } from '../live/transport';

/**
 * Tek rAF döngüsü. Sekme gizlenince durur (visibilitychange), dt en fazla 0.1 sn.
 * Duraklatılmışken yalnızca bir şey değiştiğinde (S.dirty) çizer; aksi halde CPU/GPU boşta kalır.
 * Çıkış penceresi açıkken ana sekme gizlense de döngü o pencerenin rAF'iyle sürer (canlı gösteri).
 */
let raf = 0;
let last = 0;
let running = false;
let host: Window = window;

function schedule(): void {
  raf = host.requestAnimationFrame(frame);
}

function cancel(): void {
  try {
    host.cancelAnimationFrame(raf);
  } catch {
    /* pencere kapanmış */
  }
}

function setHost(w: Window | null): void {
  cancel();
  host = w ?? window;
  if (running) schedule();
}

function frame(): void {
  schedule();
  const now = performance.now(); // pencereler arası zaman tabanı farklı olabilir: hep bu pencerenin saati
  const real = Math.max((now - last) / 1000, 0);
  const dt = Math.min(real, 0.1);
  last = now;
  if (S.offline) return; // kare kare dışa aktarma kendi zamanını sürer
  exportTick(now); // süre sınırı duraklatılmışken de işler
  syncTransport(); // ses / video dosyaları oynat-duraklat ve hızı izler
  if (!S.playing && !S.dirty) return;
  S.dirty = false;
  // yavaş çekim: zaman ve simülasyon adımı aynı oranda küçülür; duraklatılmışken kare adımı bir kez ilerletir
  const rate = effectiveRate();
  S.dt = S.playing ? dt * rate : S.stepDt;
  S.stepDt = 0;
  if (S.playing) {
    S.time += dt * rate;
    S.timeW = S.time % 1000;
  }
  S.frame++;
  S.viewTarget = viewTarget();
  computeVisible();
  computeNeeded();
  evaluate();
  const lite = S.exporting || document.hidden; // dışa aktarırken / arka planda yalnızca çıkış çizilir
  feedOutput('pre');
  if (!lite && (S.frame % 2 === 0 || !S.playing)) drawThumbs();
  drawViewer();
  feedOutput('post');
  if (!lite && (S.frame % 2 === 1 || !S.playing)) drawScopes();
  if (!lite && (S.frame % 6 === 0 || !S.playing)) livePanel();
  if (!lite) tlTick();
  tickFps(real, now); // gerçek süre: yavaş cihazda fps doğru görünsün
  tickTimecode();
}

export function startLoop(): void {
  if (running) return;
  running = true;
  last = performance.now();
  S.dirty = true;
  schedule();
}

export function stopLoop(): void {
  running = false;
  cancel();
}

export function initLoop(): void {
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      setHost(null);
      startLoop();
      return;
    }
    const w = outWindow();
    if (w) setHost(w);
    else stopLoop();
  });
  onOutClose(() => {
    if (!document.hidden) return;
    // sekme gizli: döngü kalan bir çıkış penceresinin saatine geçer, hiç kalmadıysa durur
    const w = outWindow();
    if (w) setHost(w);
    else {
      setHost(null);
      stopLoop();
    }
  });
  startLoop();
}
