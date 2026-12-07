import { $, esc } from '../core/dom';
import { t } from '../core/i18n';
import { IC } from '../editor/icons';
import { THUMBS } from '../templates/thumbs';
import { TEMPLATES, loadTemplate } from '../templates/templates';
import { openGallery } from '../templates/gallery';
import { TPL_CATS, type TplCat } from '../templates/build';
import { FEATURED, TUTORIALS, type TutApi, type Tutorial } from './tutorials';
import { finishedSet, initTutor, setLearnReturn, startTutorial } from './tutor';

/** Adım sayısını saymak için uygulamaya dokunmayan API (adımlar yalnızca kurulur, çalıştırılmaz). */
const NOOP = new Proxy({} as TutApi, { get: () => () => null });

/**
 * Öğren: iki sekme. Eğitimler (adım adım, ilerleme kaydedilir) ve Hazır sahneler (öne çıkan 4 sahne,
 * kategoriler, bütün galeri). İçerik tek bir kaydırılabilir alanda akar; mobilde her öğeye erişilir.
 */
const box = () => $('#learn');
export const learnOpen = (): boolean => !box().hidden;
type Tab = 'tut' | 'scn';
let tab: Tab = 'tut';

function tutsPane(): string {
  const done = finishedSet();
  const nDone = TUTORIALS.filter((x) => done.has(x.key)).length;
  const nextTut = TUTORIALS.find((x) => !done.has(x.key)) ?? TUTORIALS[0];
  const item = (x: Tutorial, i: number) => {
    const ok = done.has(x.key);
    const n = x.steps(NOOP).length;
    return `<li><button type="button" data-tut="${x.key}" class="${ok ? 'ok' : ''}"><span class="n">${ok ? IC.check : i + 1}</span><span class="tx"><b>${esc(t(`learn.tut.${x.key}.title`))}</b><small>${esc(t(`learn.tut.${x.key}.desc`))} · ${esc(t('learn.steps_n', { n }))}</small></span></button></li>`;
  };
  const sec = (lv: 'temel' | 'proje') => {
    const xs = TUTORIALS.map((x, i) => [x, i] as const).filter(([x]) => x.level === lv);
    const d = xs.filter(([x]) => done.has(x.key)).length;
    return `<section class="lrnsec"><h4>${esc(t(`learn.level_${lv}`))}<small>${d}/${xs.length}</small></h4><ol class="lrnlist">${xs
      .map(([x, i]) => item(x, i))
      .join('')}</ol></section>`;
  };
  const go = nextTut
    ? `<button type="button" class="pri" data-tut="${nextTut.key}">${IC.play} <span>${esc(
        nDone ? t('learn.continue', { name: t(`learn.tut.${nextTut.key}.title`) }) : t('learn.start'),
      )}</span></button>`
    : '';
  return (
    `<div class="lrnhead"><p>${esc(t('learn.tuts_desc'))}</p><div class="lrnrow"><div class="lrnprog"><span style="width:${(nDone / TUTORIALS.length) * 100}%"></span></div><small class="lrnpt">${esc(
      t('learn.progress', { n: nDone, total: TUTORIALS.length }),
    )}</small></div>${go}</div>` + `<div class="lrnsecs">${sec('temel')}${sec('proje')}</div>`
  );
}

function scenesPane(): string {
  const feat = FEATURED.map((k) => {
    const i = TEMPLATES.findIndex((tp) => tp.key === k);
    const img = THUMBS[k];
    if (i < 0) return '';
    return `<button type="button" class="lrnscene" data-tpl="${i}"><span class="gimg" style="${img ? `background-image:url(${img})` : ''}"></span><b>${esc(t(`tpl.${k}.name`))}</b></button>`;
  }).join('');
  const cats = TPL_CATS.map(
    (c) =>
      `<button type="button" class="chip" data-cat="${c}">${esc(t(`gallery.cats.${c}`))}<small>${TEMPLATES.filter((tp) => tp.cat === c).length}</small></button>`,
  ).join('');
  return `<div class="lrnhead"><p>${esc(t('learn.scenes_desc'))}</p></div><div class="lrngrid">${feat}</div><div class="lrncats">${cats}</div><button type="button" class="pri" data-act="gallery">${esc(
    t('learn.all_scenes', { n: TEMPLATES.length - 1 }),
  )} →</button>`;
}

function render(): void {
  const done = finishedSet();
  const nDone = TUTORIALS.filter((x) => done.has(x.key)).length;
  const tabBtn = (k: Tab, label: string, badge: string) =>
    `<button type="button" role="tab" data-tab="${k}" aria-selected="${tab === k}">${esc(label)}<small>${esc(badge)}</small></button>`;
  $('#learn .lrntabs').innerHTML =
    tabBtn('tut', t('learn.tuts'), `${nDone}/${TUTORIALS.length}`) +
    tabBtn('scn', t('learn.scenes'), String(TEMPLATES.length - 1));
  const pane = $('#learn .lrncols');
  pane.innerHTML = tab === 'tut' ? tutsPane() : scenesPane();
  pane.scrollTop = 0;
}

export function openLearn(): void {
  box().hidden = false;
  render();
}
export function closeLearn(): void {
  box().hidden = true;
}

export function initLearn(): void {
  const el = document.createElement('div');
  el.id = 'learn';
  el.hidden = true;
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.innerHTML = `<div class="galbox lrnbox"><div class="galh"><b></b><button class="ib" type="button" data-act="close"></button></div><div class="lrntabs" role="tablist"></div><div class="lrncols"></div></div>`;
  document.body.appendChild(el);
  const head = el.querySelector('.galh b');
  if (head) head.textContent = t('learn.title');
  const x = el.querySelector<HTMLElement>('[data-act="close"]');
  if (x) {
    x.innerHTML = IC.x;
    x.setAttribute('aria-label', t('common.close'));
  }
  el.addEventListener('click', (e) => {
    const tg = e.target as HTMLElement;
    if (tg === el || tg.closest('[data-act="close"]')) return closeLearn();
    const tb = tg.closest<HTMLElement>('[data-tab]');
    if (tb) {
      tab = tb.dataset.tab === 'scn' ? 'scn' : 'tut';
      return render();
    }
    const g = tg.closest<HTMLElement>('[data-act="gallery"],[data-cat]');
    if (g) {
      closeLearn();
      return openGallery(openLearn, (g.dataset.cat as TplCat | undefined) ?? 'all');
    }
    const s = tg.closest<HTMLElement>('[data-tpl]');
    if (s) {
      closeLearn();
      return loadTemplate(Number(s.dataset.tpl));
    }
    const tu = tg.closest<HTMLElement>('[data-tut]');
    if (tu) {
      closeLearn();
      startTutorial(tu.dataset.tut ?? '');
    }
  });
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && learnOpen()) closeLearn();
  });
  initTutor();
  setLearnReturn(openLearn);
}
