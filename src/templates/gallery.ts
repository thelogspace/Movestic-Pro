import { $, esc } from '../core/dom';
import { t } from '../core/i18n';
import { IC } from '../editor/icons';
import { TPL_CATS, type TplCat } from './build';
import { THUMBS } from './thumbs';
import { TEMPLATES, loadTemplate } from './templates';

/**
 * Örnekler galerisi: kategori sekmeleri, arama, küçük görselli kartlar, gereksinim etiketleri
 * (ses dosyası, kamera, MIDI…). Kart seçilince proje yüklenir (geri alınabilir).
 */
let cat: TplCat | 'all' = 'all';
let query = '';
/** Öğren ekranından açıldıysa geri dönüş. */
let back: (() => void) | null = null;

const box = () => $('#gal');
export const galleryOpen = (): boolean => !box().hidden;

/** Kategori rengi (görseli olmayan kartlarda). */
const HUE: Record<TplCat, number> = {
  yazi: 18,
  parcacik: 330,
  bulut: 190,
  generatif: 270,
  efekt: 45,
  ses: 300,
  canli: 140,
  d3: 210,
  mapping: 28,
  takip: 215,
};

const fold = (s: string) => s.toLocaleLowerCase('tr').normalize('NFD').replace(/[̀-ͯ]/g, '');

function visible(): number[] {
  const q = fold(query.trim());
  const out: number[] = [];
  TEMPLATES.forEach((tp, i) => {
    if (i === TEMPLATES.length - 1) return; // boş proje ayrı kart
    if (!q && cat !== 'all' && tp.cat !== cat) return; // arama bütün kategorilerde
    if (q && !fold(`${t(`tpl.${tp.key}.name`)} ${t(`tpl.${tp.key}.desc`)}`).includes(q)) return;
    out.push(i);
  });
  return out;
}

function card(i: number): string {
  const tp = TEMPLATES[i];
  if (!tp) return '';
  const img = THUMBS[tp.key];
  const name = t(`tpl.${tp.key}.name`);
  const art = img
    ? `<span class="gimg" style="background-image:url(${img})"></span>`
    : `<span class="gimg gfb" style="--h:${HUE[tp.cat]}"><b>${esc(name.slice(0, 2))}</b></span>`;
  const tags = (tp.tags ?? []).map((g) => `<i>${esc(t(`gallery.tags.${g}`))}</i>`).join('');
  return `<button type="button" class="gcard" data-i="${i}">${art}<span class="gtx"><b>${esc(name)}</b><small>${esc(
    t(`tpl.${tp.key}.desc`),
  )}</small>${tags ? `<span class="gtags">${tags}</span>` : ''}</span></button>`;
}

function render(): void {
  const tabs = box().querySelector<HTMLElement>('.galtabs');
  const grid = box().querySelector<HTMLElement>('.galgrid');
  if (!tabs || !grid) return;
  const count = (c: TplCat | 'all') =>
    TEMPLATES.filter((tp, i) => i < TEMPLATES.length - 1 && (c === 'all' || tp.cat === c)).length;
  tabs.innerHTML = (['all', ...TPL_CATS] as const)
    .map(
      (c) =>
        `<button type="button" data-c="${c}" aria-pressed="${(query.trim() ? 'all' : cat) === c}">${esc(t(`gallery.cats.${c}`))}<small>${count(c)}</small></button>`,
    )
    .join('');
  const list = visible();
  const empty = TEMPLATES.length - 1;
  grid.innerHTML =
    (cat === 'all' && !query
      ? `<button type="button" class="gcard gnew" data-i="${empty}"><span class="gimg gfb">${IC.plus}</span><span class="gtx"><b>${esc(
          t(`tpl.empty.name`),
        )}</b><small>${esc(t('tpl.empty.desc'))}</small></span></button>`
      : '') +
    list.map(card).join('') +
    (list.length ? '' : `<p class="gempty">${esc(t('gallery.none', { q: query }))}</p>`);
}

export function openGallery(from: (() => void) | null = null, only?: TplCat | 'all'): void {
  back = from;
  if (only) {
    cat = only;
    query = '';
    const q = box().querySelector<HTMLInputElement>('.galh input');
    if (q) q.value = '';
  }
  box().hidden = false;
  const bb = box().querySelector<HTMLElement>('[data-act="back"]');
  if (bb) bb.hidden = !back;
  render();
  const s = box().querySelector<HTMLInputElement>('.galh input');
  if (s && matchMedia('(pointer: fine)').matches) s.focus();
}

export function closeGallery(): void {
  box().hidden = true;
}

export function initGallery(): void {
  const el = document.createElement('div');
  el.id = 'gal';
  el.hidden = true;
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.innerHTML = `<div class="galbox"><div class="galh"><button class="chip galback" type="button" data-act="back" hidden></button><b></b><input type="search" enterkeyhint="search"><button class="ib" type="button" data-act="close"></button></div><div class="galtabs"></div><div class="galgrid"></div></div>`;
  document.body.appendChild(el);
  const head = el.querySelector('.galh b');
  if (head) head.textContent = t('gallery.title');
  const input = el.querySelector<HTMLInputElement>('.galh input');
  if (input) {
    input.placeholder = t('gallery.search');
    input.setAttribute('aria-label', t('gallery.search'));
    input.addEventListener('input', () => {
      query = input.value;
      render();
    });
  }
  const bk = el.querySelector<HTMLElement>('[data-act="back"]');
  if (bk) bk.textContent = '← ' + t('learn.title');
  const x = el.querySelector<HTMLElement>('[data-act="close"]');
  if (x) {
    x.innerHTML = IC.x;
    x.setAttribute('aria-label', t('common.close'));
  }
  el.addEventListener('click', (e) => {
    const tg = e.target as HTMLElement;
    if (tg === el || tg.closest('[data-act="close"]')) return closeGallery();
    if (tg.closest('[data-act="back"]')) {
      const fn = back;
      closeGallery();
      return fn?.();
    }
    const c = tg.closest<HTMLElement>('.galtabs button[data-c]');
    if (c) {
      cat = c.dataset.c as TplCat | 'all';
      query = '';
      if (input) input.value = '';
      render();
      return;
    }
    const b = tg.closest<HTMLElement>('.gcard[data-i]');
    if (b) {
      closeGallery();
      loadTemplate(Number(b.dataset.i));
    }
  });
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && galleryOpen()) closeGallery();
  });
}
