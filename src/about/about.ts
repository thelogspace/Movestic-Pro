import { $, esc } from '../core/dom';
import { getLang, t } from '../core/i18n';
import { caps } from '../core/gl/context';
import { IC } from '../editor/icons';
import { toast } from '../editor/toast';
import { KEYS } from '../core/storage';
import { APP_VERSION, CHANGELOG } from './changelog';
import { LEGAL_CONTACT, LEGAL_UPDATED, legalDocs } from './legal';

/**
 * Hakkında: üç sekme. Hakkında (sürüm, uyarılar, sorumluluk reddi, standartlar ve markalar), Sürüm notları
 * (bütün geçmiş) ve Yasal (Gizlilik Politikası, KVKK Aydınlatma Metni, Kullanım Koşulları, iletişim).
 * Başla ekranının görünümünü paylaşır; telefonda tam ekran açılır.
 */
type Tab = 'about' | 'notes' | 'legal';
const TABS: readonly Tab[] = ['about', 'notes', 'legal'];
let tab: Tab = 'about';
const box = () => $('#about');
export const aboutOpen = (): boolean => !box().hidden;

/** Sürüm notlarının uygulama dilindeki satırları (Türkçe dışında İngilizce). */
const lines = (c: (typeof CHANGELOG)[number]): string[] => (getLang() === 'tr' ? c.tr : c.en);

function aboutPane(): string {
  const logo = document.querySelector('#top .brand svg')?.outerHTML ?? '';
  const notice = (cls: string, k: string) =>
    `<div class="abnote ${cls}"><b>${esc(t(`about.${k}_t`))}</b><p>${esc(t(`about.${k}`))}</p></div>`;
  return `<section class="abhead"><div class="ablogo">${logo}<b>ilmek</b></div><p class="abtag">${esc(t('about.tagline'))}</p>
    <p>${esc(t('about.desc'))}</p>
    <div class="abver"><span>${esc(t('about.version'))} <b>${APP_VERSION}</b></span><span>WebGL2 · ${esc(caps.gpu || '—')}</span></div></section>
    ${notice('warn', 'flash')}${notice('heat', 'heat')}${notice('hw', 'hw')}
    <div class="abnote plain"><b>${esc(t('about.privacy_t'))}</b><p>${esc(t('about.privacy'))}</p></div>
    <div class="abnote plain"><b>${esc(t('about.std_t'))}</b><p>${esc(t('about.std'))}</p></div>
    <div class="abnote plain"><b>${esc(t('about.disclaimer_t'))}</b><p>${esc(t('about.disclaimer'))}</p></div>
    <p class="abcred">© ${new Date().getFullYear()} LogSpace · ilmek · ${esc(t('about.contact'))}: <b>${LEGAL_CONTACT}</b></p>`;
}

function notesPane(): string {
  return CHANGELOG.map(
    (c, i) =>
      `<article class="abcl"><h4>v${esc(c.version)}${c.date ? ` <small>${esc(c.date)}</small>` : ''}${
        i === 0 ? `<em>${esc(t('about.current'))}</em>` : ''
      }</h4><ul>${lines(c)
        .map((l) => `<li>${esc(l)}</li>`)
        .join('')}</ul></article>`,
  ).join('');
}

function legalPane(): string {
  const lang = getLang() === 'tr' ? 'tr' : 'en';
  return `<p class="abmeta">${esc(t('about.legal_updated'))}: ${LEGAL_UPDATED}</p>${legalDocs(getLang())
    .map(
      (d) =>
        `<details class="ablegal" lang="${lang}" data-doc="${d.id}"><summary><span><b>${esc(d.title)}</b><small>${esc(d.sub)}</small></span>${IC.chev}</summary><div class="ablbody">${d.sections
          .map((s) => `<h5>${esc(s.h)}</h5>${s.p.map((p) => `<p>${esc(p)}</p>`).join('')}`)
          .join('')}</div></details>`,
    )
    .join('')}<p class="abcred">${esc(t('about.contact'))}: <b>${LEGAL_CONTACT}</b></p><p class="abcred">${esc(
    t('about.web'),
  )}: <a href="privacy.html" target="_blank" rel="noopener">privacy.html</a> · <a href="terms.html" target="_blank" rel="noopener">terms.html</a></p>`;
}

function render(): void {
  const tabBtn = (k: Tab, label: string) =>
    `<button type="button" role="tab" data-tab="${k}" aria-selected="${tab === k}">${esc(label)}</button>`;
  $('#about .lrntabs').innerHTML =
    tabBtn('about', t('about.tab_about')) +
    tabBtn('notes', t('about.tab_notes')) +
    tabBtn('legal', t('about.tab_legal'));
  const pane = $('#about .lrncols');
  pane.dataset.pane = tab;
  pane.innerHTML = tab === 'notes' ? notesPane() : tab === 'legal' ? legalPane() : aboutPane();
  pane.scrollTop = 0;
}

export function openAbout(which: Tab = 'about'): void {
  tab = which;
  box().hidden = false;
  render();
}
export function closeAbout(): void {
  box().hidden = true;
}

const SEEN = 'ilmek.ver';

/** Güncellemeden sonraki ilk açılışta "Yenilikler" bildirimi (ilk kez açanlara gösterilmez). */
function announce(): void {
  let prev: string | null;
  let returning: boolean;
  try {
    prev = localStorage.getItem(SEEN);
    // sürüm kaydı 2.17'de geldi: daha önce projesi olan kullanıcı da yenilikleri görsün
    returning = prev !== null || localStorage.getItem(KEYS.project) !== null;
    localStorage.setItem(SEEN, APP_VERSION);
  } catch {
    return;
  }
  if (!returning || prev === APP_VERSION) return;
  setTimeout(
    () => toast(t('about.updated', { v: APP_VERSION }), t('about.whats_new'), () => openAbout('notes'), 9000),
    1500,
  );
}

export function initAbout(): void {
  const el = document.createElement('div');
  el.id = 'about';
  el.hidden = true;
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.innerHTML = `<div class="galbox lrnbox abbox"><div class="galh"><b></b><button class="ib" type="button" data-act="close"></button></div><div class="lrntabs" role="tablist"></div><div class="lrncols"></div></div>`;
  document.body.appendChild(el);
  const head = el.querySelector('.galh b');
  if (head) head.textContent = t('about.title');
  const x = el.querySelector<HTMLElement>('[data-act="close"]');
  if (x) {
    x.innerHTML = IC.x;
    x.setAttribute('aria-label', t('common.close'));
  }
  el.addEventListener('click', (e) => {
    const tg = e.target as HTMLElement;
    if (tg === el || tg.closest('[data-act="close"]')) return closeAbout();
    const tb = tg.closest<HTMLElement>('button[data-tab]');
    if (tb) {
      tab = TABS.find((k) => k === tb.dataset.tab) ?? 'about';
      render();
    }
  });
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && aboutOpen()) closeAbout();
  });
  const brand = document.querySelector<HTMLElement>('#top .brand');
  if (brand) brand.title = `ilmek ${APP_VERSION}`;
  announce();
}
