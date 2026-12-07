import { esc } from '../core/dom';
import { t } from '../core/i18n';
import { ui } from '../core/bus';
import { closeRtc, qrHTML, show } from '../net/rtc-ui';
import { BRIDGE_FILE, bridgeLan, bridgeOk, bridgeRetry, remoteBridge, remotePage, setRemoteBridge } from './bridge';

/**
 * OSC / Art-Net modüllerindeki "Köprü" düğmesi. Bilgisayarda: köprü yoksa betiği indirir; bağlıysa ve köprü
 * `--lan` ile çalışıyorsa telefonu eşlemek için QR gösterir. Telefonda: eşlenmiş köprünün durumunu, sertifika
 * onay sayfasını ve "unut"u gösterir; eşlenmemişse ne yapılacağını söyler.
 */
const coarseOnly = (): boolean => matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;

/**
 * Chrome'un yerel ağ erişimi izni: https bir site bu bilgisayardaki ya da ağdaki bir uygulamaya bağlanmadan
 * önce tarayıcı kullanıcıya sorar. Reddedildiyse köprü çalışsa da bağlantı kurulamaz. İzni tanımayan
 * tarayıcılarda 'granted' sayılır.
 */
async function localAccess(): Promise<string> {
  if (location.hostname === 'localhost' || location.hostname === '127.0.0.1') return 'granted';
  for (const name of ['loopback-network', 'local-network-access']) {
    try {
      return (await navigator.permissions.query({ name } as unknown as PermissionDescriptor)).state;
    } catch {
      /* bu tarayıcıda böyle bir izin yok */
    }
  }
  return 'granted';
}

export function bridgeHelp(): void {
  bridgeRetry();
  if (remoteBridge()) return remoteDialog();
  if (bridgeOk()) {
    const lan = bridgeLan();
    if (lan.length) pairDialog(lan);
    else ui.toast(t('toast.bridge_lan_hint'), null, null, 9000);
    return;
  }
  void localAccess().then((state) => {
    if (state === 'denied') ui.toast(t('toast.bridge_blocked'), null, null, 12000);
    else if (coarseOnly()) ui.toast(t('toast.bridge_mobile'), null, null, 14000);
    else download();
  });
}

function download(): void {
  const a = document.createElement('a');
  a.href = BRIDGE_FILE;
  a.download = BRIDGE_FILE;
  document.body.appendChild(a);
  a.click();
  a.remove();
  ui.toast(t('toast.bridge_help'), null, null, 12000);
}

const steps = (keys: string[]): string => `<ol class="kpst">${keys.map((k) => `<li>${esc(t(k))}</li>`).join('')}</ol>`;

/** Bilgisayar: telefonun okutacağı QR (köprünün sertifika onay + eşleme sayfası). */
function pairDialog(links: string[]): void {
  const [first = '', ...rest] = links;
  show(
    t('kopru.pair_title'),
    `${qrHTML(first, 'L')}<p class="kpurl"><code>${esc(first.replace(/\?k=.*/, ''))}</code></p>${steps([
      'kopru.pair_s1',
      'kopru.pair_s2',
      'kopru.pair_s3',
    ])}${
      rest.length
        ? `<p class="kpnote">${esc(t('kopru.pair_other'))} ${rest.map((u) => `<code>${esc(u.replace(/\?k=.*/, ''))}</code>`).join(' ')}</p>`
        : ''
    }<p class="kpnote">${esc(t('kopru.pair_note'))}</p>`,
  );
}

/** Telefon: eşlenmiş köprünün durumu. */
function remoteDialog(): void {
  const r = remoteBridge();
  if (!r) return;
  const render = () => {
    const ok = bridgeOk();
    const body = show(
      t('kopru.remote_title'),
      `<p class="rtcst ${ok ? 'ok' : 'bad'}">${esc(t(ok ? 'kopru.remote_on' : 'kopru.remote_off', { h: r.h }))}</p>${
        ok ? '' : steps(['kopru.remote_s1', 'kopru.remote_s2'])
      }<div class="rtcrow">${
        ok ? '' : `<button class="chip pri" type="button" data-kp="cert">${esc(t('kopru.open_cert'))}</button>`
      }<button class="chip" type="button" data-kp="forget">${esc(t('kopru.forget'))}</button></div>`,
    );
    body.onclick = (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-kp]');
      if (!b) return;
      if (b.dataset.kp === 'cert') open(remotePage(r), '_blank');
      else {
        setRemoteBridge(null);
        closeRtc();
        ui.toast(t('toast.bridge_forgot'), null, null, 3000);
        ui.renderPanel();
      }
    };
  };
  render();
  // bağlantı birkaç saniyede kurulursa durum yenilenir
  setTimeout(() => {
    if (bridgeOk() && document.querySelector('#rtc:not([hidden]) [data-kp="cert"]')) render();
  }, 1500);
}
