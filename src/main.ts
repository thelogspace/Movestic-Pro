import './styles/base.css';
import { initLibrary, markBaseline, noteSaved, setRecordGuard, setThumbSource } from './library/library';
import { startTutorial, tutorialOn } from './learn/tutor';
import './styles/layout.css';
import './styles/graph.css';
import './styles/side.css';
import './styles/overlay.css';
import './styles/learn.css';
import './styles/stage.css';

// Modül tanımlarını en başta kaydet (graph/defs.ts tablosunu doldurur).
import './graph/registry';
import { $, watchHiddenBottom } from './core/dom';
import { initI18n, setLang, t, translateDom } from './core/i18n';
import { ui } from './core/bus';
import { G, RT, S, invalidate } from './core/state';
import { KEYS, LS } from './core/storage';
import { createContext } from './core/gl/context';
import { applyRes, restore, serialize } from './graph/project';
import { commit, setSaveHook } from './graph/history';
import { addNode, connect, setGraphHook } from './graph/model';
import { syncAssets } from './library/asset-sync';
import { T } from './graph/defs';
import { IC } from './editor/icons';
import { toast } from './editor/toast';
import { initPopover } from './editor/popover';
import { initPicker, openPicker } from './editor/picker';
import { initInteraction } from './editor/interaction';
import { initPanel, onLanguage, renderPanel, select } from './editor/panel';
import {
  drawWires,
  fit,
  initNodeView,
  mount,
  refreshPorts,
  remountAll,
  setNodeError,
  unmount,
} from './editor/node-view';
import { initTopbar, updPlay, updUndo } from './editor/topbar';
import { initExport } from './export/export-dialog';
import { initGallery } from './templates/gallery';
import { initLearn } from './learn/learn';
import { initStarter, showStarter, syncStarter } from './learn/starter';
import { initStage, syncStage } from './live/stage';
import { initSearch } from './editor/search';
import { initAbout } from './about/about';
import { stepOnce } from './export/frames';
import { initCues } from './live/cues';
import { initTimeline } from './live/timeline';
import { loadFromLink } from './live/share-link';
import { rtcFromLink } from './net/rtc-ui';
import { bridgeFromLink } from './live/bridge';
import { decodeQR } from './net/qr-decode';
import { createFrom } from './editor/actions';
import { TEMPLATES, loadProject, loadTemplate } from './templates/templates';
import { initViewer, onResolution, requestThumb, updViewChip } from './viewer/viewer';
import { initLoop } from './app/loop';
import { outMenuFor } from './viewer/out-window';

function wireBus(): void {
  ui.renderPanel = () => {
    renderPanel();
    syncStage();
  };
  ui.select = select;
  ui.toast = toast;
  ui.mount = (id) => {
    mount(id);
    syncStarter();
  };
  ui.onBlank = showStarter;
  ui.startTut = (k) => startTutorial(k);
  ui.unmount = unmount;
  ui.remountAll = () => {
    remountAll();
    syncStage();
  };
  ui.refreshPorts = refreshPorts;
  ui.drawWires = drawWires;
  ui.setNodeError = setNodeError;
  ui.updUndo = updUndo;
  ui.updPlay = updPlay;
  ui.onResolution = onResolution;
  ui.fit = () => requestAnimationFrame(fit);
  ui.outMenu = (id) => void outMenuFor(id);
}

function noWebGL(): void {
  const m = $('#vmsg');
  m.hidden = false;
  m.textContent = t('viewer.no_webgl');
  $('#panel').innerHTML = `<p class="pdesc">${t('viewer.no_webgl')}</p>`;
}

function loadSaved(): unknown {
  const s = LS.get(KEYS.project);
  if (!s) return null;
  try {
    const g = JSON.parse(s) as { nodes?: unknown[] };
    return g && Array.isArray(g.nodes) && g.nodes.length ? g : null;
  } catch {
    return null;
  }
}

function start(): void {
  initI18n();
  translateDom();
  const glc = $<HTMLCanvasElement>('#glc');
  if (!createContext(glc)) return noWebGL();
  wireBus();
  glc.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    toast(t('toast.context_lost'), null, null, 10000);
  });

  initPopover();
  initNodeView();
  initPicker();
  initSearch();
  // Yerel AI eğitmeni: ai/ klasörü yalnız geliştiricinin bilgisayarında (depoya girmez). Klasör yoksa
  // (GitHub derlemesi, canlı site) bu satır hiçbir şey eklemez.
  for (const m of Object.values(import.meta.glob<{ initAI: () => void }>('../ai/app/index.ts', { eager: true })))
    m.initAI();
  initInteraction();
  initPanel();
  initExport();
  initGallery();
  initLearn();
  initStarter();
  initAbout();
  initCues();
  initStage();
  initTimeline();
  initViewer();
  initTopbar();
  onLanguage((code) => {
    setLang(code, true);
    translateDom();
    $('#fab').innerHTML = `${IC.plus}<span>${t('top.add')}</span>`;
    remountAll();
    renderPanel();
    updViewChip();
    invalidate();
  });

  applyRes();
  updViewChip();
  const saved = loadSaved();
  restore(saved ?? TEMPLATES[0]?.g() ?? { nodes: [], wires: [] }, true);
  if (!saved) markBaseline(); // ilk açılıştaki örnek sahne geçmişe ancak değişince girer
  setRecordGuard(() => !tutorialOn());
  setSaveHook(noteSaved);
  setGraphHook(syncAssets);
  syncAssets(); // açılışta yüklenen projenin dosyaları
  setThumbSource(requestThumb);
  void initLibrary();
  requestAnimationFrame(fit);
  commit();
  // paylaşılan bağlantı (#p=…): proje yüklenir, önceki proje geri al ile döner
  // cihaz eşleme bağlantısı (#rtc=…): bu cihaz görüntü gönderen taraf olur
  // köprü eşleme dönüşü (#kopru=…): ağdaki köprünün adresi bu cihazda saklanır
  const paired = rtcFromLink() || bridgeFromLink();
  void loadFromLink().then((ok) => {
    if (ok) requestAnimationFrame(fit);
    else if (!paired && !LS.get(KEYS.tips)) $('#tips').hidden = false;
  });
  addEventListener('hashchange', () => {
    if (rtcFromLink() || bridgeFromLink()) return;
    void loadFromLink().then((ok) => ok && requestAnimationFrame(fit));
  });

  // Yalnızca geliştirme / uçtan uca test derlemesinde test kancası.
  if (import.meta.env.DEV || import.meta.env.MODE === 'e2e') {
    (window as unknown as Record<string, unknown>).__ilmek = {
      G,
      T,
      RT,
      S,
      addNode,
      connect,
      commit,
      serialize,
      select,
      openPicker,
      createFrom,
      loadTemplate,
      loadProject,
      TEMPLATES,
      stepOnce,
      decodeQR,
    };
  }
  watchHiddenBottom();
  initLoop();
  registerOffline();
}

/** Çevrimdışı çalışma: yalnızca yayınlanmış (https) sürümde; dosyadan açılınca ve testte kaydedilmez. */
function registerOffline(): void {
  const secure = location.protocol === 'https:' || location.hostname === 'localhost';
  if (import.meta.env.MODE === 'e2e' || !secure || !('serviceWorker' in navigator)) return;
  addEventListener('load', () => void navigator.serviceWorker.register('./sw.js').catch(() => undefined));
}

start();
