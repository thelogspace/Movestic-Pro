import { $, esc } from '../core/dom';
import { t } from '../core/i18n';
import { G } from '../core/state';
import { TEMPLATES, loadTemplate } from '../templates/templates';
import { THUMBS } from '../templates/thumbs';
import { openGallery } from '../templates/gallery';
import { tutorialOn } from './tutor';
import { IC } from '../editor/icons';

/**
 * Boş proje kartı: "Yeni boş proje"den sonra düğüm alanında "Ne yapmak istiyorsun?" sorusu ve altı başlangıç.
 * Biri seçilince o hazır sahne açılır; "Boş başla" kartı kapatır. Projeye modül eklenince, başka bir sahne ya
 * da eğitim açılınca kart kendiliğinden kalkar.
 */
const CHOICES: [key: string, label: string][] = [
  ['kinetic', 'text'],
  ['fireworks', 'particles'],
  ['photo', 'effect'],
  ['bpm_pulse', 'beat'],
  ['map_cube_edges', 'mapping'],
  ['tunnel', 'abstract'],
];

const box = () => $('#starter');

/** Projede çıkıştan başka modül yok. */
const blank = (): boolean => G.nodes.every((n) => n.type === 'cikis');

export const starterOpen = (): boolean => !box().hidden;

export function hideStarter(): void {
  box().hidden = true;
}

export function showStarter(): void {
  if (tutorialOn() || !blank()) return;
  const el = box();
  const tiles = CHOICES.map(([k, l]) => {
    const i = TEMPLATES.findIndex((tp) => tp.key === k);
    if (i < 0) return '';
    const img = THUMBS[k];
    return `<button type="button" data-tpl="${i}"><span class="gimg" style="${img ? `background-image:url(${img})` : ''}"></span><b>${esc(t(`starter.c_${l}`))}</b></button>`;
  }).join('');
  el.innerHTML = `<button class="ib sm stx" type="button" data-act="x" aria-label="${esc(t('common.close'))}">${IC.x}</button><b class="t">${esc(t('starter.title'))}</b><p>${esc(t('starter.sub'))}</p><div class="stgrid">${tiles}</div><div class="stb"><button type="button" data-act="all">${esc(t('starter.all'))} →</button><button type="button" class="pri" data-act="x">${esc(t('starter.blank'))}</button></div>`;
  el.hidden = false;
}

/** Projede bir şey değişince (modül kuruldu) çağrılır: artık boş değilse kart kalkar. */
export function syncStarter(): void {
  if (starterOpen() && (tutorialOn() || !blank())) hideStarter();
}

export function initStarter(): void {
  box().onclick = (e) => {
    const tg = e.target as HTMLElement;
    const b = tg.closest<HTMLElement>('[data-tpl],[data-act]');
    if (!b) return;
    hideStarter();
    if (b.dataset.tpl) loadTemplate(Number(b.dataset.tpl));
    else if (b.dataset.act === 'all') openGallery();
  };
}
