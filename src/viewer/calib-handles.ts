import { IDX, RT, S, invalidate } from '../core/state';
import { t } from '../core/i18n';
import { commit } from '../graph/history';
import { ui } from '../core/bus';
import { area } from './corner-handles';
import { toggleFullscreen } from './viewer';
import { parsePins, pinsStr, project, refPoints, solveCam, worldPoint, type ProjCam } from '../nodes/mapping/calib';
import { calibModel, calibOn, camOf, setCam } from '../nodes/three-d/render';

/**
 * Projektör kalibrasyonu tutamaçları. Render "Projektör (kalibre)" kamerasında "Kalibre et"e basılınca modelin
 * köşe noktaları önizlemede görünür. Bir noktayı gerçek nesnede göründüğü yere sürükle: kamera her harekette
 * yeniden çözülür, model parmağı izler. Sabitlenen noktalar turuncu ve numaralıdır; çift dokunma sabitlemeyi kaldırır.
 * Önizleme kendiliğinden tam ekrana geçer; "Bitti" ile çıkılır.
 */
let box: HTMLDivElement | null = null;
let svg: SVGSVGElement | null = null;
let info: HTMLElement | null = null;
let raf = 0;
let autoFs = false;
/** Sürükleme göreli: parmak noktanın tam üstüne değmese de nokta zıplamaz. */
let drag: { vi: number; start: ProjCam; moved: boolean; fx: number; fy: number; hx: number; hy: number } | null = null;
let lastTap = { vi: -1, at: 0 };
let refs: { key: string; idx: number[] } = { key: '', idx: [] };

const MODAL = '#learn:not([hidden]),#gal:not([hidden]),#exp:not([hidden]),#pk:not([hidden])';
const SVGNS = 'http://www.w3.org/2000/svg';

function node() {
  const n = S.sel ? IDX.byId.get(S.sel) : undefined;
  const rt = n ? RT.get(n.id) : undefined;
  return n && rt && n.type === 'render' && Number(n.p.kam) === 1 && calibOn(rt) ? { n, rt } : null;
}

function finish(): void {
  const s = node();
  if (s) s.rt.s.calib = false;
  ui.renderPanel();
}

function build(): HTMLDivElement {
  const el = document.createElement('div');
  el.id = 'calib';
  el.innerHTML = `<svg></svg><div class="cbar"><span class="cinfo"></span><button type="button" class="cdone">${t('nodes.render.calib_done')}</button></div>`;
  svg = el.querySelector('svg');
  info = el.querySelector('.cinfo');
  el.querySelector('.cdone')?.addEventListener('click', finish);
  el.addEventListener('pointerdown', (e) => {
    const h = (e.target as Element).closest<SVGGElement>('g[data-vi]');
    const s = node();
    if (!h || !s) return;
    e.preventDefault();
    e.stopPropagation();
    try {
      (e.target as Element).setPointerCapture(e.pointerId);
    } catch {
      /* eğitimin yapay işaretçisi: yakalama gerekmez */
    }
    const c = h.querySelector('circle');
    drag = {
      vi: Number(h.dataset.vi),
      start: camOf(s.n),
      moved: false,
      fx: e.clientX,
      fy: e.clientY,
      hx: Number(c?.getAttribute('cx')) || e.clientX,
      hy: Number(c?.getAttribute('cy')) || e.clientY,
    };
  });
  el.addEventListener('pointermove', (e) => {
    const s = node();
    const m = s && calibModel(s.n);
    if (!drag || !s || !m) return;
    const a = area();
    const u = (drag.hx + e.clientX - drag.fx - a.left) / a.width;
    const v = 1 - (drag.hy + e.clientY - drag.fy - a.top) / a.height;
    const pins = parsePins(s.n.p.pins).filter((p) => p.i !== drag?.vi);
    pins.push({ i: drag.vi, u: Math.round(u * 1e4) / 1e4, v: Math.round(v * 1e4) / 1e4 });
    drag.moved = true;
    s.n.p.pins = pinsStr(pins);
    const { cam } = solveCam(
      drag.start,
      pins.map((p) => ({ X: worldPoint(m.P, m.m, p.i), u: p.u, v: p.v })),
      S.W / S.H,
    );
    setCam(s.n, cam);
    invalidate();
  });
  const end = () => {
    const d = drag;
    drag = null;
    const s = node();
    if (!d || !s) return;
    if (d.moved) return commit();
    // çift dokunma: sabitlemeyi kaldır
    const now = performance.now();
    if (lastTap.vi === d.vi && now - lastTap.at < 350) {
      s.n.p.pins = pinsStr(parsePins(s.n.p.pins).filter((p) => p.i !== d.vi));
      commit();
      lastTap = { vi: -1, at: 0 };
    } else lastTap = { vi: d.vi, at: now };
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  document.body.appendChild(el);
  return el;
}

function place(): void {
  const s = node();
  const m = s && calibModel(s.n);
  if (!box || !svg || !s || !m) return stop();
  const on = !document.querySelector(MODAL);
  box.hidden = !on;
  const fs = document.body.classList.contains('fs');
  // her cihazda tam ekran: noktalar büyük görünsün, ayrıntı kaçmasın
  if (on && !fs) {
    autoFs = true;
    toggleFullscreen();
  }
  if (refs.key !== m.key) refs = { key: m.key, idx: refPoints(m.P, m.m) };
  const a = area();
  const cam = camOf(s.n);
  const asp = S.W / S.H;
  const pins = parsePins(s.n.p.pins);
  const ids = [...new Set([...refs.idx, ...pins.map((p) => p.i)])];
  let h = '';
  let err = 0;
  ids.forEach((vi) => {
    const pin = pins.find((p) => p.i === vi);
    const pr = project(cam, asp, worldPoint(m.P, m.m, vi));
    const px = (u: number, v: number): [number, number] => [a.left + u * a.width, a.top + (1 - v) * a.height];
    if (pin) {
      const [x, y] = px(pin.u, pin.v);
      if (pr) {
        const [qx, qy] = px(pr[0], pr[1]);
        err += Math.hypot((pr[0] - pin.u) * asp, pr[1] - pin.v);
        h += `<line x1="${x}" y1="${y}" x2="${qx}" y2="${qy}"/><circle class="pr" cx="${qx}" cy="${qy}" r="3"/>`;
      }
      const k = pins.indexOf(pin) + 1;
      h += `<g data-vi="${vi}" class="on"><circle cx="${x}" cy="${y}" r="12"/><text x="${x}" y="${y + 4}">${k}</text></g>`;
    } else if (pr) {
      const [x, y] = px(pr[0], pr[1]);
      h += `<g data-vi="${vi}"><circle cx="${x}" cy="${y}" r="11"/><circle class="dot" cx="${x}" cy="${y}" r="2.5"/></g>`;
    }
  });
  if (!drag || svg.childElementCount === 0) svg.innerHTML = h;
  else {
    // sürüklerken öğeleri yeniden kurma (işaretçi yakalaması kopmasın): yalnız konumları güncelle
    const tmp = document.createElementNS(SVGNS, 'svg');
    tmp.innerHTML = h;
    if (tmp.childElementCount === svg.childElementCount)
      [...tmp.children].forEach((c, i) => {
        const o = svg?.children[i];
        if (!o) return;
        if (o.tagName !== c.tagName) return;
        for (const at of c.getAttributeNames()) o.setAttribute(at, c.getAttribute(at) ?? '');
        if (c.tagName === 'g') o.innerHTML = c.innerHTML;
      });
    else svg.innerHTML = h;
  }
  if (info)
    info.textContent = pins.length
      ? t('nodes.render.calib_err', { n: pins.length, px: ((err / pins.length) * S.H).toFixed(1) })
      : t('nodes.render.calib_start');
  raf = requestAnimationFrame(place);
}

function stop(): void {
  cancelAnimationFrame(raf);
  raf = 0;
  drag = null;
  if (box) box.hidden = true;
  if (autoFs) {
    autoFs = false;
    if (document.body.classList.contains('fs')) toggleFullscreen();
  }
}

/** Seçim / panel değişince çağrılır. */
export function syncCalib(): void {
  if (!node()) return stop();
  box ??= build();
  const done = box.querySelector('.cdone');
  if (done) done.textContent = t('nodes.render.calib_done');
  if (!raf) raf = requestAnimationFrame(place);
}
