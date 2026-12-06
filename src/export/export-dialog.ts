import { $, esc } from '../core/dom';
import { t } from '../core/i18n';
import { ASPECT_NAMES, QUALITY_NAMES, S, invalidate, resolutionFor } from '../core/state';
import { KEYS, LS } from '../core/storage';
import { ui } from '../core/bus';
import { hasLiveAudio, rewindAudio } from '../core/audio-bus';
import { applyRes } from '../graph/project';
import { IC } from '../editor/icons';
import { toast } from '../editor/toast';
import { saveFile } from '../viewer/save-file';
import {
  EXPORT_LIMITS,
  clampSettings,
  estimateBytes,
  exportFileName,
  formatBytes,
  pickMime,
  progressAt,
  videoBitrate,
  type ExportSettings,
} from './export-plan';
import { canRecord, startCapture, type Capture } from './recorder';

/**
 * Final dışa aktarma: sınırlı süre, seçilen çözünürlük ve kare hızı, ses dahil.
 * Kayıt gerçek zamanlıdır; bitince dosya doğrudan indirilir (mobilde paylaşım da sunulur).
 */
type Phase = 'setup' | 'run' | 'done';
let phase: Phase = 'setup';
let cfg: ExportSettings = clampSettings(readSaved());
let cap: Capture | null = null;
let t0 = 0;
let prev: { q: number; playing: boolean } | null = null;
let result: { blob: Blob; name: string } | null = null;

/* hızlı kayıt (önizleme düğmesi) */
let quick: Capture | null = null;
let quickT0 = 0;

const box = () => $('#exp');
const glc = () => $<HTMLCanvasElement>('#glc');

function readSaved(): Partial<ExportSettings> | null {
  try {
    return JSON.parse(LS.get(KEYS.export) ?? 'null') as Partial<ExportSettings> | null;
  } catch {
    return null;
  }
}

const seg = (k: string, items: [number, string][], cur: number) =>
  `<div class="seg" data-k="${k}">${items
    .map(([v, l]) => `<button type="button" data-v="${v}" aria-pressed="${v === cur}">${esc(l)}</button>`)
    .join('')}</div>`;

function summary(): string {
  const [w, h] = resolutionFor(cfg.q, S.res.a);
  const audio = cfg.audio && hasLiveAudio();
  const { ext } = pickMime(
    (x) => (typeof MediaRecorder === 'function' ? MediaRecorder.isTypeSupported(x) : false),
    audio,
  );
  return t('export.summary', {
    w,
    h,
    fps: cfg.fps,
    sec: cfg.sec,
    size: formatBytes(estimateBytes({ ...cfg, audio }, w, h)),
    fmt: ext.toUpperCase(),
  });
}

function render(): void {
  const el = box().querySelector<HTMLElement>('.expbody');
  if (!el) return;
  el.dataset.phase = phase;
  if (phase === 'setup') {
    const audioOk = hasLiveAudio();
    el.innerHTML =
      `<h3>${esc(t('export.duration'))}</h3>${seg(
        'sec',
        EXPORT_LIMITS.durations.map((s) => [s, t('export.sec', { n: s })]),
        cfg.sec,
      )}` +
      `<h3>${esc(t('export.resolution'))} <small>${esc(ASPECT_NAMES[S.res.a] ?? '')}</small></h3>${seg(
        'q',
        QUALITY_NAMES.map((x, i) => [i, x]),
        cfg.q,
      )}` +
      `<h3>${esc(t('export.fps'))}</h3>${seg(
        'fps',
        EXPORT_LIMITS.fps.map((f) => [f, `${f} fps`]),
        cfg.fps,
      )}` +
      `<h3>${esc(t('export.quality'))}</h3>${seg(
        'hq',
        [
          [0, t('export.q_std')],
          [1, t('export.q_high')],
        ],
        cfg.hq ? 1 : 0,
      )}` +
      `<label class="exrow"><span>${esc(t('export.audio'))}<small>${esc(
        audioOk ? t('export.audio_on') : t('export.audio_none'),
      )}</small></span><input class="tog" type="checkbox" data-k="audio"${cfg.audio ? ' checked' : ''}></label>` +
      `<label class="exrow"><span>${esc(t('export.from_start'))}<small>${esc(
        t('export.from_start_sub'),
      )}</small></span><input class="tog" type="checkbox" data-k="fromStart"${cfg.fromStart ? ' checked' : ''}></label>` +
      `<p class="exsum">${esc(summary())}</p><p class="exnote">${esc(t('export.note'))}</p>` +
      `<button class="exgo" type="button" data-act="go">${IC.rec}<span>${esc(t('export.start'))}</span></button>`;
  } else if (phase === 'run') {
    el.innerHTML =
      `<p class="exstat">${esc(t('export.recording'))}</p><div class="exbar"><i></i></div>` +
      `<p class="exleft"></p><p class="exnote">${esc(t('export.keep_open'))}</p>` +
      `<button class="exsec" type="button" data-act="cancel">${esc(t('export.cancel'))}</button>`;
  } else if (result) {
    const share = canShare(result.blob, result.name);
    el.innerHTML =
      `<p class="exdone">${IC.check}<b>${esc(t('export.done'))}</b></p>` +
      `<p class="exsum">${esc(result.name)} · ${esc(formatBytes(result.blob.size))}</p>` +
      `<button class="exgo" type="button" data-act="again">${IC.down}<span>${esc(t('export.download_again'))}</span></button>` +
      (share ? `<button class="exsec" type="button" data-act="share">${esc(t('export.share'))}</button>` : '') +
      `<button class="exsec" type="button" data-act="new">${esc(t('export.new'))}</button>`;
  }
}

function canShare(blob: Blob, name: string): boolean {
  try {
    const f = new File([blob], name, { type: blob.type });
    return typeof navigator.canShare === 'function' && navigator.canShare({ files: [f] });
  } catch {
    return false;
  }
}

export function openExport(): void {
  if (!canRecord()) {
    toast(t('toast.rec_unsupported'));
    return;
  }
  if (quick) void stopQuick();
  if (phase === 'done') phase = 'setup';
  box().hidden = false;
  render();
}

function closeExport(): void {
  if (phase === 'run') return; // önce iptal
  box().hidden = true;
  if (phase === 'done') phase = 'setup';
}

function restoreState(): void {
  S.exporting = false;
  if (prev) {
    if (S.res.q !== prev.q) {
      S.res.q = prev.q;
      applyRes();
    }
    S.playing = prev.playing;
    prev = null;
  }
  ui.updPlay();
  invalidate();
}

function begin(): void {
  prev = { q: S.res.q, playing: S.playing };
  if (cfg.q !== S.res.q) {
    S.res.q = cfg.q;
    applyRes();
  }
  if (cfg.fromStart) {
    S.time = 0;
    S.timeW = 0;
    rewindAudio();
  }
  S.playing = true;
  S.exporting = true;
  ui.updPlay();
  invalidate();
  cap = startCapture(glc(), { fps: cfg.fps, bitrate: videoBitrate(S.W, S.H, cfg.fps, cfg.hq), audio: cfg.audio });
  if (!cap) {
    restoreState();
    toast(t('toast.rec_fail'));
    return;
  }
  t0 = performance.now();
  phase = 'run';
  render();
}

async function finish(): Promise<void> {
  const c = cap;
  if (!c) return;
  cap = null;
  const name = exportFileName(new Date(), c.ext, S.W, S.H, cfg.sec);
  const blob = await c.stop();
  restoreState();
  result = { blob, name };
  saveFile(name, blob); // doğrudan teslim
  phase = 'done';
  if (box().hidden) toast(t('export.done_toast', { name }), null, null, 6000);
  render();
}

function cancel(reason?: string): void {
  cap?.cancel();
  cap = null;
  restoreState();
  phase = 'setup';
  render();
  if (reason) toast(reason, null, null, 5000);
}

/** Döngüden her karede çağrılır: ilerleme, süre sınırı. */
export function exportTick(now: number): void {
  if (cap && phase === 'run') {
    const { p, left } = progressAt(now - t0, cfg.sec);
    const bar = box().querySelector<HTMLElement>('.exbar i');
    if (bar) bar.style.width = (p * 100).toFixed(1) + '%';
    const l = box().querySelector<HTMLElement>('.exleft');
    const txt = t('export.left', { n: left });
    if (l && l.textContent !== txt) l.textContent = txt;
    if (p >= 1) void finish();
  }
  if (quick && now - quickT0 >= EXPORT_LIMITS.quickMaxSec * 1000) void stopQuick();
}

/* ---------- hızlı kayıt ---------- */
export const quickElapsed = (now: number): number | null => (quick ? (now - quickT0) / 1000 : null);

export function quickRecUI(): void {
  const b = $('#vRec');
  b.classList.toggle('rec', !!quick);
  b.innerHTML = quick ? IC.stop : IC.rec;
  b.title = quick ? t('viewer.rec_stop') : t('viewer.rec');
}

async function stopQuick(): Promise<void> {
  const c = quick;
  if (!c) return;
  quick = null;
  quickRecUI();
  const sec = Math.round((performance.now() - quickT0) / 1000);
  const blob = await c.stop();
  const name = exportFileName(new Date(), c.ext, S.W, S.H, sec);
  saveFile(name, blob);
  toast(t('toast.video_saved', { n: sec, size: formatBytes(blob.size) }), null, null, 5000);
}

export function toggleQuickRec(): void {
  if (quick) {
    void stopQuick();
    return;
  }
  if (cap) return;
  const c = startCapture(glc(), { fps: 30, bitrate: videoBitrate(S.W, S.H, 30, true), audio: true });
  if (!c) {
    toast(t(canRecord() ? 'toast.rec_fail' : 'toast.rec_unsupported'));
    return;
  }
  quick = c;
  quickT0 = performance.now();
  quickRecUI();
  toast(t('toast.rec_started', { n: EXPORT_LIMITS.quickMaxSec }));
}

export function initExport(): void {
  const el = document.createElement('div');
  el.id = 'exp';
  el.hidden = true;
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.innerHTML = `<div class="expbox"><div class="exph"><b></b><button class="ib" type="button" data-act="close"></button></div><div class="expbody"></div></div>`;
  document.body.appendChild(el);
  const head = el.querySelector('.exph b');
  if (head) head.textContent = t('export.title');
  const x = el.querySelector<HTMLElement>('[data-act="close"]');
  if (x) {
    x.innerHTML = IC.x;
    x.setAttribute('aria-label', t('common.close'));
  }
  el.addEventListener('click', (e) => {
    const tg = e.target as HTMLElement;
    if (tg === el) return closeExport();
    const sb = tg.closest<HTMLElement>('.seg button[data-v]');
    if (sb && phase === 'setup') {
      const k = sb.parentElement?.dataset.k as keyof ExportSettings | undefined;
      const v = Number(sb.dataset.v);
      if (k === 'hq') cfg.hq = v === 1;
      else if (k === 'sec' || k === 'q' || k === 'fps') cfg[k] = v;
      cfg = clampSettings(cfg);
      LS.set(KEYS.export, JSON.stringify(cfg));
      render();
      return;
    }
    const act = tg.closest<HTMLElement>('[data-act]')?.dataset.act;
    if (act === 'close') closeExport();
    else if (act === 'go') begin();
    else if (act === 'cancel') cancel();
    else if (act === 'again' && result) saveFile(result.name, result.blob);
    else if (act === 'share' && result) {
      const f = new File([result.blob], result.name, { type: result.blob.type });
      void navigator.share({ files: [f] }).catch(() => {});
    } else if (act === 'new') {
      phase = 'setup';
      render();
    }
  });
  el.addEventListener('change', (e) => {
    const c = e.target as HTMLInputElement;
    const k = c.dataset.k;
    if (k === 'audio' || k === 'fromStart') {
      cfg[k] = c.checked;
      LS.set(KEYS.export, JSON.stringify(cfg));
      render();
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && cap) cancel(t('export.cancel_hidden'));
  });
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !box().hidden) closeExport();
  });
}

export const exportOpen = (): boolean => !box().hidden;
