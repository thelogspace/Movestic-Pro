import tr from '../i18n/tr.json';
import en from '../i18n/en.json';
import { LS, KEYS } from './storage';

/**
 * Küçük, bağımlılıksız i18n katmanı. Metinler src/i18n/<dil>.json içinde (i18next ile uyumlu iç içe anahtarlar).
 * Yer tutucular {ad} biçiminde; çoğul için `{n}` + `_one` / `_other` son ekleri (Intl.PluralRules).
 */
type Dict = { [k: string]: string | string[] | Dict };

export const LOCALES: Record<string, Dict> = { tr, en };
export const LOCALE_NAMES: Record<string, string> = { tr: 'Türkçe', en: 'English' };
const RTL = new Set(['ar', 'ur', 'he', 'fa']);
const FALLBACK = 'en';

let lang = FALLBACK;
let plural = new Intl.PluralRules(FALLBACK);

export function getLang(): string {
  return lang;
}

export function initI18n(): void {
  const saved = LS.get(KEYS.lang);
  const nav = (typeof navigator !== 'undefined' ? navigator.language : FALLBACK).slice(0, 2).toLowerCase();
  setLang(saved && LOCALES[saved] ? saved : LOCALES[nav] ? nav : FALLBACK);
}

export function setLang(code: string, persist = false): void {
  lang = LOCALES[code] ? code : FALLBACK;
  plural = new Intl.PluralRules(lang);
  if (persist) LS.set(KEYS.lang, lang);
  if (typeof document !== 'undefined') {
    document.documentElement.lang = lang;
    document.documentElement.dir = RTL.has(lang) ? 'rtl' : 'ltr';
  }
}

function lookup(dict: Dict | undefined, key: string): string | string[] | Dict | undefined {
  let cur: string | string[] | Dict | undefined = dict;
  for (const part of key.split('.')) {
    if (!cur || typeof cur === 'string' || Array.isArray(cur)) return undefined;
    cur = cur[part];
  }
  return cur;
}

function raw(key: string): string | string[] | Dict | undefined {
  return lookup(LOCALES[lang], key) ?? lookup(LOCALES[FALLBACK], key);
}

export function has(key: string): boolean {
  return raw(key) !== undefined;
}

/** Çeviri; bulunamazsa anahtarın kendisi döner (eksik metin göze batsın diye). */
export function t(key: string, vars?: Record<string, string | number>): string {
  let v = raw(key);
  if (vars && typeof vars.n === 'number') {
    const form = raw(`${key}_${plural.select(vars.n)}`) ?? raw(`${key}_other`);
    if (typeof form === 'string') v = form;
  }
  if (typeof v !== 'string') return key;
  if (!vars) return v;
  return v.replace(/\{(\w+)\}/g, (m, name: string) => (name in vars ? String(vars[name]) : m));
}

/** Liste çevirisi (seçenek adları gibi). */
export function tl(key: string): string[] {
  const v = raw(key);
  return Array.isArray(v) ? v : [];
}

/** index.html içindeki data-i18n* öznitelikli metinleri doldurur. */
export function translateDom(root: ParentNode = document): void {
  root.querySelectorAll<HTMLElement>('[data-i18n]').forEach((el) => {
    el.textContent = t(el.dataset.i18n ?? '');
  });
  root.querySelectorAll<HTMLElement>('[data-i18n-html]').forEach((el) => {
    el.innerHTML = t(el.dataset.i18nHtml ?? '');
  });
  for (const [attr, data] of [
    ['title', 'i18nTitle'],
    ['aria-label', 'i18nAria'],
    ['placeholder', 'i18nPlaceholder'],
  ] as const) {
    root
      .querySelectorAll<HTMLElement>(`[data-${attr === 'aria-label' ? 'i18n-aria' : 'i18n-' + attr}]`)
      .forEach((el) => {
        const k = el.dataset[data];
        if (k) el.setAttribute(attr, t(k));
      });
  }
}
