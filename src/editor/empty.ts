import { esc } from '../core/dom';

/**
 * Boş durum kartı: kısa başlık, ne olacağını anlatan bir cümle ve sonraki adımı gösteren düğmeler. Her yerde
 * aynı biçim (geçmiş, bileşen kütüphanesi, zaman çizelgesi, sahne hafızası, arama sonuçları).
 * btns: hazır düğme HTML'i (çağıran kendi data- özniteliklerini koyar).
 */
export function emptyCard(title: string, text: string, btns = ''): string {
  return `<div class="emptyc"><b>${esc(title)}</b><p>${esc(text)}</p>${btns ? `<div class="emptyb">${btns}</div>` : ''}</div>`;
}

export const emptyBtn = (attr: string, label: string, pri = false): string =>
  `<button type="button" class="${pri ? 'pri' : 'chip'}" ${attr}>${esc(label)}</button>`;
