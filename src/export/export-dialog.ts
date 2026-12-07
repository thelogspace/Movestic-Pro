import { $, COARSE, esc } from '../core/dom';
import { t } from '../core/i18n';
import { gl } from '../core/gl/context';
import { ASPECT_NAMES, QUALITY_NAMES, S, invalidate, resolutionFor } from '../core/state';
import { KEYS, LS } from '../core/storage';
import { ui } from '../core/bus';
import { hasLiveAudio, rewindAudio } from '../core/audio-bus';
import { clockHasTrack } from '../core/media-clock';
import { applyRes } from '../graph/project';
import { IC } from '../editor/icons';
import { toast } from '../editor/toast';
import { saveFile } from '../viewer/save-file';
import {
  EXPORT_LIMITS,
  chosenVideoBitrate,
  clampSettings,
  isOffline,
  estimateBytes,
  exportFileName,
  formatBytes,
  frameCount,
  frameName,
  framesFolderName,
  pickMime,
  progressAt,
  videoBitrate,
  type ExportMode,
  type ExportSettings,
} from './export-plan';
import { canMp4, renderMp4 } from './mp4-encode';
import { canRecord, startCapture, type Capture } from './recorder';
import { renderFrames } from './frames';
import { ZIP_MAX_BYTES, ZipWriter } from './zip';

/**
 * Final dışa aktarma. Üç kip:
 *  - MP4: kare kare çizilip tarayıcının H.264 / AAC kodlayıcısıyla kodlanır (takılmasız; bit hızları seçilir).
 *  - Canlı kayıt: gerçek zamanlı kayıt (MP4/WebM), ses dahil; seçilen süre kadar sürer.
 *  - PNG dizisi: sabit zaman adımıyla çizilen kayıpsız kareler (+ WAV ses); klasöre ya da ZIP'e yazılır.
 */
type Phase = 'setup' | 'run' | 'done';
type Result =
  { kind: 'file'; blob: Blob; name: string; title: string } | { kind: 'folder'; name: string; frames: number };
let phase: Phase = 'setup';
let cfg: ExportSettings = clampSettings(readSaved());
let cap: Capture | null = null;
let t0 = 0;
let prev: { q: number; playing: boolean } | null = null;
let result: Result | null = null;
/** kare kare iş: iptal bayrağı */
let job: { cancel: boolean } | null = null;

/* hızlı kayıt (önizleme düğmesi) */
let quick: Capture | null = null;
let quickT0 = 0;

const box = () => $('#exp');
const glc = () => $<HTMLCanvasElement>('#glc');

type DirPicker = (o?: { id?: string; mode?: 'readwrite' }) => Promise<FileSystemDirectoryHandle>;
const dirPicker = (): DirPicker | null => {
  const f = (window as unknown as { showDirectoryPicker?: DirPicker }).showDirectoryPicker;
  return typeof f === 'function' ? f.bind(window) : null;
};

/** Kare kare çıktıda cihazın kaldırabildiği en yüksek kalite indeksi (mobilde 1080p). */
function maxFrameQ(): number {
  if (COARSE) return EXPORT_LIMITS.maxQ;
  const dims = gl.getParameter(gl.MAX_VIEWPORT_DIMS) as Int32Array;
  const lim = Math.min(
    gl.getParameter(gl.MAX_TEXTURE_SIZE) as number,
    gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) as number,
    dims[0] ?? 0,
    dims[1] ?? 0,
  );
  let q: number = EXPORT_LIMITS.maxQ;
  for (let i = q + 1; i <= EXPORT_LIMITS.maxFrameQ; i++) {
    const [w, h] = resolutionFor(i, S.res.a);
    if (Math.max(w, h) <= lim) q = i;
  }
  return q;
}

function readSaved(): Partial<ExportSettings> | null {
  try {
    return JSON.parse(LS.get(KEYS.export) ?? 'null') as Partial<ExportSettings> | null;
  } catch {
    return null;
  }
}

function save(): void {
  cfg = clampSettings(cfg, maxFrameQ());
  LS.set(KEYS.export, JSON.stringify(cfg));
}

const seg = (k: string, items: [number, string][], cur: number) =>
  `<div class="seg" data-k="${k}">${items
    .map(([v, l]) => `<button type="button" data-v="${v}" aria-pressed="${v === cur}">${esc(l)}</button>`)
    .join('')}</div>`;

const toZip = () => cfg.dest === 1 || !dirPicker();

function summary(): string {
  const [w, h] = resolutionFor(cfg.q, S.res.a);
  if (cfg.mode === 2) {
    const audio = cfg.audio && clockHasTrack();
    return t('export.mp4_summary', {
      w,
      h,
      fps: cfg.fps,
      sec: cfg.sec,
      vb: (chosenVideoBitrate(cfg, w, h) / 1e6).toFixed(1),
      ab: audio ? t('export.kbps', { n: cfg.abr }) : t('export.no_sound'),
      size: formatBytes(estimateBytes({ ...cfg, audio }, w, h)),
    });
  }
  if (cfg.mode === 1) {
    const audio = cfg.audio && clockHasTrack();
    return t('export.frames_summary', {
      w,
      h,
      fps: cfg.fps,
      n: frameCount(cfg),
      size: formatBytes(estimateBytes({ ...cfg, audio }, w, h)),
    });
  }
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

const row = (k: 'audio' | 'fromStart', label: string, sub: string, on: boolean) =>
  `<label class="exrow"><span>${esc(label)}<small>${esc(sub)}</small></span><input class="tog" type="checkbox" data-k="${k}"${on ? ' checked' : ''}></label>`;

function setupHtml(): string {
  const frames = cfg.mode === 1;
  const mp4 = cfg.mode === 2;
  const offline = isOffline(cfg.mode);
  const topQ = offline ? maxFrameQ() : EXPORT_LIMITS.maxQ;
  const rates: readonly number[] = offline ? EXPORT_LIMITS.frameFps : EXPORT_LIMITS.fps;
  let h = '';
  const modes: [number, string][] = [];
  if (canMp4()) modes.push([2, t('export.mode_mp4')]);
  if (canRecord()) modes.push([0, t('export.mode_video')]);
  modes.push([1, t('export.mode_frames')]);
  if (modes.length > 1) h += seg('mode', modes, cfg.mode);
  h +=
    `<h3>${esc(t('export.duration'))}</h3>${seg(
      'sec',
      EXPORT_LIMITS.durations.map((s) => [s, t('export.sec', { n: s })]),
      cfg.sec,
    )}` +
    `<h3>${esc(t('export.resolution'))} <small>${esc(ASPECT_NAMES[S.res.a] ?? '')}</small></h3>${seg(
      'q',
      QUALITY_NAMES.slice(0, topQ + 1).map((x, i) => [i, x]),
      cfg.q,
    )}` +
    `<h3>${esc(t('export.fps'))}</h3>${seg(
      'fps',
      rates.map((f) => [f, `${f} fps`]),
      cfg.fps,
    )}`;
  if (!frames) {
    const [vw, vh] = resolutionFor(cfg.q, S.res.a);
    const auto = (videoBitrate(vw, vh, cfg.fps, true) / 1e6).toFixed(0);
    h +=
      `<h3>${esc(t('export.vbr'))}</h3>${seg(
        'vbr',
        EXPORT_LIMITS.vbr.map((v) => [v, v ? t('export.mbps', { n: v }) : t('export.vbr_auto', { n: auto })]),
        cfg.vbr,
      )}` +
      `<h3>${esc(t(mp4 ? 'export.abr_aac' : 'export.abr'))}</h3>${seg(
        'abr',
        EXPORT_LIMITS.abr.map((v) => [v, t('export.kbps', { n: v })]),
        cfg.abr,
      )}`;
  }
  if (mp4) {
    const ok = clockHasTrack();
    h += row('audio', t('export.audio_mp4'), ok ? t('export.audio_mp4_on') : t('export.audio_wav_none'), cfg.audio);
  } else if (frames) {
    const ok = clockHasTrack();
    h += row('audio', t('export.audio_wav'), ok ? t('export.audio_wav_on') : t('export.audio_wav_none'), cfg.audio);
  } else {
    const ok = hasLiveAudio();
    h += row('audio', t('export.audio'), ok ? t('export.audio_on') : t('export.audio_none'), cfg.audio);
  }
  h += row('fromStart', t('export.from_start'), t('export.from_start_sub'), cfg.fromStart);
  if (frames && dirPicker())
    h += `<h3>${esc(t('export.dest'))}</h3>${seg(
      'dest',
      [
        [0, t('export.dest_folder')],
        [1, t('export.dest_zip')],
      ],
      cfg.dest,
    )}`;
  let note = mp4 ? t('export.mp4_note') : frames ? t('export.frames_note') : t('export.note');
  if (frames && toZip()) {
    const [w, hh] = resolutionFor(cfg.q, S.res.a);
    if (estimateBytes(cfg, w, hh) > ZIP_MAX_BYTES * 0.85) note = t('export.zip_big') + ' ' + note;
  }
  h +=
    `<p class="exsum">${esc(summary())}</p><p class="exnote">${esc(note)}</p>` +
    `<button class="exgo" type="button" data-act="go">${offline ? IC.down : IC.rec}<span>${esc(
      t(mp4 ? 'export.start_mp4' : frames ? 'export.start_frames' : 'export.start'),
    )}</span></button>`;
  return h;
}

function render(): void {
  const el = box().querySelector<HTMLElement>('.expbody');
  if (!el) return;
  el.dataset.phase = phase;
  if (phase === 'setup') {
    el.innerHTML = setupHtml();
  } else if (phase === 'run') {
    const frames = !!job;
    el.innerHTML =
      `<p class="exstat">${esc(t(frames ? 'export.rendering' : 'export.recording'))}</p><div class="exbar"><i></i></div>` +
      `<p class="exleft"></p><p class="exnote">${esc(t(frames ? 'export.frames_keep' : 'export.keep_open'))}</p>` +
      `<button class="exsec" type="button" data-act="cancel">${esc(t('export.cancel'))}</button>`;
  } else if (result?.kind === 'file') {
    const share = canShare(result.blob, result.name);
    el.innerHTML =
      `<p class="exdone">${IC.check}<b>${esc(result.title)}</b></p>` +
      `<p class="exsum">${esc(result.name)} · ${esc(formatBytes(result.blob.size))}</p>` +
      `<button class="exgo" type="button" data-act="again">${IC.down}<span>${esc(t('export.download_again'))}</span></button>` +
      (share ? `<button class="exsec" type="button" data-act="share">${esc(t('export.share'))}</button>` : '') +
      `<button class="exsec" type="button" data-act="new">${esc(t('export.new'))}</button>`;
  } else if (result?.kind === 'folder') {
    el.innerHTML =
      `<p class="exdone">${IC.check}<b>${esc(t('export.done_folder'))}</b></p>` +
      `<p class="exsum">${esc(result.name)} · ${esc(t('export.frames_n', { n: result.frames }))}</p>` +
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
  // ilk açılışta MP4 (varsa); desteklenmeyen kip seçiliyse kullanılabilir olana geçilir
  if (!LS.get(KEYS.export) && canMp4()) cfg.mode = 2;
  if (cfg.mode === 2 && !canMp4()) cfg.mode = canRecord() ? 0 : 1;
  if (cfg.mode === 0 && !canRecord()) cfg.mode = canMp4() ? 2 : 1; // kare kare her tarayıcıda çalışır
  cfg = clampSettings(cfg, maxFrameQ());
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
  S.offline = false;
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

function applyExportRes(): void {
  prev = { q: S.res.q, playing: S.playing };
  if (cfg.q !== S.res.q) {
    S.res.q = cfg.q;
    applyRes();
  }
}

function begin(): void {
  if (cfg.mode === 1) {
    void beginFrames();
    return;
  }
  if (cfg.mode === 2) {
    void beginMp4();
    return;
  }
  applyExportRes();
  if (cfg.fromStart) {
    S.time = 0;
    S.timeW = 0;
    rewindAudio();
  }
  S.playing = true;
  S.exporting = true;
  ui.updPlay();
  invalidate();
  cap = startCapture(glc(), {
    fps: cfg.fps,
    bitrate: chosenVideoBitrate(cfg, S.W, S.H),
    audioBitrate: cfg.abr * 1000,
    audio: cfg.audio,
  });
  if (!cap) {
    restoreState();
    toast(t('toast.rec_fail'));
    return;
  }
  t0 = performance.now();
  phase = 'run';
  render();
}

/** Bilgi dosyası UTF-8 imiyle başlar: eski metin düzenleyiciler de Türkçe harfleri doğru gösterir. */
const BOM = String.fromCharCode(0xfeff);

async function writeTo(dir: FileSystemDirectoryHandle, name: string, blob: Blob): Promise<void> {
  const fh = await dir.getFileHandle(name, { create: true });
  const w = await fh.createWritable();
  await w.write(blob);
  await w.close();
}

/** Kare kare dışa aktarma: hedef seçilir (klasör izni tıklamayla birlikte istenmeli), sonra kareler çizilir. */
async function beginFrames(): Promise<void> {
  const [w, h] = resolutionFor(cfg.q, S.res.a);
  const name = framesFolderName(new Date(), w, h, cfg.fps);
  let dir: FileSystemDirectoryHandle | null = null;
  const pick = toZip() ? null : dirPicker();
  if (pick) {
    try {
      const root = await pick({ id: 'ilmek-frames', mode: 'readwrite' });
      dir = await root.getDirectoryHandle(name, { create: true });
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) toast(t('export.folder_fail'), null, null, 5000);
      return;
    }
  }
  const zip = dir ? null : new ZipWriter();
  const target = dir;
  const write = target
    ? (nm: string, b: Blob) => writeTo(target, nm, b)
    : async (nm: string, b: Blob) => zip?.add(nm, new Uint8Array(await b.arrayBuffer()));
  const me = (job = { cancel: false });
  applyExportRes();
  ui.updPlay();
  phase = 'run';
  render();
  const start = performance.now();
  let failed: string | null = null;
  try {
    const r = await renderFrames({
      fps: cfg.fps,
      sec: cfg.sec,
      fromStart: cfg.fromStart,
      audio: cfg.audio,
      write,
      cancelled: () => me.cancel,
      progress: (i, n) => frameProgress(i, n, start),
    });
    if (!me.cancel) {
      const info = [
        t('export.info_title'),
        t('export.info_res', { w: S.W, h: S.H }),
        t('export.info_fps', { fps: cfg.fps }),
        t('export.info_frames', { n: r.frames, last: frameName(r.frames - 1) }),
        r.audioRate ? t('export.info_audio', { rate: r.audioRate }) : t('export.info_noaudio'),
        '',
        t('export.info_howto', { fps: cfg.fps }),
        '',
      ].join('\r\n');
      await write(t('export.info_file'), new Blob([BOM + info], { type: 'text/plain;charset=utf-8' }));
      if (zip) {
        const blob = zip.finish();
        const file = name + '.zip';
        result = { kind: 'file', blob, name: file, title: t('export.done_zip') };
        saveFile(file, blob);
      } else result = { kind: 'folder', name, frames: r.frames };
    }
  } catch (e) {
    failed = e instanceof Error && e.message === 'zip-size' ? t('export.zip_big') : t('export.frames_fail');
  }
  job = null;
  restoreState();
  if (me.cancel || failed) {
    phase = 'setup';
    render();
    if (failed) toast(failed, null, null, 6000);
    else if (dir) toast(t('export.cancel_partial'), null, null, 5000);
    return;
  }
  phase = 'done';
  if (box().hidden) toast(t('export.done_frames_toast'), null, null, 6000);
  render();
}

/** Kare kare MP4: çiz, kodla, paketle, indir. */
async function beginMp4(): Promise<void> {
  const [w, h] = resolutionFor(cfg.q, S.res.a);
  const me = (job = { cancel: false });
  applyExportRes();
  ui.updPlay();
  phase = 'run';
  render();
  const start = performance.now();
  let failed: string | null = null;
  let r: Awaited<ReturnType<typeof renderMp4>> = null;
  try {
    r = await renderMp4(
      {
        fps: cfg.fps,
        sec: cfg.sec,
        fromStart: cfg.fromStart,
        audio: cfg.audio,
        videoBitrate: chosenVideoBitrate(cfg, w, h),
        audioBitrate: cfg.abr * 1000,
        cancelled: () => me.cancel,
        progress: (i, n) => frameProgress(i, n, start),
      },
      S.W,
      S.H,
    );
  } catch (e) {
    failed = e instanceof Error && e.message === 'mp4-video' ? t('export.mp4_unsupported') : t('export.mp4_fail');
  }
  job = null;
  restoreState();
  if (me.cancel || failed || !r) {
    phase = 'setup';
    render();
    if (failed) toast(failed, null, null, 7000);
    return;
  }
  const name = exportFileName(new Date(), 'mp4', w, h, cfg.sec);
  result = { kind: 'file', blob: r.blob, name, title: t('export.done') };
  saveFile(name, r.blob);
  phase = 'done';
  if (cfg.audio && clockHasTrack() && !r.audio) toast(t('export.mp4_noaudio'), null, null, 6000);
  else if (box().hidden) toast(t('export.done_toast', { name }), null, null, 6000);
  render();
}

function frameProgress(i: number, n: number, start: number): void {
  const bar = box().querySelector<HTMLElement>('.exbar i');
  if (bar) bar.style.width = ((i / n) * 100).toFixed(1) + '%';
  const l = box().querySelector<HTMLElement>('.exleft');
  if (!l) return;
  const el = (performance.now() - start) / 1000;
  const left = i > 2 ? Math.ceil((el / i) * (n - i)) : null;
  l.textContent = t('export.frame_of', { i, n }) + (left !== null ? ' · ' + t('export.eta', { t: fmtDur(left) }) : '');
}

const fmtDur = (s: number): string =>
  s >= 60 ? t('export.min_sec', { m: Math.floor(s / 60), s: s % 60 }) : t('export.sec', { n: s });

async function finish(): Promise<void> {
  const c = cap;
  if (!c) return;
  cap = null;
  const name = exportFileName(new Date(), c.ext, S.W, S.H, cfg.sec);
  const blob = await c.stop();
  restoreState();
  result = { kind: 'file', blob, name, title: t('export.done') };
  saveFile(name, blob); // doğrudan teslim
  phase = 'done';
  if (box().hidden) toast(t('export.done_toast', { name }), null, null, 6000);
  render();
}

function cancel(reason?: string): void {
  if (job) {
    job.cancel = true; // çizici döngüyü bitirir, beginFrames toparlar
    return;
  }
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
  if (cap || job) return;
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
      const k = sb.parentElement?.dataset.k;
      const v = Number(sb.dataset.v);
      if (k === 'hq') cfg.hq = v === 1;
      else if (k === 'mode') cfg.mode = ([0, 1, 2].includes(v) ? v : 0) as ExportMode;
      else if (k === 'vbr' || k === 'abr') cfg[k] = v;
      else if (k === 'dest') cfg.dest = v === 1 ? 1 : 0;
      else if (k === 'sec' || k === 'q' || k === 'fps') cfg[k] = v;
      save();
      render();
      return;
    }
    const act = tg.closest<HTMLElement>('[data-act]')?.dataset.act;
    if (act === 'close') closeExport();
    else if (act === 'go') begin();
    else if (act === 'cancel') cancel();
    else if (act === 'again' && result?.kind === 'file') saveFile(result.name, result.blob);
    else if (act === 'share' && result?.kind === 'file') {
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
      save();
      render();
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && cap) cancel(t('export.cancel_hidden')); // kare kare çizim arka planda da sürer
  });
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !box().hidden) closeExport();
  });
}

export const exportOpen = (): boolean => !box().hidden;
