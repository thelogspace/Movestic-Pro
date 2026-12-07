import { $, isMobile } from '../core/dom';
import { mmss, stamp } from '../core/format';
import { t } from '../core/i18n';
import { G, S, invalidate } from '../core/state';
import { rewindAudio } from '../core/audio-bus';
import { nudgeRate, rateLabel, stepFrame } from '../live/transport';
import { normKey } from '../core/keys';
import { helpOpen } from './help';
import { KEYS, LS } from '../core/storage';
import { canRedo, canUndo, redo, undo } from '../graph/history';
import { serialize } from '../graph/project';
import { TEMPLATES, loadProject, loadTemplate } from '../templates/templates';
import { toggleFullscreen } from '../viewer/viewer';
import { saveFile } from '../viewer/save-file';
import { IC } from './icons';
import { closePop, openPop, popOpen } from './popover';
import { closePicker, openPicker, pickerOpen } from './picker';
import { endTap, tapConnecting } from './interaction';
import { deleteSelected, duplicate } from './actions';
import { fit } from './node-view';
import { select } from './panel';
import { toast } from './toast';
import { exportOpen, openExport } from '../export/export-dialog';
import { toggleCues } from '../live/cues';
import { toggleTimeline } from '../live/timeline';
import { shareLink } from '../live/share-link';
import { galleryOpen } from '../templates/gallery';
import { learnOpen, openLearn } from '../learn/learn';
import { openAbout } from '../about/about';
import { startTutorial } from '../learn/tutor';
import { endPick, picking } from './comp-pick';
import { openGuest, rtcOpen } from '../net/rtc-ui';
import { hideStarter, starterOpen } from '../learn/starter';
import { closeStage, openStage, stageOpen } from '../live/stage';
import { closeSearch, openSearch, registerCommands, searchOpen, type Command } from './search';
import { tidyGraph } from './tidy';
import { openGallery } from '../templates/gallery';
import { outMenu } from '../viewer/out-window';
import { requestShot } from '../viewer/viewer';

export function updUndo(): void {
  $<HTMLButtonElement>('#bUndo').disabled = !canUndo();
  $<HTMLButtonElement>('#bRedo').disabled = !canRedo();
}

export function updPlay(): void {
  const b = $('#bPlay');
  b.innerHTML = S.playing ? IC.pause : IC.play;
  b.setAttribute('aria-pressed', String(!S.playing));
}

export function togglePlay(): void {
  S.playing = !S.playing;
  updPlay();
  invalidate();
}

export function restartTime(): void {
  S.time = 0;
  S.timeW = 0;
  rewindAudio();
  invalidate();
}

/** Tuş bir Klavye modülüne atanmış mı (o zaman uygulama kısayolu olarak çalışmaz). */
const keyBound = (key: string): boolean =>
  G.nodes.some((n) => n.type === 'klavye' && normKey(String(n.p.tus ?? '')) === normKey(key));

/** Zaman göstergesi; yalnızca saniye değişince DOM'a yazar. */
let lastSec = '';
export function tickTimecode(): void {
  const s = `${Math.floor(S.time)}|${S.rate}`;
  if (s === lastSec) return;
  lastSec = s;
  // yavaş / hızlı oynatmada hız da görünür (zaman çizelgesi kapalıyken unutulmasın)
  $('#tcode').textContent = mmss(S.time) + (S.rate !== 1 ? ` · ${rateLabel()}` : '');
}

function openProjectSettings(): void {
  select(null);
  if (isMobile()) document.body.classList.add('sheet');
}

function downloadProject(): void {
  saveFile(`ilmek-${stamp()}.json`, new Blob([JSON.stringify(serialize(), null, 1)], { type: 'application/json' }));
}

/** Arama kutusundaki komutlar (boş aramada ilk 12'si önerilir). */
function appCommands(): Command[] {
  return [
    { ic: 'plus', label: t('html.picker'), sub: t('search.c_add_sub'), act: addModule, words: 'yeni modul ekle add' },
    { ic: 'sliders', label: t('menu.stage'), sub: t('menu.stage_sub'), act: openStage, words: 'vj performans canli' },
    {
      ic: 'film',
      label: t('html.export'),
      sub: t('menu.export_sub'),
      act: openExport,
      words: 'video mp4 png kaydet render',
    },
    {
      ic: 'timeline',
      label: t('html.timeline'),
      sub: t('search.c_tl_sub'),
      act: () => toggleTimeline(),
      words: 'anahtar kare animasyon',
    },
    { ic: 'tidy', label: t('html.tidy'), sub: t('search.c_tidy_sub'), act: tidyGraph, words: 'hizala diz duzen' },
    { ic: 'cues', label: t('menu.cues'), sub: t('menu.cues_sub'), act: () => toggleCues() },
    {
      ic: 'screen',
      label: t('menu.out'),
      sub: t('menu.out_sub'),
      act: () => void outMenu(innerWidth / 2 - 130, 80),
      words: 'projeksiyon ikinci ekran projektor',
    },
    { ic: 'cam', label: t('html.shot'), act: requestShot, words: 'png fotograf ekran goruntusu' },
    { ic: 'full', label: t('html.fullscreen'), act: toggleFullscreen },
    { ic: 'file', label: t('menu.new'), sub: t('menu.new_sub'), act: () => loadTemplate(TEMPLATES.length - 1) },
    {
      ic: 'grid',
      label: t('starter.all'),
      sub: t('search.c_gallery_sub'),
      act: () => openGallery(),
      words: 'ornek sahne galeri sablon',
    },
    { ic: 'play', label: t('html.learn'), sub: t('search.c_learn_sub'), act: openLearn, words: 'egitim gecmis' },
    { ic: 'folder', label: t('menu.open'), sub: t('menu.open_sub'), act: () => $('#fImport').click() },
    { ic: 'down', label: t('menu.download'), sub: t('menu.download_sub'), act: downloadProject, words: 'kaydet json' },
    { ic: 'link', label: t('menu.share'), sub: t('menu.share_sub'), act: () => void shareLink() },
    {
      ic: 'gear',
      label: t('menu.settings'),
      sub: t('menu.settings_sub'),
      act: openProjectSettings,
      words: 'kalite 4k cozunurluk dil',
    },
    { ic: 'phone', label: t('menu.send'), sub: t('menu.send_sub'), act: () => openGuest(), words: 'telefon kamera qr' },
    { ic: 'fit', label: t('html.fit'), act: fit },
    { ic: 'restart', label: t('html.restart'), act: restartTime },
    { ic: 'bulb', label: t('menu.tips'), act: () => ($('#tips').hidden = false) },
    {
      ic: 'info',
      label: t('menu.about'),
      sub: t('menu.about_sub'),
      act: () => openAbout(),
      words: 'surum gizlilik lisans',
    },
  ];
}

function addModule(): void {
  openPicker(S.sel ? { mode: 'chain', src: S.sel } : { mode: 'free' });
}

export function initTopbar(): void {
  $('#bUndo').innerHTML = IC.undo;
  $('#bRedo').innerHTML = IC.redo;
  $('#bMenu').innerHTML = IC.menu;
  $('#bFit').innerHTML = IC.fit;
  $('#bTidy').innerHTML = IC.tidy;
  $('#bSearch').innerHTML = IC.search;
  $('#bTl').innerHTML = IC.timeline;
  $('#bRestart').innerHTML = IC.restart;
  $('#bExport').innerHTML = `${IC.film}<span>${t('html.export')}</span>`;
  $('#bExport').onclick = openExport;
  $('#pkx').innerHTML = IC.x;
  $('#fab').innerHTML = `${IC.plus}<span>${t('top.add')}</span>`;
  updPlay();
  updUndo();

  $('#bPlay').onclick = togglePlay;
  $('#bRestart').onclick = restartTime;
  $('#bUndo').onclick = undo;
  $('#bRedo').onclick = redo;
  $('#bFit').onclick = fit;
  $('#bTidy').onclick = tidyGraph;
  $('#bSearch').onclick = () => openSearch();
  registerCommands(appCommands);
  $('#bTl').onclick = () => toggleTimeline();
  $('#fab').onclick = addModule;

  $('#bTpl').onclick = () => {
    closePop();
    openLearn();
  };
  $('#bMenu').onclick = (e) => {
    if (popOpen()) return closePop();
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    // sade menü üç başlıkta: Proje, Canlı, Yardım. Ekranda kendi düğmesi olanlar burada tekrar edilmez: final
    // dışa aktar (üst çubuk), ekrana gönder ve görüntü kaydet (önizleme), zaman çizelgesi (alt çubuk), bileşen
    // yap (modül paneli)
    openPop(r.right - 260, r.bottom + 6, '', [
      { sep: t('menu.g_project') },
      { ic: 'file', label: t('menu.new'), sub: t('menu.new_sub'), act: () => loadTemplate(TEMPLATES.length - 1) },
      { ic: 'folder', label: t('menu.open'), sub: t('menu.open_sub'), act: () => $('#fImport').click() },
      { ic: 'down', label: t('menu.download'), sub: t('menu.download_sub'), act: downloadProject },
      { ic: 'link', label: t('menu.share'), sub: t('menu.share_sub'), act: () => void shareLink() },
      { ic: 'gear', label: t('menu.settings'), sub: t('menu.settings_sub'), act: openProjectSettings },
      { sep: t('menu.g_live') },
      { ic: 'sliders', label: t('menu.stage'), sub: t('menu.stage_sub'), act: openStage },
      { ic: 'cues', label: t('menu.cues'), sub: t('menu.cues_sub'), act: () => toggleCues() },
      { ic: 'phone', label: t('menu.send'), sub: t('menu.send_sub'), act: () => openGuest() },
      // dar ekranda üst çubuktaki başa sar düğmesi gizlenir; menüden ulaşılır
      ...(innerWidth <= 400 ? [{ ic: 'restart' as const, label: t('html.restart'), act: restartTime }] : []),
      { sep: t('menu.g_help') },
      { ic: 'bulb', label: t('menu.tips'), act: () => ($('#tips').hidden = false) },
      { ic: 'info', label: t('menu.about'), sub: t('menu.about_sub'), act: () => openAbout() },
    ]);
  };
  const fi = $<HTMLInputElement>('#fImport');
  fi.onchange = () => {
    const f = fi.files?.[0];
    fi.value = '';
    if (!f) return;
    void f.text().then((txt) => {
      try {
        const g = JSON.parse(txt) as { nodes?: unknown; sid?: unknown; name?: unknown };
        if (!g || !Array.isArray(g.nodes)) throw new Error('not a project');
        select(null);
        // içe aktarılan dosya geçmişte yeni bir proje olur; adı yoksa dosya adı
        loadProject({
          ...g,
          sid: undefined,
          name: typeof g.name === 'string' ? g.name : f.name.replace(/\.json$/i, ''),
        });
        toast(t('toast.opened'), t('common.undo'), undo);
      } catch {
        toast(t('toast.not_project'));
      }
    });
  };
  $('#tipsX').onclick = () => {
    $('#tips').hidden = true;
    LS.set(KEYS.tips, '1');
  };
  $('#tipsL').onclick = () => {
    $('#tips').hidden = true;
    LS.set(KEYS.tips, '1');
    startTutorial('nasil');
  };

  addEventListener('keydown', (e) => {
    const tg = e.target as HTMLElement;
    const tag = tg.tagName;
    const typing =
      (tag === 'INPUT' && !['range', 'checkbox', 'color', 'button', 'file'].includes((tg as HTMLInputElement).type)) ||
      tag === 'TEXTAREA' ||
      tag === 'SELECT' ||
      tg.isContentEditable;
    if (e.key === 'Escape') {
      if (exportOpen() || galleryOpen() || learnOpen()) return;
      if (pickerOpen()) closePicker();
      else if (popOpen()) closePop();
      else if (tapConnecting()) endTap();
      else if (picking()) endPick();
      else if (starterOpen()) hideStarter();
      else if (stageOpen()) closeStage();
      else if (searchOpen()) closeSearch();
      else if (document.body.classList.contains('fs')) toggleFullscreen();
      return;
    }
    if (
      typing ||
      pickerOpen() ||
      exportOpen() ||
      galleryOpen() ||
      learnOpen() ||
      helpOpen() ||
      rtcOpen() ||
      searchOpen()
    )
      return;
    const mod = e.ctrlKey || e.metaKey;
    const k = e.key.toLowerCase();
    if (mod && k === 'z') {
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
    } else if (mod && k === 'y') {
      e.preventDefault();
      redo();
    } else if (mod && k === 'e') {
      e.preventDefault();
      openExport();
    } else if (mod && k === 'd') {
      e.preventDefault();
      if (S.sel) duplicate(S.sel);
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && S.sel) {
      e.preventDefault();
      deleteSelected(S.sel);
    } else if (e.key === 'Tab') {
      e.preventDefault();
      addModule();
    } else if (keyBound(e.key)) {
      // Klavye modülüne atanmış tuş: canlı gösteride oynatmayı bozmasın, yalnız modül kullanır
    } else if (e.key === ' ' && tag !== 'BUTTON') {
      e.preventDefault();
      togglePlay();
    } else if ((e.key === ',' || e.key === '.') && !mod) {
      e.preventDefault();
      stepFrame(e.key === '.' ? 1 : -1); // bir kare geri / ileri
    } else if ((e.key === '<' || e.key === '>') && !mod) {
      e.preventDefault();
      nudgeRate(e.key === '>' ? 1 : -1); // yavaşlat / hızlandır
    } else if (e.key === 'Home') {
      e.preventDefault();
      restartTime();
    } else if (k === 'f' && !mod) fit();
  });
}
