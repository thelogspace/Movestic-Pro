import type { NodeDef, Params, Runtime } from '../../core/types';
import { TAU, hsv, rgb, type RGB } from '../../core/math';
import { S as STATE } from '../../core/state';
import { A, B, C, Grp, N, S, X } from '../../graph/params';
import { P, sel, str, tgt } from '../../graph/evaluate';
import { local } from '../../graph/local-state';
import { ATLAS_SIZE, atlasFor, type GlyphAtlas } from './glyph-atlas';
import { layoutText, type Layout } from './text-layout';
import {
  ANIM,
  ANIM_COUNT,
  applyAnim,
  applyLoop,
  localProgress,
  newFx,
  orderRanks,
  resetFx,
  timelineAt,
  type AnimParams,
  type LoopFx,
} from './text-animator';
import { STRIDE, drawGlyphs, type TextStyle } from './text-renderer';

/** Sistem yazı tipleri (web yazı tipi indirilmez). # yerine boyut yazılır. */
const FONTS = [
  '800 #px system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif',
  '700 #px Georgia, "Times New Roman", serif',
  '700 #px ui-monospace, "Cascadia Mono", Consolas, Menlo, monospace',
  '400 #px Impact, "Arial Black", "Helvetica Neue", sans-serif',
  'italic 400 #px "Segoe Script", "Brush Script MT", "Snell Roundhand", cursive',
  '300 #px system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif',
];
const SCRAMBLE = Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&@$*+=<>?/');
const CURSOR = '|';

interface TextState {
  key: string;
  layout: Layout | null;
  ranks: Float32Array;
  units: number;
  data: Float32Array;
  t0: number;
}

const ts = (rt: Runtime) =>
  local<TextState>(rt, () => ({
    key: '',
    layout: null,
    ranks: new Float32Array(0),
    units: 1,
    data: new Float32Array(0),
    t0: 0,
  }));

const FX = newFx();
const AP: AnimParams = { kind: 0, easing: 0, amount: 1, em: 1, lineH: 1, time: 0, started: false };
const LP: LoopFx = { wave: 0, jitter: 0, pulse: 0, speed: 1, spread: 0 };
const STYLE: TextStyle = {
  outline: 0,
  only: false,
  outCol: [0, 0, 0],
  glow: 0,
  grad: false,
  c2: [1, 1, 1],
  shadow: 0,
  shadowOff: 0,
};

const is =
  (k: string, ...v: number[]) =>
  (p: Params) =>
    v.includes(Number(p[k]));
const gt0 = (k: string) => (p: Params) => Number(p[k]) > 0;

function fontString(i: number): string {
  return (FONTS[i] ?? FONTS[0] ?? 'bold #px sans-serif').replace('#', String(ATLAS_SIZE));
}

/** Düzen ve sıra tablosu yalnızca metin/yazı tipi/sıra değişince yeniden hesaplanır. */
function prepare(
  st: TextState,
  atlas: GlyphAtlas,
  text: string,
  tracking: number,
  unitMode: number,
  order: number,
  anim: number,
): Layout {
  const key = [text, atlas.font, tracking, unitMode, order, anim].join('\u0001');
  if (st.layout && st.key === key) return st.layout;
  const lay = layoutText(text, (s) => atlas.measure(s), tracking * ATLAS_SIZE);
  for (const g of lay.glyphs) atlas.get(g.ch);
  if (anim === ANIM.scramble) for (const c of SCRAMBLE) atlas.get(c);
  atlas.get(CURSOR);
  st.units = unitMode === 0 ? lay.glyphs.length : unitMode === 1 ? lay.words : unitMode === 2 ? lay.lines : 1;
  st.ranks = orderRanks(Math.max(st.units, 1), order, 7);
  const need = (lay.glyphs.length + 1) * STRIDE;
  if (st.data.length < need) st.data = new Float32Array(Math.max(need, st.data.length * 2));
  st.layout = lay;
  st.key = key;
  return lay;
}

export const textNode: NodeDef = {
  key: 'yazi',
  cat: 'txt',
  ab: 'Yz',
  isNew: true,
  ins: [],
  out: 'img',
  ps: [
    Grp('metin'),
    X('yazi', 'ilmek'),
    S('font', FONTS.length),
    N('boy', 0.03, 1, 0.26),
    N('aralik', -0.2, 1, 0),
    N('satir', 0.6, 2.5, 1.1),
    S('hiza', 3, 1),
    N('px', -1, 1, 0),
    N('py', -1, 1, 0),
    Grp('gorunum'),
    C('renk', '#ffffff'),
    S('dolgu', 4),
    C('renk2', '#ff7a59', is('dolgu', 1, 2)),
    N('kontur', 0, 1, 0),
    C('krenk', '#ff7a59', gt0('kontur')),
    B('ksadece', 0, gt0('kontur')),
    N('isima', 0, 1, 0),
    N('golge', 0, 1, 0),
    Grp('animasyon'),
    S('anim', ANIM_COUNT, ANIM.maskUp),
    S('zaman', 3),
    N('sure', 0.1, 10, 1.2, 0.05),
    N('bekle', 0, 10, 1.6, 0.1, is('zaman', 0)),
    N('ilerleme', 0, 1, 1, 0.001, is('zaman', 2)),
    S('birim', 4),
    S('sira', 5),
    N('ortus', 0, 1, 0.3),
    S('yumus', 6, 2),
    N('guc', 0, 3, 1),
    S('cikis', 2, 0, is('zaman', 0)),
    B('imlec', 1, is('anim', ANIM.typewriter)),
    A('bas'),
    Grp('hareket', true),
    N('dalga', 0, 1, 0),
    N('titre', 0, 1, 0),
    N('nabiz', 0, 1, 0),
    N('shiz', 0, 4, 1),
    N('sfaz', 0, 2, 0.4),
    Grp('yol', true),
    S('yol', 3),
    N('egri', -2, 2, 0.6, 0.01, (p) => Number(p.yol) > 0),
    N('kay', -2, 2, 0),
  ],
  run(n, rt) {
    const st = ts(rt);
    const W = STATE.W;
    const H = STATE.H;
    const atlas = atlasFor(fontString(sel(n, 'font')));
    const anim = sel(n, 'anim');
    const unitMode = sel(n, 'birim');
    const lay = prepare(st, atlas, str(n, 'yazi'), P(n, 'aralik'), unitMode, sel(n, 'sira'), anim);

    if (st.t0 > STATE.time) st.t0 = 0;
    const time = STATE.time - st.t0;
    const tl = timelineAt(time, {
      mode: sel(n, 'zaman'),
      duration: P(n, 'sure'),
      hold: P(n, 'bekle'),
      manual: P(n, 'ilerleme'),
    });
    const em = Math.max(2, P(n, 'boy') * H);
    const scale = em / ATLAS_SIZE;
    const lineH = em * P(n, 'satir');
    const blockW = Math.max(lay.maxWidth * scale, 1);
    const cx = W / 2 + (P(n, 'px') * W) / 2;
    const cy = H / 2 - (P(n, 'py') * H) / 2;
    const align = sel(n, 'hiza');
    const capH = atlas.capHeight * scale;
    const path = sel(n, 'yol');
    const bend = P(n, 'egri');
    const marquee = P(n, 'kay');
    const span = Math.max(blockW, W) + em * 2;
    const shift = marquee ? (((time * marquee * em * 2) % span) + span) % span : 0;
    const sameOrder = sel(n, 'cikis') === 1;
    const overlap = P(n, 'ortus');
    const vs = atlas.vScale();

    AP.kind = anim;
    AP.easing = sel(n, 'yumus');
    AP.amount = P(n, 'guc');
    AP.em = em;
    AP.lineH = lineH;
    AP.time = time;
    AP.started = tl.g > 0;
    LP.wave = P(n, 'dalga');
    LP.jitter = P(n, 'titre');
    LP.pulse = P(n, 'nabiz');
    LP.speed = P(n, 'shiz');
    LP.spread = P(n, 'sfaz');

    const fill = sel(n, 'dolgu');
    const c1 = rgb(n.p.renk);
    const c2 = rgb(n.p.renk2);
    const total = lay.glyphs.length;
    const d = st.data;
    let count = 0;
    let cursorX = -1;
    let cursorLine = 0;

    for (const g of lay.glyphs) {
      const unit = unitMode === 0 ? g.idx : unitMode === 1 ? g.word : unitMode === 2 ? g.line : 0;
      let r = st.ranks[unit] ?? 0;
      if (tl.out && sameOrder) r = 1 - r;
      const p = anim === ANIM.none ? 1 : localProgress(tl.g, r, overlap, st.units);
      resetFx(FX);
      applyAnim(FX, AP, p, g.idx * 13 + 1);
      applyLoop(FX, LP, g.idx, time, em);
      const lw = (lay.lineWidths[g.line] ?? 0) * scale;
      const startX = align === 0 ? cx - blockW / 2 : align === 1 ? cx - lw / 2 : cx + blockW / 2 - lw;
      const orig = atlas.get(g.ch);
      if (FX.alpha > 0.001 && anim === ANIM.typewriter) {
        cursorX = startX + (g.x + orig.adv) * scale;
        cursorLine = g.line;
      }
      if (FX.alpha <= 0.001) continue;
      const ch = FX.scramble >= 0 ? (SCRAMBLE[FX.scramble % SCRAMBLE.length] ?? g.ch) : g.ch;
      const ag = ch === g.ch ? orig : atlas.get(ch);
      if (!ag.w) continue;
      const lineY = cy + (g.line - (lay.lines - 1) / 2) * lineH;
      const base = lineY + capH / 2;
      const penX = startX + g.x * scale + ((orig.adv - ag.adv) * scale) / 2;
      const w = ag.w * scale;
      const h = ag.h * scale;
      let x = penX + ag.ox * scale + w / 2;
      let y = base + ag.oy * scale + h / 2;
      let rot = FX.rot;
      // yol: düz, yay, dalga
      let xr = x - cx;
      if (marquee) xr = ((((xr + shift + span / 2) % span) + span) % span) - span / 2;
      x = cx + xr;
      if (path === 1 && Math.abs(bend) > 1e-3) {
        const th = (xr / blockW) * bend * Math.PI;
        const R = blockW / (bend * Math.PI);
        const yo = y - cy;
        x = cx + (R - yo) * Math.sin(th);
        y = cy + R - (R - yo) * Math.cos(th);
        rot += th;
      } else if (path === 2) {
        const k = (TAU * 1.5) / blockW;
        const amp = bend * em * 0.6;
        y += Math.sin(xr * k) * amp;
        rot += Math.atan(Math.cos(xr * k) * k * amp);
      }
      const pr = rot - FX.rot;
      const cr = Math.cos(pr);
      const sr = Math.sin(pr);
      x += FX.dx * cr - FX.dy * sr;
      y += FX.dx * sr + FX.dy * cr;
      let col: RGB = c1;
      if (fill === 1) {
        const f = total > 1 ? g.idx / (total - 1) : 0;
        col = [c1[0] + (c2[0] - c1[0]) * f, c1[1] + (c2[1] - c1[1]) * f, c1[2] + (c2[2] - c1[2]) * f];
      } else if (fill === 3) col = hsv((g.idx / Math.max(total, 1)) * 0.8 + time * 0.08, 0.7, 1);
      const o = count * STRIDE;
      d[o] = x;
      d[o + 1] = y;
      d[o + 2] = w * FX.sx;
      d[o + 3] = h * FX.sy;
      d[o + 4] = rot;
      d[o + 5] = FX.rx;
      d[o + 6] = FX.ry;
      d[o + 7] = Math.min(FX.alpha, 1);
      d[o + 8] = ag.u0;
      d[o + 9] = ag.v0 * vs;
      d[o + 10] = ag.u1;
      d[o + 11] = ag.v1 * vs;
      d[o + 12] = col[0];
      d[o + 13] = col[1];
      d[o + 14] = col[2];
      d[o + 15] = FX.blur;
      d[o + 16] = FX.mask ? lineY - lineH * 0.62 : 1;
      d[o + 17] = FX.mask ? lineY + lineH * 0.5 : 0;
      d[o + 18] = 0;
      d[o + 19] = scale * Math.max(FX.sx, FX.sy);
      count++;
    }

    // daktilo imleci
    if (anim === ANIM.typewriter && sel(n, 'imlec') && (tl.g < 1 || Math.floor(time * 2) % 2 === 0)) {
      const ag = atlas.get(CURSOR);
      const lw0 = (lay.lineWidths[0] ?? 0) * scale;
      const x0 = align === 0 ? cx - blockW / 2 : align === 1 ? cx - lw0 / 2 : cx + blockW / 2 - lw0;
      const x = cursorX >= 0 ? cursorX : x0;
      const lineY = cy + (cursorLine - (lay.lines - 1) / 2) * lineH;
      const o = count * STRIDE;
      const w = ag.w * scale;
      const h = ag.h * scale;
      d.set([x + ag.ox * scale + w / 2 + em * 0.04, lineY + capH / 2 + ag.oy * scale + h / 2, w, h, 0, 0, 0, 1], o);
      d.set([ag.u0, ag.v0 * vs, ag.u1, ag.v1 * vs, c1[0], c1[1], c1[2], 0, 1, 0, 0, scale], o + 8);
      count++;
    }

    STYLE.outline = P(n, 'kontur') * 0.55;
    STYLE.only = !!sel(n, 'ksadece');
    STYLE.outCol = rgb(n.p.krenk);
    STYLE.glow = P(n, 'isima') * 1.5;
    STYLE.grad = fill === 2;
    STYLE.c2 = c2;
    STYLE.shadow = P(n, 'golge');
    STYLE.shadowOff = em * 0.06;
    const tg = tgt(rt, 'o');
    drawGlyphs(tg, atlas, d, count, STYLE);
    rt.out = tg.tex;
  },
  act(_n, rt) {
    ts(rt).t0 = STATE.time;
  },
};
