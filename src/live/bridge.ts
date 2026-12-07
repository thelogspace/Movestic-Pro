/**
 * Yerel köprüyle konuşur (ilmek-kopru.mjs, aynı bilgisayarda Node ile çalışır). Tarayıcılar UDP
 * gönderemez; köprü WebSocket'ten gelen paketleri UDP'ye (OSC, Art-Net) aktarır, dinlediği kapıya gelen
 * UDP paketlerini de geri yollar. Yalnız bir modül istediğinde bağlanır; koparsa birkaç saniyede bir dener.
 *
 * İleti biçimi (JSON): gönder {"to":"ip:kapı","b":base64}, dinle {"listen":kapı},
 * gelen {"from":"ip:kapı","port":kapı,"b":base64}, selam {"hello":"ilmek-kopru","v":1}.
 */
import { ui } from '../core/bus';
import { t } from '../core/i18n';

export const BRIDGE_URL = 'ws://127.0.0.1:8090';
/** Sitede yayımlanan köprü betiği (public/ilmek-kopru.mjs). */
export const BRIDGE_FILE = 'ilmek-kopru.mjs';

type Listener = (port: number, data: Uint8Array, from: string) => void;
const st = {
  ws: null as WebSocket | null,
  ok: false,
  next: 0,
  listens: new Set<number>(),
  subs: new Set<Listener>(),
  sent: 0,
  fails: 0,
};

export const bridgeOk = (): boolean => st.ok;

function b64(u: Uint8Array): string {
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
}
function unb64(s: string): Uint8Array {
  const bin = atob(s);
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u;
}

/** Bağlı değilse bağlanmayı dener (başarısız denemeler arası 2 sn'den 10 sn'ye uzar). Modüller her karede çağırır. */
export function bridgeEnsure(): void {
  if (st.ws || typeof WebSocket === 'undefined') return;
  const now = performance.now();
  if (now < st.next) return;
  st.next = now + Math.min(10000, 2000 * (st.fails + 1));
  let ws: WebSocket;
  try {
    ws = new WebSocket(BRIDGE_URL);
  } catch {
    return;
  }
  st.ws = ws;
  ws.onopen = () => {
    st.ok = true;
    st.fails = 0;
    for (const p of st.listens) ws.send(JSON.stringify({ listen: p }));
    ui.toast(t('toast.bridge_on'), null, null, 2500);
    ui.renderPanel();
  };
  ws.onclose = () => {
    const was = st.ok;
    st.ws = null;
    st.ok = false;
    if (!was) st.fails++;
    if (was) {
      ui.toast(t('toast.bridge_off'), null, null, 4000);
      ui.renderPanel();
    }
  };
  ws.onerror = () => ws.close();
  ws.onmessage = (e) => {
    if (typeof e.data !== 'string') return;
    try {
      const m = JSON.parse(e.data) as { from?: string; port?: number; b?: string };
      if (typeof m.b !== 'string' || typeof m.port !== 'number') return;
      const d = unb64(m.b);
      for (const f of st.subs) f(m.port, d, String(m.from ?? ''));
    } catch {
      /* bozuk ileti */
    }
  };
}

/** UDP paketi gönderir (köprü hazır değilse düşer: canlı veride bekletmek anlamsız). */
export function bridgeSend(host: string, port: number, data: Uint8Array): void {
  bridgeEnsure();
  if (!st.ok || !st.ws) return;
  st.ws.send(JSON.stringify({ to: `${host}:${port}`, b: b64(data) }));
  st.sent++;
}

/** Köprüden bu UDP kapısını dinlemesini ister; gelen paketler aboneye gider. */
export function bridgeListen(port: number): void {
  bridgeEnsure();
  if (st.listens.has(port)) return;
  st.listens.add(port);
  if (st.ok && st.ws) st.ws.send(JSON.stringify({ listen: port }));
}

export function bridgeSubscribe(f: Listener): () => void {
  st.subs.add(f);
  return () => st.subs.delete(f);
}

/**
 * Chrome'un yerel ağ erişimi izni: https bir site bu bilgisayardaki bir uygulamaya (127.0.0.1) bağlanmadan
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

/** Köprü betiğini indirir ve nasıl çalıştırılacağını söyler (bağlıysa yalnız durumu bildirir). */
export function bridgeHelp(): void {
  st.next = 0; // düğmeye basınca hemen yeniden dene
  st.fails = 0;
  bridgeEnsure();
  if (st.ok) {
    ui.toast(t('toast.bridge_on'), null, null, 2500);
    return;
  }
  void localAccess().then((state) => {
    if (state === 'denied') ui.toast(t('toast.bridge_blocked'), null, null, 12000);
    else download();
  });
}

function download(): void {
  // telefon / tablet: Node çalıştıramaz; köprü ağdaki bir bilgisayarda olmalı
  if (matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches) {
    ui.toast(t('toast.bridge_mobile'), null, null, 9000);
    return;
  }
  const a = document.createElement('a');
  a.href = BRIDGE_FILE;
  a.download = BRIDGE_FILE;
  document.body.appendChild(a);
  a.click();
  a.remove();
  ui.toast(t('toast.bridge_help'), null, null, 12000);
}

/** "ip:kapı" ya da "ip" (varsayılan kapıyla). Geçersizse null. Saf fonksiyon. */
export function parseHost(s: string, defPort: number): { host: string; port: number } | null {
  const m = /^\s*([A-Za-z0-9.-]+)(?::(\d{1,5}))?\s*$/.exec(s);
  if (!m) return null;
  const port = m[2] ? Number(m[2]) : defPort;
  if (!(port > 0 && port < 65536)) return null;
  return { host: m[1] ?? '', port };
}
