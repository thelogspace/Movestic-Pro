import { $, esc } from '../core/dom';
import { has, t, tl } from '../core/i18n';
import { CATS, defOf } from '../graph/defs';
import type { ParamDef } from '../core/types';
import { IC } from './icons';
import { catName, groupName, inputName, nodeName, options, paramHelp, paramName, portName } from './labels';
import { TEMPLATES, loadTemplate } from '../templates/templates';
import { TUTORIALS } from '../learn/tutorials';
import { startTutorial } from '../learn/tutor';
import { closePicker, pickerOpen } from './picker';

/**
 * Modül yardımı ("?" düğmesi). Elle yazılan kısım i18n'de: help.<modül>.what (ne yapar), .how (adımlar) ve
 * .tips (ipuçları). Gerisi tanımdan kendiliğinden üretilir: girişler ve çıkış, bütün ayarlar (aralık, seçenekler,
 * açıklama), bu modülü kullanan örnek sahneler ve onu öğreten eğitimler. Yeni modül eklenince yalnız help.<modül>
 * metni yazılır; test eksik yardımı yakalar.
 */
let el: HTMLElement | null = null;
let usedBy: Map<string, number[]> | null = null;

export const helpOpen = (): boolean => !!el && !el.hidden;

/** Örnek sahnelerde hangi modülün kullanıldığı (ilk açılışta bir kez çıkarılır). */
function scenesFor(type: string): number[] {
  if (!usedBy) {
    usedBy = new Map();
    TEMPLATES.forEach((tp, i) => {
      if (tp.key === 'empty') return;
      for (const ty of new Set(tp.g().nodes.map((n) => n.type))) {
        const xs = usedBy?.get(ty) ?? [];
        xs.push(i);
        usedBy?.set(ty, xs);
      }
    });
  }
  return usedBy.get(type) ?? [];
}

const fmt = (v: number) => String(Math.round(v * 1000) / 1000);

function paramRow(type: string, p: ParamDef): string {
  if (p.t === 'grp') return `<h5 class="hpgrp">${esc(groupName(p.k))}</h5>`;
  let meta = '';
  if (p.t === 'num') meta = `${fmt(p.min)} – ${fmt(p.max)}`;
  const opts = p.t === 'sel' ? options(type, p.k).slice(0, p.count) : [];
  const hint = paramHelp(type, p.k);
  const cond = p.when ? `<em>${esc(t('helpui.cond'))}</em>` : '';
  return `<li><div class="hprow"><b>${esc(paramName(type, p.k))}${cond}</b>${meta ? `<small>${esc(meta)}</small>` : ''}</div>${
    opts.length ? `<p class="hpopts">${opts.map((o) => `<span>${esc(o)}</span>`).join('')}</p>` : ''
  }${hint ? `<p>${esc(hint)}</p>` : ''}</li>`;
}

function settingsHTML(type: string): string {
  const ps = defOf(type).ps;
  if (!ps.length) return '';
  let h = '';
  let list: string[] = [];
  const flush = () => {
    if (list.length) h += `<ul class="hplist">${list.join('')}</ul>`;
    list = [];
  };
  for (const p of ps) {
    if (p.t === 'grp') {
      flush();
      h += paramRow(type, p);
    } else list.push(paramRow(type, p));
  }
  flush();
  const linkable = ps.some((p) => p.t === 'num');
  return `<section><h4>${esc(t('helpui.settings'))}</h4>${h}${
    linkable ? `<p class="hpnote">${esc(t('helpui.param_link'))}</p>` : ''
  }</section>`;
}

function portsHTML(type: string): string {
  const d = defOf(type);
  const rows = d.ins.map(
    (p, i) =>
      `<li><span class="pt t-${p.t}"></span><b>${esc(inputName(type, i) || t('helpui.in'))}</b><small>${esc(portName(p.t))}</small></li>`,
  );
  if (d.out)
    rows.push(
      `<li><span class="pt t-${d.out}"></span><b>${esc(t('helpui.out'))}</b><small>${esc(portName(d.out))}</small></li>`,
    );
  return `<section><h4>${esc(t('helpui.ports'))}</h4>${d.ins.length ? '' : `<p>${esc(t('helpui.none'))}</p>`}${
    rows.length ? `<ul class="hpports">${rows.join('')}</ul>` : ''
  }</section>`;
}

function render(type: string): string {
  const d = defOf(type);
  const how = tl(`help.${type}.how`);
  const tips = tl(`help.${type}.tips`);
  const scenes = scenesFor(type);
  const tuts = TUTORIALS.filter((x) => x.uses.includes(type));
  const what = has(`help.${type}.what`) ? t(`help.${type}.what`) : t(`nodes.${type}.desc`);
  return (
    `<header class="hphead" style="--c:${CATS[d.cat].c}"><span class="mono">${esc(d.ab)}</span><div><h3>${esc(
      nodeName(type),
    )}</h3><small>${esc(catName(d.cat))}</small></div></header>` +
    `<section><h4>${esc(t('helpui.what'))}</h4><p>${esc(what)}</p></section>` +
    (how.length
      ? `<section><h4>${esc(t('helpui.how'))}</h4><ol class="hphow">${how.map((x) => `<li>${esc(x)}</li>`).join('')}</ol></section>`
      : '') +
    (tips.length
      ? `<section class="hptips"><h4>${esc(t('helpui.tips'))}</h4><ul>${tips.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></section>`
      : '') +
    portsHTML(type) +
    settingsHTML(type) +
    (scenes.length
      ? `<section><h4>${esc(t('helpui.scenes'))}</h4><p class="hpnote">${esc(t('helpui.scene_hint'))}</p><div class="hpchips">${scenes
          .map(
            (i) =>
              `<button type="button" class="chip" data-tpl="${i}">${esc(t(`tpl.${TEMPLATES[i]?.key ?? ''}.name`))}</button>`,
          )
          .join('')}</div></section>`
      : '') +
    (tuts.length
      ? `<section><h4>${esc(t('helpui.tuts'))}</h4><div class="hpchips">${tuts
          .map(
            (x) =>
              `<button type="button" class="chip" data-tut="${esc(x.key)}">${IC.play}${esc(t(`learn.tut.${x.key}.title`))}</button>`,
          )
          .join('')}</div></section>`
      : '')
  );
}

/** Bileşen yardımı: bileşen bir modül türü olmadığından metni helpcomp.* altında durur. */
function renderComp(): string {
  const tuts = TUTORIALS.filter((x) => x.comp);
  const how = tl('helpcomp.how');
  const tips = tl('helpcomp.tips');
  return (
    `<header class="hphead" style="--c:#b48cff"><span class="mono">Bl</span><div><h3>${esc(t('comp.title'))}</h3><small>${esc(
      t('helpcomp.sub'),
    )}</small></div></header>` +
    `<section><h4>${esc(t('helpui.what'))}</h4><p>${esc(t('helpcomp.what'))}</p></section>` +
    `<section><h4>${esc(t('helpui.how'))}</h4><ol class="hphow">${how.map((x) => `<li>${esc(x)}</li>`).join('')}</ol></section>` +
    `<section class="hptips"><h4>${esc(t('helpui.tips'))}</h4><ul>${tips.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></section>` +
    (tuts.length
      ? `<section><h4>${esc(t('helpui.tuts'))}</h4><div class="hpchips">${tuts
          .map(
            (x) =>
              `<button type="button" class="chip" data-tut="${esc(x.key)}">${IC.play}${esc(t(`learn.tut.${x.key}.title`))}</button>`,
          )
          .join('')}</div></section>`
      : '')
  );
}

export function openCompHelp(): void {
  const box = ensure();
  const head = box.querySelector('.galh b');
  if (head) head.textContent = `${t('helpui.btn')} · ${t('comp.title')}`;
  const body = $('#help .hpbody');
  body.innerHTML = renderComp();
  body.scrollTop = 0;
  box.hidden = false;
  box.querySelector<HTMLElement>('[data-act="close"]')?.focus({ preventScroll: true });
}

function ensure(): HTMLElement {
  if (el) return el;
  const box = document.createElement('div');
  box.id = 'help';
  box.hidden = true;
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.innerHTML = `<div class="galbox lrnbox hpbox"><div class="galh"><b></b><button class="ib" type="button" data-act="close" aria-label="${esc(
    t('common.close'),
  )}">${IC.x}</button></div><div class="lrncols hpbody"></div></div>`;
  document.body.appendChild(box);
  box.addEventListener('click', (e) => {
    const tg = e.target as HTMLElement;
    if (tg === box || tg.closest('[data-act="close"]')) return closeHelp();
    const tp = tg.closest<HTMLElement>('[data-tpl]');
    if (tp) {
      closeHelp();
      if (pickerOpen()) closePicker();
      return loadTemplate(Number(tp.dataset.tpl));
    }
    const tu = tg.closest<HTMLElement>('[data-tut]');
    if (tu) {
      closeHelp();
      if (pickerOpen()) closePicker();
      startTutorial(tu.dataset.tut ?? '');
    }
  });
  // yakalama evresinde: Esc başka bir şeyi (seçimi, paneli) kapatmadan önce yalnız yardımı kapatır
  addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape' && helpOpen()) {
        e.stopPropagation();
        closeHelp();
      }
    },
    true,
  );
  el = box;
  return box;
}

export function openHelp(type: string): void {
  const box = ensure();
  const head = box.querySelector('.galh b');
  if (head) head.textContent = `${t('helpui.btn')} · ${nodeName(type)}`;
  const body = $('#help .hpbody');
  body.innerHTML = render(type);
  body.scrollTop = 0;
  box.hidden = false;
  box.querySelector<HTMLElement>('[data-act="close"]')?.focus({ preventScroll: true });
}

export function closeHelp(): void {
  if (el) el.hidden = true;
}
