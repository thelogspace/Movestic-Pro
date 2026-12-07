import { $, COARSE, esc, isMobile } from '../core/dom';
import { fmt } from '../core/format';
import { t, tl } from '../core/i18n';
import { ASPECT_NAMES, IDX, QUALITY_NAMES, RT, S, invalidate } from '../core/state';
import { caps } from '../core/gl/context';
import { clamp } from '../core/math';
import type { Comp, GraphNode, NumParam, ParamDef } from '../core/types';
import { CATS, defOf } from '../graph/defs';
import { P, tlTime } from '../graph/evaluate';
import { CURVE_N, curveStr, curveVals } from '../graph/params';
import { connect, removeWire, reaches, addNode } from '../graph/model';
import { commit, undo } from '../graph/history';
import { applyRes, liveMaxQ } from '../graph/project';
import { G } from '../core/state';
import { IC } from './icons';
import { openCompHelp, openHelp } from './help';
import { MAX_COMP_NAME, compById, compOf, collapsedComp, setOpen, togglePub, ungroup, upstream } from '../graph/comps';
import { startPick } from './comp-pick';
import { saveCompToLib } from '../library/comp-lib';
import { catName, groupName, inputName, nodeDesc, nodeName, options, paramHelp, paramName } from './labels';
import { COMP_C, centerOn, compName, drawWires, ensureVisible, fit, freeSpot, lay, NODE_W } from './node-view';
import { openPop, type PopItem } from './popover';
import { toast } from './toast';
import { openPicker } from './picker';
import { deleteSelected, duplicate } from './actions';
import { updViewChip } from '../viewer/viewer';
import { syncPins } from '../viewer/corner-handles';
import { syncTrackSelect } from '../viewer/track-select';
import { syncCalib } from '../viewer/calib-handles';
import { syncPointHandles } from '../viewer/point-handles';
import { keepFile } from '../library/asset-sync';
import { applyLook, canLuck, lookImg, lookName, looksFor, luck } from './looks';
import { fmtT, keyFromSlider, keyState, seekTo, toggleKey, toggleTimeline } from '../live/timeline';

const panel = () => $('#panel');
/** Satırın ait olduğu modül: bileşen panelinde satırlar [data-nid] içinde, modül panelinde seçili modül. */
function nodeFor(tg: Element | null): GraphNode | undefined {
  const w = tg?.closest<HTMLElement>('[data-nid]');
  if (w) return IDX.byId.get(w.dataset.nid ?? '');
  return S.sel ? IDX.byId.get(S.sel) : undefined;
}
/** Kapalı bileşenin içindeki modüle gitmek bileşeni açar. */
function gotoNode(id: string): void {
  const m = IDX.byId.get(id);
  if (!m) return;
  const c = collapsedComp(m.id);
  if (c) {
    setOpen(c, true);
    commit();
    drawWires();
  }
  select(m.id);
  centerOn(m);
}
const pdef = (n: GraphNode, k: string): ParamDef | undefined => defOf(n.type).ps.find((p) => p.k === k);
/** kapalı gruplar (oturum boyunca): tip|grup */
const CLOSED = new Map<string, boolean>();

/** Mobil alt sayfanın gerçek yüksekliği CSS'e (--sheet-h): bildirim onun hemen üstünde durur. */
let sheetRO: ResizeObserver | null = null;
function watchSheet(): void {
  if (sheetRO || typeof ResizeObserver === 'undefined') return;
  sheetRO = new ResizeObserver(() => document.body.style.setProperty('--sheet-h', panel().offsetHeight + 'px'));
  sheetRO.observe(panel());
}

export function select(id: string | null, quiet = false): void {
  const prev = S.sel;
  S.sel = id && (IDX.byId.has(id) || compById(id)) ? id : null;
  for (const [i, rt] of RT) rt.el?.classList.toggle('sel', i === S.sel);
  if (prev !== S.sel) drawWires(); // seçili modülün kabloları akış yönünde hareket eder
  if (prev !== S.sel || quiet || !panel().innerHTML) renderPanel();
  if (isMobile()) {
    watchSheet();
    document.body.classList.toggle('sheet', !!S.sel);
    if (!S.sel) document.body.classList.remove('tall');
    if (S.sel && !quiet) ensureVisible(IDX.byId.get(S.sel));
  }
  updViewChip();
  syncPins();
  syncTrackSelect();
  syncCalib();
  syncPointHandles();
  invalidate();
}

/** Eğri çizimi (viewBox 240×90): nokta konumları ve çizgiler; sürüklerken yerinde güncellenir. */
const CX = (i: number) => 10 + (i * 220) / (CURVE_N - 1);
const CY = (v: number) => 82 - v * 74;
function curveSVG(vals: number[]): string {
  const pts = vals.map((v, i) => `${CX(i).toFixed(1)},${CY(v).toFixed(1)}`).join(' ');
  return `<svg class="crvs" viewBox="0 0 240 90" preserveAspectRatio="none" role="img"><path class="crvg" d="M10 8H230M10 45H230M10 82H230"/><polygon class="crva" points="10,82 ${pts} 230,82"/><polyline class="crvl" points="${pts}"/>${vals
    .map((v, i) => `<circle class="crvpt" cx="${CX(i).toFixed(1)}" cy="${CY(v).toFixed(1)}" r="5"/>`)
    .join('')}</svg>`;
}
function updateCurve(svg: SVGSVGElement, vals: number[]): void {
  const pts = vals.map((v, i) => `${CX(i).toFixed(1)},${CY(v).toFixed(1)}`).join(' ');
  svg.querySelector('.crvl')?.setAttribute('points', pts);
  svg.querySelector('.crva')?.setAttribute('points', `10,82 ${pts} 230,82`);
  svg.querySelectorAll('.crvpt').forEach((c, i) => c.setAttribute('cy', CY(vals[i] ?? 0).toFixed(1)));
}

/** Eğriyi parmakla / fareyle çizme: sürüklenen yol üzerindeki bütün noktalar ayarlanır. */
function curveDrag(e: PointerEvent, svg: SVGSVGElement, n: GraphNode, k: string, def: string): void {
  e.preventDefault();
  const vals = curveVals(n.p[k], def);
  let last = -1;
  let lastV = 0;
  const at = (ev: PointerEvent) => {
    const r = svg.getBoundingClientRect();
    const x = ((ev.clientX - r.left) / r.width) * 240;
    const y = ((ev.clientY - r.top) / r.height) * 90;
    const i = clamp(Math.round(((x - 10) / 220) * (CURVE_N - 1)), 0, CURVE_N - 1);
    const v = clamp((82 - y) / 74, 0, 1);
    if (last >= 0 && last !== i) {
      const s = Math.sign(i - last);
      for (let j = last + s; j !== i; j += s) vals[j] = lastV + ((v - lastV) * (j - last)) / (i - last);
    }
    vals[i] = v;
    last = i;
    lastV = v;
    n.p[k] = curveStr(vals);
    updateCurve(svg, vals);
    invalidate();
  };
  at(e);
  svg.setPointerCapture(e.pointerId);
  const move = (ev: PointerEvent) => at(ev);
  const up = () => {
    svg.removeEventListener('pointermove', move);
    svg.removeEventListener('pointerup', up);
    svg.removeEventListener('pointercancel', up);
    commit();
  };
  svg.addEventListener('pointermove', move);
  svg.addEventListener('pointerup', up);
  svg.addEventListener('pointercancel', up);
}

function rowHTML(n: GraphNode, p: ParamDef): string {
  if (p.t === 'grp') return '';
  const rt = RT.get(n.id);
  const v = n.p[p.k];
  const id = 'p_' + n.id + '_' + p.k;
  const name = esc(paramName(n.type, p.k));
  const help = paramHelp(n.type, p.k);
  const tip = help ? ` title="${esc(help)}"` : '';
  if (p.t === 'num') {
    const w = IDX.paramWire.get(n.id + '|' + p.k);
    const src = w && IDX.byId.get(w.a);
    if (w && src)
      return `<div class="row lk" data-k="${p.k}"><span class="l"${tip}>${name}</span><div class="lkbox"><div class="lk1"><button class="chip" type="button" data-act="goto" data-id="${esc(src.id)}"><span class="pt t-num"></span>${esc(nodeName(src.type))} <small>${esc(src.id)}</small></button><output>${fmt(P(n, p.k), p.step)}</output><button class="ib sm" type="button" data-act="unlink" title="${esc(t('panel.unlink'))}" aria-label="${esc(t('panel.unlink'))}">${IC.x}</button></div><div class="lk2"><input type="number" class="lo" step="any" value="${w.lo}" aria-label="${name} min"><span>→</span><input type="number" class="hi" step="any" value="${w.hi}" aria-label="${name} max"></div></div></div>`;
    const ks = keyState(n, p.k);
    const cur = ks ? P(n, p.k) : v;
    return `<div class="row${ks ? ' an' : ''}" data-k="${p.k}"><label for="${id}"${tip}>${name}</label><input id="${id}" type="range" min="${p.min}" max="${p.max}" step="${p.step}" value="${cur}"><output tabindex="0" data-act="type" title="${esc(t('panel.type_value'))}">${fmt(cur, p.step)}</output><button class="ib sm" type="button" data-act="link" title="${esc(t('panel.animate'))}" aria-label="${esc(t('panel.animate'))}">${IC.wave}</button><button class="ib sm kb k${ks}" type="button" data-act="key" title="${esc(t('tl.key_btn'))}" aria-label="${esc(t('tl.key_btn'))}">${IC.key}</button></div>`;
  }
  if (p.t === 'sel') {
    const o = options(n.type, p.k);
    const cur = Number(v);
    if (o.length <= 4 && o.join('').length <= 24)
      return `<div class="row wide" data-k="${p.k}"><span class="l"${tip}>${name}</span><div class="seg">${o.map((x, i) => `<button type="button" data-v="${i}" aria-pressed="${cur === i}">${esc(x)}</button>`).join('')}</div></div>`;
    return `<div class="row wide" data-k="${p.k}"><label for="${id}"${tip}>${name}</label><select id="${id}">${o.map((x, i) => `<option value="${i}"${cur === i ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select></div>`;
  }
  if (p.t === 'col')
    return `<div class="row wide" data-k="${p.k}"><label for="${id}"${tip}>${name}</label><input id="${id}" type="color" value="${esc(v)}"></div>`;
  if (p.t === 'bool')
    return `<div class="row wide" data-k="${p.k}"><label for="${id}"${tip}>${name}</label><input id="${id}" class="tog" type="checkbox"${Number(v) ? ' checked' : ''}></div>`;
  if (p.t === 'text' && p.code)
    return `<div class="row code" data-k="${p.k}"><label for="${id}"${tip}>${name}</label><textarea id="${id}" rows="14" spellcheck="false" autocapitalize="off" autocomplete="off" wrap="off">${esc(v)}</textarea>${rt?.warn ? `<p class="cerr">${esc(rt.warn)}</p>` : ''}</div>`;
  if (p.t === 'text' && p.line)
    return `<div class="row wide" data-k="${p.k}"><label for="${id}"${tip}>${name}</label><textarea id="${id}" class="line" rows="1" inputmode="url" spellcheck="false" autocapitalize="off" autocomplete="off" wrap="off">${esc(v)}</textarea></div>`;
  if (p.t === 'text')
    return `<div class="row wide" data-k="${p.k}"><label for="${id}"${tip}>${name}</label><textarea id="${id}" rows="2">${esc(v)}</textarea></div>`;
  if (p.t === 'curve')
    return `<div class="row crv" data-k="${p.k}"><span class="l"${tip}>${name}</span>${curveSVG(curveVals(v, p.v))}</div>`;
  if (p.t === 'file')
    return `<div class="row wide" data-k="${p.k}"><span class="l">${name}</span><div><label class="chip">${esc(t('panel.pick_file'))}<input type="file" accept="${p.acc}" hidden></label><span class="fname">${esc(rt?.fname ?? (n.type === 'gorsel' ? t('panel.sample_image') : t('panel.none')))}</span></div></div>`;
  if (p.t === 'act') {
    const d = defOf(n.type);
    const key = (rt && d.actLabel?.(n, rt, p.k)) ?? `nodes.${n.type}.act.${p.k}`;
    return `<div class="row wide" data-k="${p.k}"><span class="l"></span><div><button class="chip" type="button" data-act="act">${(p.ic && (IC as Record<string, string>)[p.ic]) || IC.reset} ${esc(t(key))}</button></div></div>`;
  }
  return '';
}

/**
 * Sade panel: gruplu modülde ilk BASIC_GROUPS grup, grupsuz modülde ilk BASIC_PARAMS ayar görünür; kalanlar
 * "Daha fazla ayar" altında durur (açık / kapalı durumu modül türüne göre oturum boyunca hatırlanır). Başlık,
 * oradaki değiştirilmiş (varsayılandan farklı, bağlı ya da anahtar kareli) ayarları sayar; eğitim gizli bir
 * ayarı gösterirken bölüm kendiliğinden açılır (tutor).
 */
const BASIC_GROUPS = 3;
const BASIC_PARAMS = 6;
const MORE = '__more';

/** Ayar varsayılanından farklı mı (ya da bağlı / anahtar kareli). */
function changed(n: GraphNode, p: ParamDef): boolean {
  if (p.t === 'grp' || p.t === 'act' || p.t === 'file') return false;
  if (p.t === 'num') {
    if (IDX.paramWire.has(n.id + '|' + p.k) || keyState(n, p.k)) return true;
    return Math.abs(Number(n.p[p.k]) - Number(p.v)) > 1e-9;
  }
  return String(n.p[p.k]) !== String(p.v);
}

function paramsHTML(n: GraphNode): string {
  const d = defOf(n.type);
  const grouped = d.ps.some((p) => p.t === 'grp');
  const basic: string[] = [];
  const extra: string[] = [];
  let buf = basic;
  let open = false;
  let gi = -1;
  let shown = 0;
  let nExtra = 0;
  let nChanged = 0;
  const close = () => {
    if (open) buf.push('</details>');
    open = false;
  };
  for (const p of d.ps) {
    if (p.t === 'grp') {
      close();
      if (++gi >= BASIC_GROUPS) buf = extra;
      const closed = CLOSED.get(n.type + '|' + p.k) ?? !!p.closed;
      buf.push(`<details class="pg" data-g="${p.k}"${closed ? '' : ' open'}><summary>${esc(groupName(p.k))}</summary>`);
      open = true;
      continue;
    }
    if (p.when && !p.when(n.p)) continue;
    const row = rowHTML(n, p);
    if (!row) continue;
    if (!grouped && shown++ >= BASIC_PARAMS) buf = extra;
    buf.push(row);
    if (buf === extra) {
      nExtra++;
      if (changed(n, p)) nChanged++;
    }
  }
  close();
  // tek bir ayarı gizlemeye değmez
  if (nExtra < 2) return basic.join('') + extra.join('');
  const isOpen = CLOSED.get(n.type + '|' + MORE) === false;
  const label = t('panel.more', { n: nExtra }) + (nChanged ? ` · ${t('panel.more_changed', { n: nChanged })}` : '');
  return `${basic.join('')}<details class="pmore" data-g="${MORE}"${isOpen ? ' open' : ''}><summary>${esc(label)}</summary>${extra.join('')}</details>`;
}

/** Görünüm şeridi: örnek sahnelerden hazır takımlar + "Şans". */
function looksHTML(n: GraphNode): string {
  const ls = looksFor(n.type);
  const lucky = canLuck(n);
  if (!ls.length && !lucky) return '';
  const chips = ls
    .map((l, i) => {
      const img = lookImg(l);
      return `<button type="button" class="lkc" data-look="${i}"><span class="lki"${img ? ` style="background-image:url(${img})"` : ''}></span><span>${esc(lookName(l))}</span></button>`;
    })
    .join('');
  const luckBtn = lucky
    ? `<button type="button" class="lkc luck" data-look="luck" title="${esc(t('panel.luck_title'))}">${IC.dice}<span>${esc(t('panel.luck'))}</span></button>`
    : '';
  return `<h3>${esc(t('panel.looks'))}</h3><div class="lkrow">${luckBtn}${chips}</div>`;
}

/** Fareyle görünümün üstüne gelince geçici önizleme (tıklanmazsa eski hâline döner). */
let lookPrev: { id: string; p: GraphNode['p'] } | null = null;
function endLookPreview(): void {
  if (!lookPrev) return;
  const n = IDX.byId.get(lookPrev.id);
  if (n) {
    n.p = { ...lookPrev.p };
    invalidate();
  }
  lookPrev = null;
}

/** Ekran kartı durumu: harici kart yeşil tikli çerçevede; tümleşik / yazılım uyarı renginde, ne yapılacağıyla. */
function gpuCard(): string {
  const kind = caps?.gpuKind ?? 'unknown';
  const st = kind === 'discrete' ? 'ok' : kind === 'soft' ? 'bad' : kind === 'integrated' ? 'warn' : 'info';
  const badge = st === 'ok' ? IC.okc : st === 'info' ? IC.gpu : IC.warnc;
  return `<div class="gpucard ${st}" role="status"><span class="gpui">${badge}</span><div><small>${esc(
    t(`project.gpu_t_${kind}`),
  )}</small><b>${esc(caps?.gpu ?? '?')}</b><p>${esc(t(`project.gpu_${kind}`))}</p></div></div>`;
}

function projectHTML(): string {
  const nw = G.wires.length;
  const langs = Object.entries({ tr: 'Türkçe', en: 'English' });
  const maxQ = liveMaxQ();
  const curQ = Math.min(S.res.q, maxQ);
  return `<button class="grab" type="button" data-act="tall" aria-label="${esc(t('panel.grow'))}"></button>
 <div class="phd" style="--c:var(--acc)"><span class="mono">il</span><div><h2>${esc(t('project.title'))}</h2><small>${esc(t('project.stats', { nodes: G.nodes.length, wires: nw, w: S.W, h: S.H, bits: caps?.half ? '16-bit' : '8-bit' }))}</small></div><div class="pact"><button class="ib only-m" type="button" data-act="close" aria-label="${esc(t('common.close'))}">${IC.x}</button></div></div>
 <h3>${esc(t('project.quality'))}</h3><div class="seg" data-res="q">${QUALITY_NAMES.slice(0, maxQ + 1)
   .map((x, i) => `<button type="button" data-v="${i}" aria-pressed="${curQ === i}">${x}</button>`)
   .join(
     '',
   )}</div>${curQ >= 4 ? `<p class="keys">${esc(t('project.q_heavy'))}</p>` : ''}${maxQ < QUALITY_NAMES.length - 1 ? `<p class="keys">${esc(t(COARSE ? 'project.q_mobile' : 'project.q_gpu'))}</p>` : ''}
 <h3>${esc(t('project.aspect'))}</h3><div class="seg" data-res="a">${ASPECT_NAMES.map((x, i) => `<button type="button" data-v="${i}" aria-pressed="${S.res.a === i}">${x}</button>`).join('')}</div>
 <h3>${esc(t('project.gpu'))}</h3>${gpuCard()}
 <h3>${esc(t('project.language'))}</h3><div class="seg" data-lang>${langs.map(([k, v]) => `<button type="button" data-v="${k}" aria-pressed="${document.documentElement.lang === k}">${v}</button>`).join('')}</div>
 <h3>${esc(t('project.howto'))}</h3><ol class="how">${tl('project.howto_items')
   .map((x) => `<li>${x}</li>`)
   .join('')}</ol>
 <h3>${esc(t('project.keys'))}</h3><p class="keys">${t('project.keys_text')}</p>`;
}

/** Paneldeki ayar seçme listesine girebilen ayarlar (sayı, seçim, aç-kapa, renk). */
const pubbable = (p: ParamDef): boolean => p.t === 'num' || p.t === 'sel' || p.t === 'bool' || p.t === 'col';

function compHTML(c: Comp): string {
  const ib = (act: string, ic: string, label: string, extra = '') =>
    `<button class="ib" type="button" data-act="${act}" title="${esc(label)}" aria-label="${esc(label)}"${extra}>${ic}</button>`;
  let h =
    `<button class="grab" type="button" data-act="tall" aria-label="${esc(t('panel.grow'))}"></button><div class="phd" style="--c:${COMP_C}"><span class="mono">Bl</span><div><h2>${esc(compName(c))}</h2><small>${esc(t('comp.title'))} · ${esc(t('comp.count', { n: c.nodes.length }))}</small></div><div class="pact">` +
    ib('view', IC.eye, t('panel.view'), ` aria-pressed="${S.viewMode === 'sel'}"`) +
    ib('help', IC.help, t('helpui.btn')) +
    ib('dup', IC.copy, t('panel.dup')) +
    ib('del', IC.trash, t('comp.del')) +
    `<button class="ib only-m" type="button" data-act="close" aria-label="${esc(t('common.close'))}">${IC.x}</button></div></div>` +
    `<p class="pdesc">${esc(t('comp.desc'))} <button class="hlink" type="button" data-act="help">${esc(t('helpui.more'))} →</button></p>`;
  h += `<div class="row wide"><label for="cname">${esc(t('comp.name'))}</label><input id="cname" data-cname type="text" maxlength="${MAX_COMP_NAME}" value="${esc(c.name)}" autocomplete="off"></div>`;
  h += `<div class="ptools cptools"><button class="chip" type="button" data-act="copen">${c.open ? IC.fit : IC.full} ${esc(t(c.open ? 'comp.close' : 'comp.open'))}</button><button class="chip" type="button" data-act="csave">${IC.save} ${esc(t('comp.save'))}</button><button class="chip" type="button" data-act="cungroup">${IC.x} ${esc(t('comp.ungroup'))}</button></div>`;
  // yayımlanan ayarlar: üyenin satırı burada, aynı denetimlerle (kaydırıcı, bağlama, anahtar kare)
  h += `<h3>${esc(t('comp.params'))}</h3>`;
  if (!c.pub.length) h += `<p class="pdesc">${esc(t('comp.no_params'))}</p>`;
  for (const id of c.nodes) {
    const n = IDX.byId.get(id);
    if (!n) continue;
    const ps = c.pub.filter((x) => x.n === id).map((x) => pdef(n, x.k));
    if (!ps.length) continue;
    h += `<div class="cpub" data-nid="${esc(id)}"><h4>${esc(nodeName(n.type))} <small>${esc(id)}</small></h4>${ps
      .map((p) => (p ? rowHTML(n, p) : ''))
      .join('')}</div>`;
  }
  // ayar seçme listesi: her üyenin ayarları, dokununca panele eklenir / çıkar
  h += `<details class="pg cpp"${c.pub.length ? '' : ' open'}><summary>${esc(t('comp.pick_params'))}</summary>`;
  for (const id of c.nodes) {
    const n = IDX.byId.get(id);
    if (!n) continue;
    const ps = defOf(n.type).ps.filter(pubbable);
    if (!ps.length) continue;
    h += `<div class="cpl"><b>${esc(nodeName(n.type))}</b><div class="hpchips">${ps
      .map((p) => {
        const on = c.pub.some((x) => x.n === id && x.k === p.k);
        return `<button class="chip" type="button" data-act="pub" data-n="${esc(id)}" data-k="${esc(p.k)}" aria-pressed="${on}">${esc(paramName(n.type, p.k))}</button>`;
      })
      .join('')}</div></div>`;
  }
  h += `</details>`;
  h += `<h3>${esc(t('comp.members'))}</h3><div class="hpchips">${c.nodes
    .map((id) => {
      const n = IDX.byId.get(id);
      return n
        ? `<button class="chip" type="button" data-act="goto" data-id="${esc(id)}">${esc(nodeName(n.type))} <small>${esc(id)}</small></button>`
        : '';
    })
    .join('')}</div>`;
  return h;
}

export function renderPanel(): void {
  endLookPreview(); // panel yeniden çizilirken yarım kalan görünüm önizlemesi bırakılmaz
  syncCalib(); // "Kalibre et" açılıp kapanınca tutamaçlar
  const el = panel();
  const n = S.sel ? IDX.byId.get(S.sel) : undefined;
  const keepScroll = el.dataset.for === (S.sel ?? '') ? el.scrollTop : 0;
  el.dataset.for = S.sel ?? '';
  const comp = compById(S.sel);
  if (comp) {
    el.innerHTML = compHTML(comp);
    el.scrollTop = keepScroll;
    return;
  }
  if (!n) {
    el.innerHTML = projectHTML();
    el.scrollTop = keepScroll;
    return;
  }
  const d = defOf(n.type);
  const rt = RT.get(n.id);
  let h =
    `<button class="grab" type="button" data-act="tall" aria-label="${esc(t('panel.grow'))}"></button><div class="phd" style="--c:${CATS[d.cat].c}"><span class="mono">${esc(d.ab)}</span><div><h2>${esc(nodeName(n.type))}</h2><small>${esc(n.id)} · ${esc(catName(d.cat))}</small></div><div class="pact">` +
    (d.out && d.out !== 'num'
      ? `<button class="ib" type="button" data-act="view" title="${esc(t('panel.view'))}" aria-label="${esc(t('panel.view'))}" aria-pressed="${S.viewMode === 'sel'}">${IC.eye}</button>`
      : '') +
    `<button class="ib" type="button" data-act="help" title="${esc(t('helpui.btn'))}" aria-label="${esc(t('helpui.btn'))}">${IC.help}</button><button class="ib" type="button" data-act="dup" title="${esc(t('panel.dup'))}" aria-label="${esc(t('panel.dup'))}">${IC.copy}</button><button class="ib" type="button" data-act="del" title="${esc(t('panel.del'))}" aria-label="${esc(t('panel.del'))}">${IC.trash}</button><button class="ib only-m" type="button" data-act="close" aria-label="${esc(t('common.close'))}">${IC.x}</button></div></div><p class="pdesc">${esc(nodeDesc(n.type))} <button class="hlink" type="button" data-act="help">${esc(t('helpui.more'))} →</button></p>`;
  if (rt?.err) h += `<p class="pdesc" style="color:#ff8a8a">${esc(t('panel.error', { msg: rt.err }))}</p>`;
  if (d.ins.length) {
    h +=
      `<h3>${esc(t('panel.inputs'))}</h3>` +
      d.ins
        .map((p, i) => {
          const w = IDX.inWire.get(n.id + '|' + i);
          const s = w && IDX.byId.get(w.a);
          return (
            `<div class="inrow"><span class="pt t-${p.t}"></span><span class="inl">${esc(inputName(n.type, i))}</span>` +
            (s
              ? `<button class="chip" type="button" data-act="goto" data-id="${esc(s.id)}">${esc(nodeName(s.type))} <small>${esc(s.id)}</small></button><button class="ib sm" type="button" data-act="unin" data-i="${i}" title="${esc(t('panel.unlink'))}" aria-label="${esc(t('panel.unlink'))}">${IC.x}</button>`
              : `<button class="chip add" type="button" data-act="addin" data-i="${i}">${IC.plus} ${esc(t('panel.add_source'))}</button>`) +
            '</div>'
          );
        })
        .join('');
  }
  if (d.out === 'num')
    h += `<div class="bigval"><output id="nv">${(rt?.val ?? 0).toFixed(2)}</output><span>${esc(t('panel.current'))}</span></div>`;
  // anahtar kareli ayarı olan modülde zaman kaydırıcısı (telefonda ayar sayfası şeridi örter)
  if (d.ps.some((p) => p.t === 'num' && keyState(n, p.k)))
    h += `<div class="tlmini"><button class="ib sm" type="button" data-act="tlopen" title="${esc(t('tl.title'))}" aria-label="${esc(t('tl.title'))}">${IC.timeline}</button><input type="range" min="0" max="${G.anim.len}" step="0.01" value="${tlTime()}" aria-label="${esc(t('tl.title'))}"><output>${fmtT(tlTime())}</output></div>`;
  h += looksHTML(n);
  const grouped = d.ps.some((p) => p.t === 'grp');
  h += (grouped ? '' : `<h3>${esc(t('panel.settings'))}</h3>`) + paramsHTML(n);
  const inComp = compOf(n.id);
  h += `<div class="ptools"><button class="chip" type="button" data-act="defaults">${IC.reset} ${esc(t('panel.defaults'))}</button>${
    inComp
      ? `<button class="chip" type="button" data-act="gocomp" data-id="${esc(inComp.id)}"><span class="pt" style="background:${COMP_C}"></span>${esc(compName(inComp))}</button>`
      : `<button class="chip" type="button" data-act="mkcomp">${IC.plus} ${esc(t('comp.make_from'))}</button>`
  }</div>`;
  if (d.out)
    h += `<button class="wide" type="button" data-act="chain">${IC.plus} ${esc(t('panel.add_after'))}</button>`;
  el.innerHTML = h;
  el.scrollTop = keepScroll;
}

/** Kaydırıcıyla değişen değeri paneldeki satıra yansıtır. */
export function syncRow(n: GraphNode, k: string): void {
  const scope = S.sel === n.id ? panel() : panel().querySelector(`[data-nid="${n.id}"]`);
  if (!scope) return;
  const r = scope.querySelector(`.row[data-k="${k}"]`);
  if (!r) return;
  const i = r.querySelector<HTMLInputElement>('input[type=range]');
  const o = r.querySelector('output');
  const p = pdef(n, k);
  if (i) i.value = String(n.p[k]);
  if (o) o.textContent = fmt(n.p[k], p?.t === 'num' ? p.step : undefined);
}

function syncNodeSlider(n: GraphNode): void {
  const r = RT.get(n.id)?.el?.querySelector<HTMLInputElement>('.nb.sl input');
  if (r) r.value = String(n.p.deger);
}

/** Seçili modülün canlı değerleri (bağlı ayarlar, sayı çıkışı). Birkaç karede bir çağrılır. */
export function livePanel(): void {
  if (compById(S.sel)) {
    panel()
      .querySelectorAll<HTMLElement>('[data-nid]')
      .forEach((w) => {
        const m = IDX.byId.get(w.dataset.nid ?? '');
        if (m) liveRows(w, m);
      });
    return;
  }
  const n = S.sel ? IDX.byId.get(S.sel) : undefined;
  if (!n) return;
  const rt = RT.get(n.id);
  const nv = document.getElementById('nv');
  if (nv && rt) nv.textContent = rt.val.toFixed(2);
  const mini = panel().querySelector('.tlmini');
  if (mini) {
    const r = mini.querySelector<HTMLInputElement>('input');
    if (r && document.activeElement !== r) {
      r.max = String(G.anim.len);
      r.value = String(tlTime());
    }
    const o = mini.querySelector('output');
    if (o) o.textContent = fmtT(tlTime());
  }
  liveRows(panel(), n);
}

function liveRows(scope: ParentNode, n: GraphNode): void {
  // anahtar kareli ayarlar: kaydırıcı, değer ve ◆ zaman çizelgesiyle birlikte değişir
  scope.querySelectorAll<HTMLElement>('.row.an').forEach((r) => {
    const k = r.dataset.k ?? '';
    const p = pdef(n, k);
    if (p?.t !== 'num') return;
    const v = P(n, k);
    const inp = r.querySelector<HTMLInputElement>('input[type=range]');
    if (inp && document.activeElement !== inp) inp.value = String(v);
    const o = r.querySelector('output');
    if (o) o.textContent = fmt(v, p.step);
    const kb = r.querySelector('.kb');
    if (kb) kb.className = `ib sm kb k${keyState(n, k)}`;
  });
  scope.querySelectorAll<HTMLElement>('.row.lk').forEach((r) => {
    const o = r.querySelector('output');
    const k = r.dataset.k ?? '';
    const p = pdef(n, k);
    if (o) o.textContent = fmt(P(n, k), p?.t === 'num' ? p.step : undefined);
  });
}

/** Bir ayarı sayı modülüne bağlama menüsü. */
function linkMenu(n: GraphNode, k: string, x: number, y: number): void {
  const items: PopItem[] = G.nodes
    .filter((m) => defOf(m.type).out === 'num' && m.id !== n.id && !reaches(n.id, m.id))
    .map((m) => ({
      label: nodeName(m.type),
      sub: m.id,
      act: () => {
        if (connect(m.id, n.id, k)) {
          commit();
          renderPanel();
        }
      },
    }));
  items.push({ sep: t('link.new') });
  const quick: [string, string, string, Record<string, number>][] = [
    ['lfo', t('nodes.lfo.name'), t('link.lfo'), {}],
    ['zaman', t('nodes.zaman.name'), t('link.ramp'), {}],
    ['kaydirici', t('nodes.kaydirici.name'), t('link.slider'), {}],
    ['dokunma', t('link.touch_x'), t('link.touch'), { eksen: 0 }],
    ['dokunma', t('link.touch_y'), '', { eksen: 1 }],
    ['ses', t('nodes.ses.name'), t('link.audio'), {}],
    ['frekans', t('nodes.frekans.name'), t('link.band'), {}],
  ];
  for (const [type, label, sub, ps] of quick)
    items.push({
      label,
      sub,
      act: () => {
        const L = lay(n.type);
        const [x2, y2] = freeSpot(n.x - NODE_W - 30, n.y + L.h + 40, type);
        const m = addNode(type, x2, y2, ps);
        const snd = type === 'frekans' ? G.nodes.find((o) => o.type === 'ses') : undefined;
        if (snd) connect(snd.id, m.id, 0); // varsa projedeki Ses modülünü dinlesin
        if (connect(m.id, n.id, k)) {
          commit();
          renderPanel();
        }
        const hint = defOf(type).hint;
        if (hint) toast(t(hint), null, null, 4000);
      },
    });
  openPop(x, y, t('link.title', { name: paramName(n.type, k) }), items);
}

function typeValue(out: HTMLElement, n: GraphNode, p: NumParam): void {
  const inp = document.createElement('input');
  inp.type = 'number';
  inp.step = 'any';
  inp.value = String(+P(n, p.k).toFixed(4));
  inp.style.width = '100%';
  out.replaceWith(inp);
  inp.focus();
  inp.select();
  let done = false;
  const finish = (ok: boolean) => {
    if (done) return;
    done = true;
    const v = parseFloat(inp.value);
    if (ok && isFinite(v)) {
      n.p[p.k] = clamp(v, p.min, p.max);
      keyFromSlider(n, p.k, n.p[p.k] as number);
      commit();
      if (n.type === 'kaydirici') syncNodeSlider(n);
    }
    renderPanel();
    invalidate();
  };
  inp.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') finish(true);
    else if (e.key === 'Escape') finish(false);
  });
  inp.addEventListener('blur', () => finish(true));
}

/** Seçim/aç-kapa değişince koşullu ayarlar görünür/gizlenir. */
function maybeRerender(n: GraphNode): void {
  if (defOf(n.type).ps.some((p) => p.t !== 'grp' && p.when)) renderPanel();
}

export function initPanel(): void {
  const el = panel();
  el.addEventListener('input', (e) => {
    const tg = e.target as HTMLInputElement;
    if (tg.closest('.tlmini')) return seekTo(+tg.value);
    if (tg.dataset.cname !== undefined) {
      const c = compById(S.sel);
      if (c) {
        c.name = tg.value.slice(0, MAX_COMP_NAME);
        drawWires();
        const h2 = panel().querySelector('.phd h2');
        if (h2) h2.textContent = compName(c);
      }
      return;
    }
    const n = nodeFor(tg);
    const row = tg.closest<HTMLElement>('.row');
    if (!n || !row) return;
    const k = row.dataset.k ?? '';
    const p = pdef(n, k);
    if (tg.classList.contains('lo') || tg.classList.contains('hi')) {
      const w = IDX.paramWire.get(n.id + '|' + k);
      const v = parseFloat(tg.value);
      if (w && isFinite(v)) w[tg.classList.contains('lo') ? 'lo' : 'hi'] = v;
      invalidate();
      return;
    }
    if (tg.type === 'range') {
      n.p[k] = +tg.value;
      keyFromSlider(n, k, +tg.value); // anahtar kareli ayar: o anki zamana yazılır
      const o = row.querySelector('output');
      if (o) o.textContent = fmt(n.p[k], p?.t === 'num' ? p.step : undefined);
      if (n.type === 'kaydirici') syncNodeSlider(n);
    } else if (tg.type === 'color' || tg.tagName === 'TEXTAREA') n.p[k] = tg.value;
    invalidate();
  });
  el.addEventListener('change', (e) => {
    const tg = e.target as HTMLInputElement;
    if (tg.closest('[data-res]')) return;
    if (tg.dataset.cname !== undefined) return void commit();
    const n = nodeFor(tg);
    const row = tg.closest<HTMLElement>('.row');
    if (!n || !row) return;
    const k = row.dataset.k ?? '';
    const rt = RT.get(n.id);
    if (tg.tagName === 'SELECT') n.p[k] = +(tg as unknown as HTMLSelectElement).value;
    else if (tg.type === 'checkbox') n.p[k] = tg.checked ? 1 : 0;
    else if (tg.type === 'file') {
      const f = tg.files?.[0];
      tg.value = '';
      if (f && rt) {
        defOf(n.type).onFile?.(n, rt, f);
        renderPanel();
        // dosya cihazda saklanır; proje yeniden açılınca geri yüklenir
        keepFile(n.id, k, f, commit);
      }
      return;
    }
    commit();
    invalidate();
    if (tg.tagName === 'SELECT' || tg.type === 'checkbox') {
      if (rt) defOf(n.type).onParam?.(n, rt, k);
      commit();
      maybeRerender(n);
    }
  });
  // kod alanında Tab girinti ekler (odak dışarı kaçmaz)
  el.addEventListener('keydown', (e) => {
    const ta = e.target as HTMLTextAreaElement;
    if (e.key === 'Enter' && ta.classList.contains('line')) {
      e.preventDefault();
      ta.blur();
      return;
    }
    if (e.key !== 'Tab' || e.shiftKey || ta.tagName !== 'TEXTAREA' || !ta.closest('.row.code')) return;
    e.preventDefault();
    const a = ta.selectionStart;
    ta.setRangeText('  ', a, ta.selectionEnd, 'end');
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  });
  el.addEventListener('pointerdown', (e) => {
    const svg = (e.target as Element).closest<SVGSVGElement>('svg.crvs');
    const n = nodeFor(svg);
    const k = svg?.closest<HTMLElement>('.row')?.dataset.k ?? '';
    const p = n && pdef(n, k);
    if (svg && n && p?.t === 'curve') curveDrag(e, svg, n, k, p.v);
  });
  el.addEventListener(
    'toggle',
    (e) => {
      const d = e.target as HTMLDetailsElement;
      const n = nodeFor(d);
      if (n && d.dataset.g) CLOSED.set(n.type + '|' + d.dataset.g, !d.open);
    },
    true,
  );
  el.addEventListener('pointerover', (e) => {
    if (COARSE || (e as PointerEvent).pointerType !== 'mouse') return;
    const b = (e.target as HTMLElement).closest<HTMLElement>('.lkc[data-look]');
    const n = b && nodeFor(b);
    if (!b || !n || b.dataset.look === 'luck') return;
    const l = looksFor(n.type)[Number(b.dataset.look)];
    if (!l) return;
    if (!lookPrev) lookPrev = { id: n.id, p: { ...n.p } };
    else n.p = { ...lookPrev.p };
    applyLook(n, l);
    invalidate();
  });
  el.addEventListener('pointerout', (e) => {
    const from = (e.target as HTMLElement).closest('.lkrow');
    const to = (e.relatedTarget as HTMLElement | null)?.closest('.lkc[data-look]');
    if (from && !to) endLookPreview();
  });
  el.addEventListener('click', (e) => {
    const lkb = (e.target as HTMLElement).closest<HTMLElement>('.lkc[data-look]');
    const ln = lkb && nodeFor(lkb);
    if (lkb && ln) {
      // önizleme değil, kalıcı: önceki değerler geri alma geçmişinde kalır
      if (lookPrev) {
        ln.p = { ...lookPrev.p };
        lookPrev = null;
      }
      let name = t('panel.luck');
      if (lkb.dataset.look === 'luck') luck(ln);
      else {
        const l = looksFor(ln.type)[Number(lkb.dataset.look)];
        if (!l) return;
        applyLook(ln, l);
        name = lookName(l);
      }
      invalidate();
      commit();
      renderPanel();
      toast(t('panel.look_applied', { name }), t('common.undo'), undo);
      return;
    }
    const target = e.target as HTMLElement;
    const sv = target.closest<HTMLElement>('[data-res] button');
    if (sv) {
      const key = sv.parentElement?.dataset.res as 'q' | 'a';
      S.res[key] = Number(sv.dataset.v);
      applyRes();
      commit();
      renderPanel();
      setTimeout(fit, 30);
      return;
    }
    const lb = target.closest<HTMLElement>('[data-lang] button');
    if (lb) {
      setLanguage(lb.dataset.v ?? 'en');
      return;
    }
    const n = nodeFor(target);
    const sb = target.closest<HTMLElement>('.seg button[data-v]');
    if (sb && n) {
      const row = sb.closest<HTMLElement>('.row');
      const k = row?.dataset.k ?? '';
      n.p[k] = Number(sb.dataset.v);
      row?.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === sb)));
      commit();
      invalidate();
      const rt = RT.get(n.id);
      if (rt) defOf(n.type).onParam?.(n, rt, k);
      commit();
      maybeRerender(n);
      return;
    }
    const b = target.closest<HTMLElement>('[data-act]');
    if (!b) return;
    const act = b.dataset.act;
    if (act === 'tall') return void document.body.classList.toggle('tall');
    if (act === 'close') return void document.body.classList.remove('sheet', 'tall');
    if (act === 'goto' && b.dataset.id) return gotoNode(b.dataset.id);
    const comp = compById(S.sel);
    if (comp && !b.closest('[data-nid]')) return compAct(comp, b, act ?? '');
    if (!n) return;
    const rt = RT.get(n.id);
    const k = b.closest<HTMLElement>('.row')?.dataset.k ?? '';
    if (act === 'view') {
      S.viewMode = S.viewMode === 'sel' ? 'out' : 'sel';
      updViewChip();
      renderPanel();
    } else if (act === 'help') openHelp(n.type);
    else if (act === 'dup') duplicate(n.id);
    else if (act === 'del') deleteSelected(n.id);
    else if (act === 'mkcomp') startPick(upstream(n.id));
    else if (act === 'gocomp') select(b.dataset.id ?? null);
    else if (act === 'unin') {
      const w = IDX.inWire.get(n.id + '|' + b.dataset.i);
      if (w) {
        removeWire(w);
        commit();
        renderPanel();
      }
    } else if (act === 'addin') openPicker({ mode: 'to', dst: n.id, i: Number(b.dataset.i) });
    else if (act === 'chain') openPicker({ mode: 'chain', src: n.id });
    else if (act === 'unlink') {
      const w = IDX.paramWire.get(n.id + '|' + k);
      if (w) {
        removeWire(w);
        commit();
        renderPanel();
      }
    } else if (act === 'tlopen') {
      toggleTimeline(true);
      document.body.classList.remove('sheet', 'tall');
    } else if (act === 'key') {
      toggleKey(n, k);
      renderPanel();
    } else if (act === 'link') {
      const r = b.getBoundingClientRect();
      linkMenu(n, k, r.left - 200, r.bottom + 4);
    } else if (act === 'type') {
      const p = pdef(n, k);
      if (p?.t === 'num') typeValue(b, n, p);
    } else if (act === 'act' && rt) {
      defOf(n.type).act?.(n, rt, k);
      commit(); // ayar değiştiren eylemler (ör. sıfırla) geri alınabilsin; değişiklik yoksa kayıt eklenmez
      renderPanel();
      invalidate();
    } else if (act === 'defaults') {
      for (const p of defOf(n.type).ps) if ('v' in p) n.p[p.k] = p.v;
      commit();
      renderPanel();
      invalidate();
      toast(t('toast.defaults'));
    }
  });
}

function compAct(c: Comp, b: HTMLElement, act: string): void {
  if (act === 'view') {
    S.viewMode = S.viewMode === 'sel' ? 'out' : 'sel';
    updViewChip();
    renderPanel();
  } else if (act === 'help') openCompHelp();
  else if (act === 'dup') duplicate(c.id);
  else if (act === 'del') deleteSelected(c.id);
  else if (act === 'copen') {
    setOpen(c, !c.open);
    commit();
    drawWires();
    renderPanel();
  } else if (act === 'csave') {
    if (saveCompToLib(c)) toast(t('comp.saved', { name: compName(c) }));
  } else if (act === 'cungroup') {
    ungroup(c.id);
    select(null);
    commit();
    toast(t('comp.ungrouped'), t('common.undo'), undo);
  } else if (act === 'pub') {
    const nk = b.dataset.n ?? '';
    const kk = b.dataset.k ?? '';
    const had = c.pub.some((x) => x.n === nk && x.k === kk);
    if (!togglePub(c, nk, kk) && !had) return toast(t('comp.pub_full'));
    commit();
    renderPanel();
    drawWires();
  }
}

let langHook: (code: string) => void = () => {};
export function onLanguage(fn: (code: string) => void): void {
  langHook = fn;
}
function setLanguage(code: string): void {
  langHook(code);
}
