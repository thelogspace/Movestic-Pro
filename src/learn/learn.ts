import { $, esc } from '../core/dom';
import { t } from '../core/i18n';
import { IC } from '../editor/icons';
import { THUMBS } from '../templates/thumbs';
import { TEMPLATES, loadTemplate } from '../templates/templates';
import { openGallery } from '../templates/gallery';
import { TPL_CATS, type TplCat } from '../templates/build';
import { FEATURED, TUTORIALS, type TutApi, type Tutorial } from './tutorials';

/** Adım sayısını saymak için uygulamaya dokunmayan API (adımlar yalnızca kurulur, çalıştırılmaz). */
const NOOP = new Proxy({} as TutApi, { get: () => () => null });
import { finishedSet, initTutor, setLearnReturn, startTutorial } from './tutor';

/**
 * Öğren: iki büyük kart. Solda hazır sahneler (öne çıkan 4 sahne + bütün galeri),
 * sağda eğitimler (uygulamanın içinde, adım adım; ilerleme kaydedilir).
 */
const box = () => $('#learn');
export const learnOpen = (): boolean => !box().hidden;

/** Eğitim kartının görseli: üç modül, üç bağlantı türü (● görüntü, ■ 3B, ▶ sayı), parlayan çerçeve. */
const TUT_ART = `<svg class="lrnsvg" viewBox="0 0 320 180" aria-hidden="true">
<defs><radialGradient id="lg" cx=".7" cy=".3" r=".9"><stop offset="0" stop-color="#ff7a59" stop-opacity=".35"/><stop offset="1" stop-color="#0d0b11" stop-opacity="0"/></radialGradient></defs>
<rect width="320" height="180" fill="#0d0b11"/><rect width="320" height="180" fill="url(#lg)"/>
<path d="M104 52C140 52 140 92 176 92" stroke="#ece2cf" stroke-width="3" fill="none"/>
<path d="M104 132C150 132 200 140 214 112" stroke="#e58fd0" stroke-width="4" stroke-dasharray="1 8" stroke-linecap="round" fill="none"/>
<rect x="28" y="34" width="76" height="36" rx="9" fill="#2a2533" stroke="#3a3345"/><rect x="28" y="114" width="76" height="36" rx="9" fill="#2a2533" stroke="#3a3345"/>
<rect x="176" y="74" width="92" height="38" rx="9" fill="#2a2533" stroke="#3a3345"/>
<circle cx="104" cy="52" r="7" fill="#ece2cf"/><circle cx="176" cy="92" r="7" fill="#16131b" stroke="#ece2cf" stroke-width="3"/>
<path d="M99 125l13 7-13 7z" fill="#e58fd0"/><path d="M214 106l7 12h-14z" fill="#e58fd0"/>
<rect x="262" y="86" width="13" height="13" rx="2" fill="#16131b" stroke="#4fc1c9" stroke-width="3"/>
<rect x="166" y="64" width="112" height="58" rx="14" fill="none" stroke="#ff7a59" stroke-width="2.5"><animate attributeName="opacity" values="1;.35;1" dur="1.6s" repeatCount="indefinite"/></rect>
<circle cx="236" cy="150" r="9" fill="#ff7a59" opacity=".9"><animate attributeName="r" values="7;10;7" dur="1.6s" repeatCount="indefinite"/></circle>
</svg>`;

function render(): void {
  const done = finishedSet();
  const feat = FEATURED.map((k) => {
    const i = TEMPLATES.findIndex((tp) => tp.key === k);
    const img = THUMBS[k];
    if (i < 0) return '';
    return `<button type="button" class="lrnscene" data-tpl="${i}"><span class="gimg" style="${img ? `background-image:url(${img})` : ''}"></span><b>${esc(t(`tpl.${k}.name`))}</b></button>`;
  }).join('');
  const count = TEMPLATES.length - 1;
  const nDone = TUTORIALS.filter((x) => done.has(x.key)).length;
  const nextTut = TUTORIALS.find((x) => !done.has(x.key)) ?? TUTORIALS[0];
  const item = (x: Tutorial, i: number) => {
    const ok = done.has(x.key);
    const n = x.steps(NOOP).length;
    return `<li><button type="button" data-tut="${x.key}" class="${ok ? 'ok' : ''}"><span class="n">${ok ? IC.check : i + 1}</span><span class="tx"><b>${esc(t(`learn.tut.${x.key}.title`))}</b><small>${esc(t(`learn.tut.${x.key}.desc`))} · ${esc(t('learn.steps_n', { n }))}</small></span></button></li>`;
  };
  const list = (['temel', 'proje'] as const)
    .map((lv) => {
      const xs = TUTORIALS.map((x, i) => [x, i] as const).filter(([x]) => x.level === lv);
      const d = xs.filter(([x]) => done.has(x.key)).length;
      return `<li class="lrnsec"><b>${esc(t(`learn.level_${lv}`))}</b><small>${d}/${xs.length}</small></li>${xs.map(([x, i]) => item(x, i)).join('')}`;
    })
    .join('');
  $('#learn .lrncols').innerHTML =
    `<section class="lrncard"><div class="lrnhero lrngrid">${feat}</div><div class="lrnbody"><h3>${esc(t('learn.scenes'))}</h3><p>${esc(
      t('learn.scenes_desc'),
    )}</p><div class="lrncats">${TPL_CATS.map(
      (c) =>
        `<button type="button" class="chip" data-cat="${c}">${esc(t(`gallery.cats.${c}`))}<small>${TEMPLATES.filter((tp) => tp.cat === c).length}</small></button>`,
    ).join(
      '',
    )}</div><button type="button" class="pri wide" data-act="gallery">${esc(t('learn.all_scenes', { n: count }))} →</button></div></section>` +
    `<section class="lrncard"><div class="lrnhero">${TUT_ART}</div><div class="lrnbody"><h3>${esc(t('learn.tuts'))}</h3><p>${esc(
      t('learn.tuts_desc'),
    )}</p><div class="lrnprog"><span style="width:${(nDone / TUTORIALS.length) * 100}%"></span></div><small class="lrnpt">${esc(
      t('learn.progress', { n: nDone, total: TUTORIALS.length }),
    )}</small>` +
    (nextTut
      ? `<button type="button" class="pri wide" data-tut="${nextTut.key}">${IC.play} ${esc(
          nDone ? t('learn.continue', { name: t(`learn.tut.${nextTut.key}.title`) }) : t('learn.start'),
        )}</button>`
      : '') +
    `<ol class="lrnlist">${list}</ol></div></section>`;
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
  el.innerHTML = `<div class="galbox lrnbox"><div class="galh"><b></b><button class="ib" type="button" data-act="close"></button></div><div class="lrncols"></div></div>`;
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
