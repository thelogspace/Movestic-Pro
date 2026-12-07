import { $, isMobile } from '../core/dom';
import { compById, mainOut } from '../graph/comps';
import { mmss, stamp } from '../core/format';
import { t } from '../core/i18n';
import { clamp } from '../core/math';
import { gl, QUAD } from '../core/gl/context';
import { prog, u1, ui } from '../core/gl/program';
import { IDX, RT, S, VISIBLE, G, invalidate } from '../core/state';
import { defOf } from '../graph/defs';
import type { Runtime } from '../core/types';
import { IC } from '../editor/icons';
import { toast } from '../editor/toast';
import { measureGraph } from '../editor/node-view';
import { saveFile } from './save-file';
import { quickElapsed, quickRecUI, toggleQuickRec } from '../export/export-dialog';
import { outMenu, outOpen, pruneOut, pushOut } from './out-window';
import { closeStage, openStage, stageOpen } from '../live/stage';
import { pieceAspect } from '../nodes/mapping/split';

const glc = () => $<HTMLCanvasElement>('#glc');
let atlas: HTMLCanvasElement | null = null;
let actx: CanvasRenderingContext2D | null = null;
let thumbCursor = 0;
let shot = false;
let vmsg: string | null = null;
let thumbCb: ((c: HTMLCanvasElement) => void) | null = null;

/** Bir sonraki çizilen karede önizleme tuvalini verir (WebGL tamponu yalnız çizildiği karede okunabilir). */
export function requestThumb(cb: (c: HTMLCanvasElement) => void): void {
  thumbCb = cb;
  invalidate();
}

/** Önizlenecek modül: seçili (Seçili modunda) ya da Çıkış. */
export function viewTarget(): string | null {
  if (S.viewMode === 'sel' && S.sel) {
    const c = compById(S.sel);
    const m = c && mainOut(c);
    const n = IDX.byId.get(m ?? S.sel);
    if (n && defOf(n.type).out !== 'num') return n.id;
  }
  // birden çok Çıkış varsa seçili olan önizlenir (çoklu projektör)
  if (S.sel && IDX.byId.get(S.sel)?.type === 'cikis') return S.sel;
  return G.nodes.find((n) => n.type === 'cikis')?.id ?? null;
}

export function updViewChip(): void {
  const b = $('#vMode');
  b.textContent = S.viewMode === 'sel' ? t('viewer.selected') : t('viewer.output');
  b.setAttribute('aria-pressed', String(S.viewMode === 'sel'));
}

export function onResolution(): void {
  const c = glc();
  c.width = S.W;
  c.height = S.H;
  if (atlas) {
    atlas.width = S.W;
    atlas.height = S.H;
  }
  lastAr = '';
}

function setVmsg(s: string): void {
  if (s === vmsg) return;
  vmsg = s;
  const m = $('#vmsg');
  m.textContent = s;
  m.hidden = !s;
}

/** Görünen modüllerin küçük önizlemeleri: 4×4'lük atlasta GPU'da çizilip 2B tuvallere kopyalanır. */
const THUMBS: Runtime[] = [];
export function drawThumbs(): void {
  THUMBS.length = 0;
  for (const id of VISIBLE) {
    const n = IDX.byId.get(id);
    if (!n || defOf(n.type).out === 'num') continue;
    const rt = RT.get(id);
    if (rt?.ctx) THUMBS.push(rt);
  }
  if (!THUMBS.length) return;
  const count = Math.min(16, THUMBS.length);
  const start = THUMBS.length > 16 ? thumbCursor : 0;
  thumbCursor = THUMBS.length > 16 ? (thumbCursor + 16) % THUMBS.length : 0;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, S.W, S.H);
  gl.clearColor(0, 0, 0, 1);
  gl.clear(gl.COLOR_BUFFER_BIT);
  const pg = prog('_show');
  gl.useProgram(pg.p);
  u1(pg, 'uChk', 1);
  ui(pg, 't0', 0);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindVertexArray(QUAD);
  for (let i = 0; i < count; i++) {
    const rt = THUMBS[(start + i) % THUMBS.length];
    if (!rt?.out) continue;
    gl.viewport((i & 3) * S.TW, S.H - ((i >> 2) + 1) * S.TH, S.TW, S.TH);
    gl.bindTexture(gl.TEXTURE_2D, rt.out);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  if (!atlas) {
    atlas = document.createElement('canvas');
    atlas.width = S.W;
    atlas.height = S.H;
    actx = atlas.getContext('2d');
  }
  if (!actx) return;
  actx.drawImage(glc(), 0, 0);
  for (let i = 0; i < count; i++) {
    const rt = THUMBS[(start + i) % THUMBS.length];
    const c = rt?.ctx;
    if (!c || !rt) continue;
    if (c.canvas.width !== S.TW) {
      c.canvas.width = S.TW;
      c.canvas.height = S.TH;
    }
    if (!rt.out) {
      c.fillStyle = '#0d0b11';
      c.fillRect(0, 0, S.TW, S.TH);
      continue;
    }
    c.drawImage(atlas, (i & 3) * S.TW, (i >> 2) * S.TH, S.TW, S.TH, 0, 0, S.TW, S.TH);
  }
}

/** Dokuyu ekran tamponuna çizer. */
function blit(tex: WebGLTexture): void {
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, S.W, S.H);
  const pg = prog('_show');
  gl.useProgram(pg.p);
  u1(pg, 'uChk', 0);
  ui(pg, 't0', 0);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.bindVertexArray(QUAD);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

/**
 * Çıkış pencerelerini besler. Önizleme o Çıkış'ı gösteriyorsa çizimden sonra aynı kare kopyalanır ('post');
 * değilse Çıkış önce tampona çizilip kopyalanır ('pre'), sonra önizleme üstüne çizilir. Birden çok pencere
 * (çoklu projektör) varsa her biri kendi Çıkış'ını alır.
 */
/**
 * Çıkış'ın gösterim oranı: zincirin yukarısında (ilk girişler boyunca) bir Projektör Bölme varsa o parçanın
 * gerçek oranı, yoksa tuvalin oranı. Böylece bölünmüş parça pencerede gerilmez.
 */
function outAspect(id: string): number {
  let cur = id;
  for (let k = 0; k < 12; k++) {
    const w = IDX.inWire.get(cur + '|0');
    if (!w) break;
    const n = IDX.byId.get(w.a);
    if (!n) break;
    if (n.type === 'bolme') return pieceAspect(n.p, S.W, S.H);
    cur = n.id;
  }
  return S.W / S.H;
}

export function feedOutput(stage: 'pre' | 'post'): void {
  if (!outOpen()) return;
  if (stage === 'pre') pruneOut();
  for (const id of S.outIds) {
    const same = S.viewTarget === id;
    if (stage === 'pre' && !same) {
      const tex = RT.get(id)?.out;
      if (!tex) continue;
      blit(tex);
      pushOut(id, glc(), outAspect(id));
    } else if (stage === 'post' && same) pushOut(id, glc(), outAspect(id));
  }
}

let lastAr = '';
let lastBox = '';
let shownAr = 16 / 9;
/**
 * Önizlemenin en-boyu: Projektör Bölme'den beslenen Çıkış kendi parça oranıyla, öbürleri tuval oranıyla.
 * Tuval kutunun ortasına o oranda yerleştirilir (tam ekranda da).
 */
function syncAspect(): void {
  const id = S.viewTarget;
  const a = id && IDX.byId.get(id)?.type === 'cikis' ? outAspect(id) : S.W / S.H;
  const v = a.toFixed(4);
  if (v !== lastAr) {
    lastAr = v;
    shownAr = a;
    document.documentElement.style.setProperty('--ar', v);
  }
  placeCanvas();
}
function placeCanvas(): void {
  const vw = $('#vw');
  const W = vw.clientWidth;
  const H = vw.clientHeight;
  if (!W || !H) return;
  let w = W;
  let h = H;
  if (w / h > shownAr) w = h * shownAr;
  else h = w / shownAr;
  const key = `${W}x${H}:${lastAr}`;
  if (key === lastBox) return;
  lastBox = key;
  const s = glc().style;
  s.left = `${(W - w) / 2}px`;
  s.top = `${(H - h) / 2}px`;
  s.width = `${w}px`;
  s.height = `${h}px`;
}

export function drawViewer(): void {
  syncAspect();
  const rt = S.viewTarget ? RT.get(S.viewTarget) : undefined;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, S.W, S.H);
  if (rt?.out) {
    blit(rt.out);
    setVmsg('');
  } else {
    gl.clearColor(0.03, 0.03, 0.04, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    setVmsg(S.viewTarget ? t('viewer.no_image') : t('viewer.empty'));
  }
  if (thumbCb && rt?.out) {
    const cb = thumbCb;
    thumbCb = null;
    cb(glc());
  }
  if (shot) {
    shot = false;
    glc().toBlob((b) => {
      if (b) saveFile(`ilmek-${stamp()}.png`, b);
    }, 'image/png');
  }
}

/** Sayı modüllerinin küçük grafikleri. */
export function drawScopes(): void {
  for (const id of VISIBLE) {
    const n = IDX.byId.get(id);
    if (!n || defOf(n.type).out !== 'num') continue;
    const rt = RT.get(id);
    const c = rt?.ctx;
    if (!c || !rt) continue;
    const w = c.canvas.width;
    const h = c.canvas.height;
    c.fillStyle = '#0d0b11';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#3a3345';
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(0, h / 2);
    c.lineTo(w, h / 2);
    c.stroke();
    c.strokeStyle = '#e58fd0';
    c.lineWidth = 4;
    c.lineJoin = 'round';
    c.beginPath();
    for (let i = 0; i < 64; i++) {
      const v = rt.hist[(rt.hi + 1 + i) & 63] ?? 0;
      const x = (i / 63) * (w - 96);
      const y = h - 10 - clamp(v, 0, 1) * (h - 20);
      if (i) c.lineTo(x, y);
      else c.moveTo(x, y);
    }
    c.stroke();
    c.fillStyle = '#f1ecf6';
    c.font = '700 26px system-ui, sans-serif';
    c.textAlign = 'right';
    c.fillText(rt.val.toFixed(2), w - 8, h / 2 + 9);
  }
}

export function requestShot(): void {
  shot = true;
  invalidate();
}

let fsNative = false;
export function toggleFullscreen(): void {
  const on = !document.body.classList.contains('fs');
  document.body.classList.toggle('fs', on);
  try {
    if (on) void document.documentElement.requestFullscreen?.().catch(() => {});
    else if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  } catch {
    /* tam ekran desteklenmiyor: CSS ile tam ekran yeterli */
  }
}

/** fps / kayıt süresi göstergesi. */
let fc = 0;
let ft = 0;
export function tickFps(dt: number, now: number): void {
  fc++;
  ft += dt;
  if (ft >= 0.5) {
    const q = quickElapsed(now);
    $('#fps').textContent = q !== null ? '● ' + mmss(q) : Math.round(fc / ft) + ' fps';
    fc = 0;
    ft = 0;
  }
}

export function initViewer(): void {
  const vw = $('#vw');
  new ResizeObserver(placeCanvas).observe(vw);
  const ptr = (e: PointerEvent) => {
    const r = glc().getBoundingClientRect();
    S.ptr.x = clamp((e.clientX - r.left) / r.width, 0, 1);
    S.ptr.y = clamp(1 - (e.clientY - r.top) / r.height, 0, 1);
  };
  vw.addEventListener('pointermove', ptr);
  vw.addEventListener('pointerdown', (e) => {
    ptr(e);
    S.ptr.down = 1;
  });
  addEventListener('pointerup', () => (S.ptr.down = 0));
  vw.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('.vbar')) return;
    if (isMobile() && !document.body.classList.contains('fs')) {
      vw.classList.toggle('big');
      setTimeout(measureGraph, 250);
    }
  });
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement && document.body.classList.contains('fs') && fsNative)
      document.body.classList.remove('fs');
    fsNative = !!document.fullscreenElement;
  });
  $('#vMode').onclick = (e) => {
    e.stopPropagation();
    S.viewMode = S.viewMode === 'sel' ? 'out' : 'sel';
    updViewChip();
    invalidate();
    if (S.viewMode === 'sel' && !S.sel) toast(t('toast.pick_to_preview'));
  };
  $('#vFs').onclick = (e) => {
    e.stopPropagation();
    toggleFullscreen();
  };
  $('#vShot').onclick = (e) => {
    e.stopPropagation();
    requestShot();
  };
  $('#vRec').onclick = (e) => {
    e.stopPropagation();
    toggleQuickRec();
  };
  $('#vOut').onclick = (e) => {
    e.stopPropagation();
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    void outMenu(r.left - 200, r.top - 8);
  };
  $('#vOut').innerHTML = IC.screen;
  $('#vStage').innerHTML = IC.sliders;
  $('#vStage').onclick = (e) => {
    e.stopPropagation();
    if (stageOpen()) closeStage();
    else openStage();
  };
  $('#vShot').innerHTML = IC.cam;
  $('#vFs').innerHTML = IC.full;
  quickRecUI();
}
