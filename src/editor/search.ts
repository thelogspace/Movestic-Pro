import { $, COARSE, esc } from '../core/dom';
import { t } from '../core/i18n';
import { G, IDX, S, invalidate } from '../core/state';
import { CATS, T, defOf } from '../graph/defs';
import { TEMPLATES, loadTemplate } from '../templates/templates';
import { THUMBS } from '../templates/thumbs';
import { TUTORIALS } from '../learn/tutorials';
import { startTutorial } from '../learn/tutor';
import { nodeDesc, nodeName, paramName } from './labels';
import { NODE_THUMBS } from './node-thumbs';
import { createFrom } from './actions';
import { select } from './panel';
import { closePop } from './popover';
import { centerOn } from './node-view';
import { emptyCard } from './empty';
import { fold, score } from './search-score';
import { IC } from './icons';

/**
 * Her şeyi ara (Ctrl+K, üst çubuktaki büyüteç): modül ekle, hazır sahne aç, eğitim başlat, uygulama komutu
 * çalıştır ya da projedeki bir ayara git. Türkçe harfler yok sayılarak (ı/i, ş/s …) ve kelime başına öncelik
 * verilerek sıralanır. Komutlar dışarıdan kaydedilir (registerCommands), arama modülü arayüze bağımlı kalmaz.
 */
export interface Command {
  /** simge (menülerdekiyle aynı takım) */
  ic?: keyof typeof IC;
  label: string;
  sub?: string;
  /** aramada eşleşecek ek kelimeler */
  words?: string;
  act: () => void;
}

type Kind = 'cmd' | 'mod' | 'tpl' | 'tut' | 'set';
interface Hit {
  kind: Kind;
  label: string;
  sub: string;
  img?: string;
  /** görseli olmayanlarda simge */
  ic?: keyof typeof IC;
  /** kategori rengi (modül) */
  color?: string;
  score: number;
  act: () => void;
}

let commands: () => Command[] = () => [];
export function registerCommands(fn: () => Command[]): void {
  commands = fn;
}

const box = () => $('#srch');
export const searchOpen = (): boolean => !box().hidden;
let hits: Hit[] = [];
let cur = 0;

const KIND_W: Record<Kind, number> = { cmd: 0.3, mod: 0.25, set: 0.2, tpl: 0.1, tut: 0 };

function collect(qRaw: string): Hit[] {
  const q = fold(qRaw.trim());
  const out: Hit[] = [];
  const add = (h: Omit<Hit, 'score'>, extra = '') => {
    const s = q ? score(q, h.label, extra + ' ' + h.sub) : 0;
    if (!q || s > 0) out.push({ ...h, score: s + (s ? KIND_W[h.kind] : 0) });
  };
  for (const c of commands())
    add({ kind: 'cmd', label: c.label, sub: c.sub ?? '', ic: c.ic ?? 'chev', act: c.act }, c.words ?? '');
  if (!q) return out.slice(0, 12); // boş arama: sık kullanılan komutlar
  for (const k of Object.keys(T)) {
    const d = defOf(k);
    add(
      {
        kind: 'mod',
        label: nodeName(k),
        sub: nodeDesc(k),
        img: NODE_THUMBS[k],
        color: CATS[d.cat].c,
        act: () => createFrom(k, S.sel && IDX.byId.has(S.sel) ? { mode: 'chain', src: S.sel } : { mode: 'free' }),
      },
      `${k} ${t(`cats.${d.cat}`)}`,
    );
  }
  TEMPLATES.forEach((tp, i) => {
    if (tp.key === 'empty') return;
    add(
      {
        kind: 'tpl',
        label: t(`tpl.${tp.key}.name`),
        sub: t(`tpl.${tp.key}.desc`),
        img: THUMBS[tp.key],
        act: () => loadTemplate(i),
      },
      t(`gallery.cats.${tp.cat}`),
    );
  });
  for (const tu of TUTORIALS)
    add({
      kind: 'tut',
      ic: 'play',
      label: t(`learn.tut.${tu.key}.title`),
      sub: t(`learn.tut.${tu.key}.desc`),
      act: () => startTutorial(tu.key),
    });
  for (const n of G.nodes)
    for (const p of defOf(n.type).ps) {
      if (p.t === 'grp' || p.t === 'act' || (p.when && !p.when(n.p))) continue;
      add(
        {
          kind: 'set',
          ic: 'sliders',
          label: paramName(n.type, p.k),
          sub: `${nodeName(n.type)} · ${n.id}`,
          act: () => gotoParam(n.id, p.k),
        },
        nodeName(n.type),
      );
    }
  return out.sort((a, b) => b.score - a.score).slice(0, 40);
}

/** Ayara git: modülü seç, gerekirse "Daha fazla ayar"ı ve grubunu aç, satırı göster ve kısaca vurgula. */
export function gotoParam(id: string, k: string): void {
  const n = IDX.byId.get(id);
  if (!n) return;
  select(id);
  centerOn(n);
  if (COARSE || innerWidth < 900) document.body.classList.add('sheet');
  // panel telefonda alt sayfa açılırken bir kez daha çizilebilir: vurgu kısa aralıklarla yeniden uygulanır
  const show = () => {
    const row = document.querySelector<HTMLElement>(`#panel .row[data-k="${k}"]`);
    if (!row || row.classList.contains('flash')) return;
    for (let d = row.closest('details'); d; d = d.parentElement?.closest('details') ?? null) d.open = true;
    row.scrollIntoView({ block: 'center' });
    row.classList.add('flash');
  };
  requestAnimationFrame(show);
  setTimeout(show, 150);
  setTimeout(show, 400);
  setTimeout(() => document.querySelector('#panel .row.flash')?.classList.remove('flash'), 1600);
  invalidate();
}

const KIND_LABEL: Record<Kind, string> = {
  cmd: 'search.k_cmd',
  mod: 'search.k_mod',
  tpl: 'search.k_tpl',
  tut: 'search.k_tut',
  set: 'search.k_set',
};

function render(): void {
  const q = $<HTMLInputElement>('#srq').value;
  hits = collect(q);
  cur = Math.min(cur, Math.max(0, hits.length - 1));
  const list = $('#srl');
  list.innerHTML = hits.length
    ? hits
        .map((h, i) => {
          const c = h.color ?? '';
          const pic = h.img
            ? `<span class="sri" style="background-image:url(${h.img})"></span>`
            : `<span class="sri none${h.ic ? ` ic k-${h.kind}` : ''}">${h.ic ? IC[h.ic] : ''}</span>`;
          return `<button type="button" role="option" data-i="${i}" aria-selected="${i === cur}"${c ? ` style="--c:${c}"` : ''}>${pic}<span class="srt"><b>${esc(h.label)}</b><small>${esc(h.sub)}</small></span><i>${esc(t(KIND_LABEL[h.kind]))}</i></button>`;
        })
        .join('')
    : emptyCard(t('search.empty', { q }), t('search.empty_sub'));
  list.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
}

export function openSearch(text = ''): void {
  closePop();
  box().hidden = false;
  const q = $<HTMLInputElement>('#srq');
  q.value = typeof text === 'string' ? text : '';
  cur = 0;
  render();
  setTimeout(() => q.focus(), 20);
}

export function closeSearch(): void {
  box().hidden = true;
}

function run(i: number): void {
  const h = hits[i];
  if (!h) return;
  closeSearch();
  h.act();
}

export function initSearch(): void {
  const el = document.createElement('div');
  el.id = 'srch';
  el.hidden = true;
  el.innerHTML = `<div class="srbox" role="dialog" aria-modal="true" aria-label="${esc(t('search.title'))}"><div class="srh"><input id="srq" type="text" enterkeyhint="go" autocomplete="off" spellcheck="false" placeholder="${esc(
    t('search.ph'),
  )}" aria-label="${esc(t('search.title'))}"><button class="ib" type="button" data-act="x" aria-label="${esc(t('common.close'))}">✕</button></div><div id="srl" role="listbox"></div><p class="srfoot">${esc(t('search.foot'))}</p></div>`;
  document.body.appendChild(el);
  const q = $<HTMLInputElement>('#srq');
  q.addEventListener('input', () => {
    cur = 0;
    render();
  });
  q.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      cur = (cur + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % Math.max(1, hits.length);
      for (const b of $('#srl').querySelectorAll<HTMLElement>('[data-i]'))
        b.setAttribute('aria-selected', String(Number(b.dataset.i) === cur));
      $('#srl').querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter') {
      e.preventDefault();
      run(cur);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeSearch();
    }
  });
  el.addEventListener('click', (e) => {
    const tg = e.target as HTMLElement;
    if (tg === el || tg.closest('[data-act="x"]')) return closeSearch();
    const b = tg.closest<HTMLElement>('[data-i]');
    if (b) run(Number(b.dataset.i));
  });
  addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (searchOpen()) closeSearch();
      else openSearch();
    }
  });
}
