import { $, esc } from '../core/dom';
import { t } from '../core/i18n';
import { ui } from '../core/bus';
import { IC } from '../editor/icons';
import { encodeQR, qrSVG } from './qr-encode';
import { decodeQR } from './qr-decode';
import { CODE_PREFIX } from './rtc-sdp';
import { Link, rtcSupported, type LinkState } from './rtc-link';

/**
 * Cihaz eşleme penceresi. Ev sahibi (Uzak Görüntü modülü) teklif kodunu QR / bağlantı olarak gösterir ve
 * karşı cihazın cevap kodunu kamerayla okur ya da yapıştırılmasını bekler. Konuk (bağlantıyla açılan cihaz)
 * neyi göndereceğini seçer, cevap kodunu büyük bir QR olarak gösterir. QR okuma tarayıcının kendi
 * BarcodeDetector'ı varsa onunla, yoksa kendi çözücümüzle (qr-decode.ts) yapılır.
 */
let box: HTMLElement | null = null;
let stopScan: (() => void) | null = null;
let onClose: (() => void) | null = null;

export const rtcOpen = (): boolean => !!box && !box.hidden;

function ensure(): HTMLElement {
  if (box) return box;
  const el = document.createElement('div');
  el.id = 'rtc';
  el.hidden = true;
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.innerHTML = `<div class="galbox lrnbox rtcbox"><div class="galh"><b></b><button class="ib" type="button" data-act="close" aria-label="${esc(
    t('common.close'),
  )}">${IC.x}</button></div><div class="rtcbody"></div></div>`;
  document.body.appendChild(el);
  el.addEventListener('click', (e) => {
    const tg = e.target as HTMLElement;
    if (tg === el || tg.closest('[data-act="close"]')) closeRtc();
  });
  addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape' && rtcOpen()) {
        e.stopPropagation();
        closeRtc();
      }
    },
    true,
  );
  box = el;
  return el;
}

export function closeRtc(): void {
  stopScan?.();
  stopScan = null;
  if (box) box.hidden = true;
  const f = onClose;
  onClose = null;
  f?.();
}

export function show(title: string, html: string): HTMLElement {
  const el = ensure();
  const b = el.querySelector('.galh b');
  if (b) b.textContent = title;
  const body = el.querySelector<HTMLElement>('.rtcbody') as HTMLElement;
  body.innerHTML = html;
  el.hidden = false;
  return body;
}

export const qrHTML = (text: string, ecl: 'L' | 'M' = 'M'): string => {
  const q = encodeQR(text, ecl, 25);
  return q ? `<div class="rtcqr">${qrSVG(q, 6)}</div>` : '';
};

const stateText = (l: Link): string =>
  l.state === 'open'
    ? t('rtc.st_open', { name: l.peer || t('rtc.device') })
    : l.state === 'failed'
      ? t('rtc.st_failed')
      : l.state === 'closed'
        ? t('rtc.st_closed')
        : l.state === 'connecting'
          ? t('rtc.st_connecting')
          : t('rtc.st_waiting');

/* ---------- kamerayla QR okuma ---------- */

interface Detector {
  detect(src: CanvasImageSource): Promise<{ rawValue: string }[]>;
}

async function nativeDetector(): Promise<Detector | null> {
  const BD = (
    globalThis as unknown as {
      BarcodeDetector?: { new (o: unknown): Detector; getSupportedFormats?: () => Promise<string[]> };
    }
  ).BarcodeDetector;
  if (!BD) return null;
  try {
    const f = (await BD.getSupportedFormats?.()) ?? [];
    return f.includes('qr_code') ? new BD({ formats: ['qr_code'] }) : null;
  } catch {
    return null;
  }
}

/** Kamerayı açar, kare kare QR arar; onCode true dönünce durur. Durdurma işlevi döner. */
async function scan(host: HTMLElement, back: boolean, onCode: (s: string) => boolean): Promise<() => void> {
  const md = navigator.mediaDevices;
  if (!md?.getUserMedia) throw new Error('no-camera');
  const st = await md.getUserMedia({
    video: { facingMode: back ? 'environment' : 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
    audio: false,
  });
  const v = document.createElement('video');
  v.muted = true;
  v.playsInline = true;
  v.srcObject = st;
  host.replaceChildren(v);
  await v.play();
  const cv = document.createElement('canvas');
  const cx = cv.getContext('2d', { willReadFrequently: true });
  const det = await nativeDetector();
  let live = true;
  let tm = 0;
  const tick = async () => {
    if (!live) return;
    const w = v.videoWidth;
    const h = v.videoHeight;
    if (w && h && cx) {
      let text: string | null = null;
      if (det) {
        try {
          text = (await det.detect(v))[0]?.rawValue ?? null;
        } catch {
          text = null;
        }
      }
      if (!text) {
        const k = Math.min(1, 800 / w);
        cv.width = Math.round(w * k);
        cv.height = Math.round(h * k);
        cx.drawImage(v, 0, 0, cv.width, cv.height);
        text = decodeQR(cx.getImageData(0, 0, cv.width, cv.height));
      }
      if (text && live && onCode(text)) return stop();
    }
    if (live) tm = window.setTimeout(() => void tick(), 160);
  };
  const stop = () => {
    live = false;
    clearTimeout(tm);
    st.getTracks().forEach((tr) => tr.stop());
    v.srcObject = null;
  };
  void tick();
  return stop;
}

function startScan(host: HTMLElement, back: boolean, onCode: (s: string) => boolean): void {
  stopScan?.();
  stopScan = null;
  scan(host, back, onCode)
    .then((s) => {
      if (rtcOpen()) stopScan = s;
      else s();
    })
    .catch(() => {
      host.innerHTML = `<p class="rtcerr">${esc(t('rtc.cam_fail'))}</p>`;
    });
}

/* ---------- ev sahibi ---------- */

/** Uzak Görüntü modülünden: yeni bağlantı kurar; bağlanınca pencere kapanır. */
export async function openHostPair(link: Link, onDone: () => void): Promise<void> {
  if (!rtcSupported()) return ui.toast(t('rtc.unsupported'), null, null, 5000);
  const body = show(t('rtc.host_title'), `<p class="rtcmsg">${esc(t('rtc.preparing'))}</p>`);
  onClose = onDone;
  let offer: string;
  try {
    offer = await link.offer();
  } catch {
    body.innerHTML = `<p class="rtcerr">${esc(t('rtc.st_failed'))}</p>`;
    return;
  }
  const url = `${location.href.split('#')[0]}#rtc=${offer}`;
  body.innerHTML = `<div class="rtccols">
<section><h4><span class="rtcn">1</span>${esc(t('rtc.host_s1'))}</h4>${qrHTML(url, 'L')}
<p class="rtcnote">${esc(t('rtc.host_s1_note'))}</p>
<div class="rtcrow"><button class="chip" type="button" data-rtc="copy">${IC.copy} ${esc(t('rtc.copy_link'))}</button>${
    'share' in navigator ? `<button class="chip" type="button" data-rtc="share">${esc(t('rtc.share'))}</button>` : ''
  }</div></section>
<section><h4><span class="rtcn">2</span>${esc(t('rtc.host_s2'))}</h4>
<div class="rtccam"><button class="chip" type="button" data-rtc="scan">${IC.eye} ${esc(t('rtc.scan'))}</button></div>
<label class="rtcpaste"><span>${esc(t('rtc.paste'))}</span><textarea rows="2" spellcheck="false" autocapitalize="off" autocomplete="off" placeholder="${esc(CODE_PREFIX)}…"></textarea></label>
<p class="rtcst" aria-live="polite"></p></section></div>
<p class="rtcnote">${esc(t('rtc.lan_note'))}</p>`;
  const stEl = body.querySelector<HTMLElement>('.rtcst') as HTMLElement;
  const ta = body.querySelector('textarea') as HTMLTextAreaElement;
  const tryCode = (s: string): boolean => {
    const code = s.trim();
    if (!code.startsWith(CODE_PREFIX)) {
      stEl.textContent = t('rtc.not_answer');
      return false;
    }
    void link.accept(code).then((ok) => {
      stEl.textContent = ok ? t('rtc.st_connecting') : t('rtc.wrong_code');
    });
    return true;
  };
  ta.addEventListener('input', () => {
    if (ta.value.trim().length > 40) tryCode(ta.value);
  });
  body.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-rtc]');
    const act = b?.dataset.rtc;
    if (act === 'copy') void navigator.clipboard?.writeText(url).then(() => ui.toast(t('rtc.copied')));
    else if (act === 'share') void navigator.share?.({ url, title: 'ilmek' }).catch(() => undefined);
    else if (act === 'scan') startScan(body.querySelector('.rtccam') as HTMLElement, false, tryCode);
  });
  link.onState = (s: LinkState) => {
    stEl.textContent = stateText(link);
    stEl.classList.toggle('ok', s === 'open');
    stEl.classList.toggle('bad', s === 'failed');
    if (s === 'open') {
      stopScan?.();
      stopScan = null;
      setTimeout(() => {
        if (rtcOpen()) closeRtc();
      }, 900);
      ui.toast(t('rtc.st_open', { name: link.peer || t('rtc.device') }));
    }
    onDone();
  };
}

/* ---------- konuk ---------- */

let guest: Link | null = null;
let guestStream: MediaStream | null = null;
let guestKind = 'none';
let wake: { release(): Promise<void> } | null = null;

export const guestLink = (): Link | null => guest;

function stopGuestStream(): void {
  // ilmek çıkışı tuvalden yakalanır; onu durdurmak tuvali etkilemez
  guestStream?.getTracks().forEach((tr) => tr.stop());
  guestStream = null;
}

async function pickSource(kind: string): Promise<MediaStream | null> {
  stopGuestStream();
  guestKind = kind;
  if (kind === 'none') return null;
  if (kind === 'out') {
    const cv = $<HTMLCanvasElement>('#glc');
    guestStream = cv.captureStream ? cv.captureStream(30) : null;
    return guestStream;
  }
  const md = navigator.mediaDevices;
  if (!md?.getUserMedia) throw new Error('no-camera');
  guestStream = await md.getUserMedia({
    video: { facingMode: kind === 'front' ? 'user' : 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
    audio: false,
  });
  return guestStream;
}

const SOURCES = ['back', 'front', 'out', 'none'] as const;

function sourceChips(cur: string): string {
  return `<div class="rtcrow rtcsrc">${SOURCES.map(
    (k) =>
      `<button class="chip" type="button" data-src="${k}" aria-pressed="${cur === k}">${esc(t(`rtc.src_${k}`))}</button>`,
  ).join('')}</div>`;
}

async function keepAwake(on: boolean): Promise<void> {
  const nav = navigator as unknown as { wakeLock?: { request(k: 'screen'): Promise<{ release(): Promise<void> }> } };
  try {
    if (on && !wake && nav.wakeLock) wake = await nav.wakeLock.request('screen');
    if (!on && wake) {
      await wake.release();
      wake = null;
    }
  } catch {
    wake = null;
  }
}

/** Konuk penceresi: kod verildiyse doğrudan, yoksa kod okuma / yapıştırma ile başlar. */
export function openGuest(code?: string): void {
  if (!rtcSupported()) return ui.toast(t('rtc.unsupported'), null, null, 5000);
  if (guest && guest.state === 'open') return guestStatus();
  if (!code) {
    const body = show(
      t('rtc.guest_title'),
      `<p class="rtcmsg">${esc(t('rtc.guest_need_code'))}</p><div class="rtccam"><button class="chip" type="button" data-rtc="scan">${IC.eye} ${esc(
        t('rtc.scan'),
      )}</button></div><label class="rtcpaste"><span>${esc(t('rtc.paste_link'))}</span><textarea rows="2" spellcheck="false" autocapitalize="off" autocomplete="off"></textarea></label><p class="rtcst"></p>`,
    );
    const ta = body.querySelector('textarea') as HTMLTextAreaElement;
    const st = body.querySelector('.rtcst') as HTMLElement;
    const take = (s: string): boolean => {
      const m = /#rtc=([\w-]+)/.exec(s) ?? /^([\w-]{40,})$/.exec(s.trim());
      if (!m?.[1]) {
        st.textContent = t('rtc.not_offer');
        return false;
      }
      openGuest(m[1]);
      return true;
    };
    ta.addEventListener('input', () => {
      if (ta.value.trim().length > 40) take(ta.value);
    });
    body.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('[data-rtc="scan"]'))
        startScan(body.querySelector('.rtccam') as HTMLElement, true, take);
    });
    return;
  }
  stopScan?.();
  stopScan = null;
  guest?.close();
  const link = new Link('guest');
  guest = link;
  const body = show(
    t('rtc.guest_title'),
    `<h4>${esc(t('rtc.guest_s1'))}</h4>${sourceChips('')}<p class="rtcnote">${esc(t('rtc.guest_s1_note'))}</p>`,
  );
  body.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-src]');
    if (!b || guest !== link) return;
    const kind = b.dataset.src ?? 'none';
    void (async () => {
      let st: MediaStream | null;
      try {
        st = await pickSource(kind);
      } catch {
        ui.toast(t('rtc.cam_fail'), null, null, 4000);
        return;
      }
      body.querySelectorAll<HTMLElement>('[data-src]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      link.sendStream(st);
      if (link.state === 'idle') await guestAnswer(link, code, body);
    })();
  });
}

async function guestAnswer(link: Link, code: string, body: HTMLElement): Promise<void> {
  const wait = document.createElement('p');
  wait.className = 'rtcmsg';
  wait.textContent = t('rtc.preparing');
  body.appendChild(wait);
  let ans: string;
  try {
    ans = CODE_PREFIX + (await link.answer(code));
  } catch {
    wait.className = 'rtcerr';
    wait.textContent = t('rtc.bad_offer');
    return;
  }
  wait.remove();
  const sec = document.createElement('section');
  sec.innerHTML = `<h4>${esc(t('rtc.guest_s2'))}</h4>${qrHTML(ans, 'M')}<div class="rtcrow"><button class="chip" type="button" data-rtc="copy">${IC.copy} ${esc(
    t('rtc.copy_code'),
  )}</button></div><p class="rtcst" aria-live="polite">${esc(stateText(link))}</p>`;
  body.appendChild(sec);
  sec.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('[data-rtc="copy"]'))
      void navigator.clipboard?.writeText(ans).then(() => ui.toast(t('rtc.copied')));
  });
  sec.querySelector('.rtcqr')?.scrollIntoView({ block: 'center' });
  link.onState = (s) => {
    const el = sec.querySelector<HTMLElement>('.rtcst');
    if (el) el.textContent = stateText(link);
    if (s === 'open') {
      void keepAwake(true);
      ui.toast(t('rtc.st_open', { name: link.peer || t('rtc.device') }));
      if (rtcOpen()) guestStatus();
    } else if (s === 'closed' || s === 'failed') {
      void keepAwake(false);
      stopGuestStream();
      if (guest === link) guest = null;
      if (s === 'failed') ui.toast(t('rtc.st_failed'), null, null, 6000);
      else ui.toast(t('rtc.st_closed'));
    }
  };
}

/** Bağlıyken konuk durumu: kaynak değiştir, bağlantıyı kes. */
function guestStatus(): void {
  const link = guest;
  if (!link) return;
  const cur = guestStream ? guestKind : 'none';
  const body = show(
    t('rtc.guest_title'),
    `<p class="rtcst ok">${esc(stateText(link))}</p><h4>${esc(t('rtc.guest_s1'))}</h4>${sourceChips(cur)}<div class="rtcrow"><button class="chip" type="button" data-rtc="bye">${IC.x} ${esc(
      t('rtc.disconnect'),
    )}</button></div>`,
  );
  body.addEventListener('click', (e) => {
    const tg = e.target as HTMLElement;
    if (tg.closest('[data-rtc="bye"]')) {
      link.close();
      closeRtc();
      return;
    }
    const b = tg.closest<HTMLElement>('[data-src]');
    if (!b) return;
    void pickSource(b.dataset.src ?? 'none')
      .then((st) => {
        link.sendStream(st);
        body
          .querySelectorAll<HTMLElement>('[data-src]')
          .forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      })
      .catch(() => ui.toast(t('rtc.cam_fail'), null, null, 4000));
  });
}

/** Açılışta adres #rtc=… içeriyorsa konuk penceresini açar ve adresi temizler. */
export function rtcFromLink(): boolean {
  const m = /^#rtc=([\w-]+)$/.exec(location.hash);
  if (!m?.[1]) return false;
  history.replaceState(null, '', location.pathname + location.search);
  openGuest(m[1]);
  return true;
}
