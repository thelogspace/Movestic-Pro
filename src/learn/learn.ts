import { $, esc } from '../core/dom';
import { emptyBtn, emptyCard } from '../editor/empty';
import { t } from '../core/i18n';
import { IC } from '../editor/icons';
import { THUMBS } from '../templates/thumbs';
import { TEMPLATES, loadTemplate } from '../templates/templates';
import { openGallery } from '../templates/gallery';
import { TPL_CATS, type TplCat } from '../templates/build';
import { FEATURED, TUTORIALS, type TutApi, type Tutorial } from './tutorials';
import { finishedSet, initTutor, setLearnReturn, startTutorial } from './tutor';
import { G } from '../core/state';
import { toast } from '../editor/toast';
import { undo } from '../graph/history';
import { build } from '../templates/build';
import { loadProject } from '../templates/templates';
import { saveFile } from '../viewer/save-file';
import {
  deleteProject,
  flush,
  libraryAvailable,
  onLibraryChange,
  projectData,
  projectMeta,
  projects,
  saveCurrent,
  updateMeta,
} from '../library/library';
import type { ProjMeta } from '../library/store';

/** Adım sayısını saymak için uygulamaya dokunmayan API (adımlar yalnızca kurulur, çalıştırılmaz). */
const NOOP = new Proxy({} as TutApi, { get: () => () => null });

/**
 * Başla: üç sekme. Geçmiş (kaydedilen ve kaydedilmeyen projeler), Hazır sahneler (öne çıkan 4 sahne,
 * kategoriler, bütün galeri) ve Eğitimler (adım adım, ilerleme kaydedilir).
 * İçerik tek bir kaydırılabilir alanda akar; mobilde her öğeye erişilir.
 */
const box = () => $('#learn');
export const learnOpen = (): boolean => !box().hidden;
type Tab = 'hist' | 'scn' | 'tut';
const TABS: readonly Tab[] = ['hist', 'scn', 'tut'];
let tab: Tab = 'hist';
/** ad düzenlenen kart ('cur' = açık proje, başlıktan) */
let editing: string | null = null;

function ago(ts: number): string {
  const m = Math.floor((Date.now() - ts) / 60000);
  if (m < 1) return t('lib.ago_now');
  if (m < 60) return t('lib.ago_m', { n: m });
  if (m < 60 * 24) return t('lib.ago_h', { n: Math.floor(m / 60) });
  return t('lib.ago_d', { n: Math.floor(m / 1440) });
}
const nameOf = (m: ProjMeta | undefined): string => m?.name || t('lib.untitled');

function nameForm(id: string, value: string): string {
  return `<form class="libname" data-id="${id}"><input type="text" maxlength="80" value="${esc(value)}" placeholder="${esc(
    t('lib.name_ph'),
  )}" aria-label="${esc(t('lib.name_ph'))}" enterkeyhint="done"><button type="submit" class="chip">${IC.check} ${esc(t('lib.save'))}</button></form>`;
}

function card(m: ProjMeta): string {
  const cur = m.id === G.sid;
  const act = (k: string, ic: string, label: string) =>
    `<button type="button" class="ib sm" data-lib="${k}" title="${esc(label)}" aria-label="${esc(label)}">${ic}</button>`;
  const title =
    editing === m.id
      ? nameForm(m.id, m.name)
      : `<button type="button" class="libopen" data-lib="open"><span class="gimg" style="${
          m.thumb ? `background-image:url(${m.thumb})` : ''
        }"></span><b>${esc(nameOf(m))}</b><small>${esc(ago(m.updated))} · ${esc(t('lib.modules_n', { n: m.nodes }))}${
          cur ? ` · <em>${esc(t('lib.open_now'))}</em>` : ''
        }</small></button>`;
  return `<div class="libcard${cur ? ' cur' : ''}" data-id="${m.id}">${title}<div class="libacts">${
    m.saved ? act('rename', IC.edit, t('lib.rename')) : act('save', IC.save, t('lib.save'))
  }${act('dl', IC.down, t('lib.download'))}${act('del', IC.trash, t('lib.delete'))}</div></div>`;
}

function histPane(): string {
  if (!libraryAvailable()) return `<div class="lrnhead"><p>${esc(t('lib.no_storage'))}</p></div>`;
  const ps = projects();
  const cur = projectMeta(G.sid);
  const saveCur =
    editing === 'cur'
      ? nameForm('cur', G.name)
      : !cur?.saved
        ? `<button type="button" class="chip" data-lib="savecur">${IC.save} ${esc(t('lib.save_current'))}</button>`
        : '';
  const head = `<div class="lrnhead"><p>${esc(t('lib.hist_desc'))}</p><div class="libtop"><button type="button" class="pri" data-lib="new">${IC.plus} <span>${esc(
    t('lib.new_project'),
  )}</span></button>${saveCur}</div></div>`;
  if (!ps.length)
    return (
      head + emptyCard(t('lib.empty_title'), t('lib.empty_hist'), emptyBtn('data-tab="scn"', t('learn.scenes'), true))
    );
  const sec = (title: string, xs: ProjMeta[]) =>
    xs.length
      ? `<section class="lrnsec"><h4>${esc(title)}<small>${xs.length}</small></h4><div class="libgrid">${xs.map(card).join('')}</div></section>`
      : '';
  return (
    head +
    sec(
      t('lib.saved_list'),
      ps.filter((m) => m.saved),
    ) +
    sec(
      t('lib.unsaved_list'),
      ps.filter((m) => !m.saved),
    )
  );
}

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
    tabBtn('hist', t('lib.hist'), libraryAvailable() ? String(projects().length) : '') +
    tabBtn('scn', t('learn.scenes'), String(TEMPLATES.length - 1)) +
    tabBtn('tut', t('learn.tuts'), `${nDone}/${TUTORIALS.length}`);
  const pane = $('#learn .lrncols');
  const keep = pane.dataset.pane === tab ? pane.scrollTop : 0;
  pane.dataset.pane = tab;
  pane.innerHTML = tab === 'tut' ? tutsPane() : tab === 'scn' ? scenesPane() : histPane();
  pane.scrollTop = keep;
  const inp = pane.querySelector<HTMLInputElement>('.libname input');
  if (inp) {
    inp.focus();
    inp.select();
  }
}

export function openLearn(): void {
  box().hidden = false;
  editing = null;
  $('#learn .lrncols').dataset.pane = '';
  render();
  void flush(); // bekleyen kayıt yazılsın, liste güncellensin
}

/** Geçmiş sekmesindeki düğmeler. */
async function libAction(act: string, id: string): Promise<void> {
  if (act === 'new') {
    await flush();
    closeLearn();
    loadProject(build([['o', 'cikis', 0, 0, {}]], []));
    return toast(t('toast.opened'), t('common.undo'), undo);
  }
  if (act === 'savecur') {
    editing = 'cur';
    return render();
  }
  const m = projectMeta(id);
  if (!m) return;
  if (act === 'open') {
    if (id === G.sid) return closeLearn();
    await flush();
    const g = await projectData(id);
    if (!g) return toast(t('toast.not_project'));
    closeLearn();
    loadProject(g);
    return toast(t('lib.opened', { name: nameOf(m) }), t('common.undo'), undo);
  }
  if (act === 'save' || act === 'rename') {
    editing = id;
    return render();
  }
  if (act === 'dl') {
    const g = await projectData(id);
    if (g)
      saveFile(
        `${(m.name || 'ilmek').replace(/[\\/:*?"<>|]+/g, '-')}.json`,
        new Blob([JSON.stringify(g, null, 1)], { type: 'application/json' }),
      );
    return;
  }
  if (act === 'del') {
    const back = await deleteProject(id);
    toast(t('lib.deleted', { name: nameOf(m) }), t('common.undo'), back, 6000);
  }
}

async function submitName(id: string, value: string): Promise<void> {
  const name = value.trim() || t('lib.untitled');
  editing = null;
  if (id === 'cur' || id === G.sid) await saveCurrent(name);
  else await updateMeta(id, { name, saved: true });
  toast(t('lib.saved_ok', { name }));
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
    const tb = tg.closest<HTMLElement>('button[data-tab]');
    if (tb) {
      tab = TABS.find((k) => k === tb.dataset.tab) ?? 'hist';
      editing = null;
      return render();
    }
    const lb = tg.closest<HTMLElement>('[data-lib]');
    if (lb) return void libAction(lb.dataset.lib ?? '', lb.closest<HTMLElement>('[data-id]')?.dataset.id ?? '');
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
  el.addEventListener('submit', (e) => {
    const f = (e.target as HTMLElement).closest<HTMLFormElement>('form.libname');
    if (!f) return;
    e.preventDefault();
    void submitName(f.dataset.id ?? '', f.querySelector('input')?.value ?? '');
  });
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !learnOpen()) return;
    if (editing) {
      editing = null;
      return render();
    }
    closeLearn();
  });
  // depo değişince (kayıt, küçük görsel) açık listeyi yenile; ad yazılırken dokunma
  onLibraryChange(() => {
    if (learnOpen() && !editing) render();
  });
  initTutor();
  setLearnReturn(openLearn);
}
