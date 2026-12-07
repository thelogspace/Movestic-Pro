/**
 * Yerel köprüyle konuşur (ilmek-kopru.mjs, aynı bilgisayarda Node ile çalışır). Tarayıcılar UDP
 * gönderemez; köprü WebSocket'ten gelen paketleri UDP'ye (OSC, Art-Net) aktarır, dinlediği kapıya gelen
 * UDP paketlerini de geri yollar. Yalnız bir modül istediğinde bağlanır; koparsa birkaç saniyede bir dener.
 *
 * Telefon / tablet: köprü bilgisayarda `--lan` ile çalışınca yerel ağda şifreli (wss) bir kapı da açar. Telefon
 * bilgisayardaki ilmek'in gösterdiği QR'ı okutur, köprünün sayfasında kendinden imzalı sertifikayı bir kez
 * onaylar ve `#kopru=ip:kapı~anahtar` bağlantısıyla ilmek'e döner; adres bu cihazda saklanır.
 *
 * İleti biçimi (JSON): gönder {"to":"ip:kapı","b":base64}, dinle {"listen":kapı},
 * gelen {"from":"ip:kapı","port":kapı,"b":base64}, selam {"hello":"ilmek-kopru","v":2,"lan":[eşleme adresleri]}.
 */
import { ui } from '../core/bus';
import { t } from '../core/i18n';

export const BRIDGE_URL = 'ws://127.0.0.1:8090';
const REMOTE_KEY = 'ilmek.kopru';

/** Ağdaki köprü: "ip:kapı" ve eşleme anahtarı. */
export interface RemoteBridge {
  h: string;
  k: string;
}

/** "#kopru=ip:kapı~anahtar" içeriğini çözer; geçersizse null. Saf fonksiyon (test edilir). */
export function parseKopru(s: string): RemoteBridge | null {
  const m = /^((?:\d{1,3}\.){3}\d{1,3}|[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*):(\d{1,5})~([0-9a-f]{32})$/.exec(s.trim());
  if (!m) return null;
  const port = Number(m[2]);
  if (!(port > 0 && port < 65536)) return null;
  return { h: `${m[1] ?? ''}:${port}`, k: m[3] ?? '' };
}

export function remoteBridge(): RemoteBridge | null {
  try {
    const v = JSON.parse(localStorage.getItem(REMOTE_KEY) ?? 'null') as RemoteBridge | null;
    return v && typeof v.h === 'string' && typeof v.k === 'string' ? parseKopru(`${v.h}~${v.k}`) : null;
  } catch {
    return null;
  }
}

/** Köprünün sertifika onay / eşleme sayfası. */
export const remotePage = (r: RemoteBridge): string => `https://${r.h}/?k=${r.k}`;

const bridgeUrl = (): string => {
  const r = remoteBridge();
  return r ? `wss://${r.h}/?k=${r.k}` : BRIDGE_URL;
};
/** Sitede yayımlanan köprü betiği (public/ilmek-kopru.mjs). */
export const BRIDGE_FILE = 'ilmek-kopru.mjs';

type Listener = (port: number, data: Uint8Array, from: string) => void;
const st = {
  ws: null as WebSocket | null,
  ok: false,
  next: 0,
  /** dinlenen kapılar: "kapı" ya da "kapı|grup" (sACN çoklu yayın) */
  listens: new Set<string>(),
  /** köprü sürümü (selamdan; 3: çoklu yayın) */
  ver: 0,
  subs: new Set<Listener>(),
  sent: 0,
  fails: 0,
  /** köprünün bildirdiği telefon eşleme adresleri (yalnız bu bilgisayardan bağlanınca) */
  lan: [] as string[],
};

export const bridgeOk = (): boolean => st.ok;
export const bridgeLan = (): string[] => st.lan;

/** Düğmeye basınca bekleme süresini atlayıp hemen yeniden dener. */
export function bridgeRetry(): void {
  st.next = 0;
  st.fails = 0;
  bridgeEnsure();
}

/** Bağlantıyı kapatıp hemen yeniden kurar (adres değişince). */
export function bridgeReset(): void {
  const ws = st.ws;
  st.ws = null;
  st.ok = false;
  st.lan = [];
  st.next = 0;
  st.fails = 0;
  if (ws) {
    ws.onclose = null;
    ws.close();
  }
  bridgeEnsure();
}

export function setRemoteBridge(r: RemoteBridge | null): void {
  try {
    if (r) localStorage.setItem(REMOTE_KEY, JSON.stringify(r));
    else localStorage.removeItem(REMOTE_KEY);
  } catch {
    /* depolama kapalı */
  }
  bridgeReset();
}

/** Adresteki "#kopru=…" (köprünün eşleme sayfasından dönüş): adres saklanır, bağlantı kurulur. */
export function bridgeFromLink(): boolean {
  const m = /^#kopru=(.+)$/.exec(location.hash);
  if (!m) return false;
  history.replaceState(null, '', location.pathname + location.search);
  const r = parseKopru(decodeURIComponent(m[1] ?? ''));
  if (!r) return false;
  setRemoteBridge(r);
  ui.toast(t('toast.bridge_paired', { h: r.h }), null, null, 5000);
  return true;
}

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
    ws = new WebSocket(bridgeUrl());
  } catch {
    return;
  }
  st.ws = ws;
  ws.onopen = () => {
    st.ok = true;
    st.fails = 0;
    for (const p of st.listens) ws.send(listenMsg(p));
    ui.toast(t('toast.bridge_on'), null, null, 2500);
    ui.renderPanel();
  };
  ws.onclose = () => {
    const was = st.ok;
    st.ws = null;
    st.ok = false;
    if (!was) st.fails++;
    // ağdaki köprüye hiç bağlanılamıyor: çoğunlukla sertifika bu cihazda henüz onaylanmamıştır
    const r = remoteBridge();
    if (!was && r && st.fails === 2)
      ui.toast(t('toast.bridge_cert'), t('kopru.open_cert'), () => open(remotePage(r), '_blank'), 12000);
    if (was) {
      ui.toast(t('toast.bridge_off'), null, null, 4000);
      ui.renderPanel();
    }
  };
  ws.onerror = () => ws.close();
  ws.onmessage = (e) => {
    if (typeof e.data !== 'string') return;
    try {
      const m = JSON.parse(e.data) as { from?: string; port?: number; b?: string; hello?: string; lan?: unknown };
      if (m.hello === 'ilmek-kopru') {
        st.ver = Number((m as { v?: unknown }).v) || 1;
        st.lan = Array.isArray(m.lan)
          ? m.lan.filter((u): u is string => typeof u === 'string' && /^https:\/\//.test(u))
          : [];
        return;
      }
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

const listenMsg = (key: string): string => {
  const [port, group] = key.split('|');
  return JSON.stringify(group ? { listen: Number(port), group } : { listen: Number(port) });
};

/** Köprüden bu UDP kapısını (ve verilirse çoklu yayın grubunu) dinlemesini ister; gelen paketler aboneye gider. */
export function bridgeListen(port: number, group?: string): void {
  bridgeEnsure();
  const key = group ? `${port}|${group}` : String(port);
  if (st.listens.has(key)) return;
  st.listens.add(key);
  if (st.ok && st.ws) st.ws.send(listenMsg(key));
}

/** Bağlı köprünün sürümü (bağlı değilse 0). */
export const bridgeVersion = (): number => (st.ok ? st.ver : 0);

export function bridgeSubscribe(f: Listener): () => void {
  st.subs.add(f);
  return () => st.subs.delete(f);
}

/** "ip:kapı" ya da "ip" (varsayılan kapıyla). Geçersizse null. Saf fonksiyon. */
export function parseHost(s: string, defPort: number): { host: string; port: number } | null {
  const m = /^\s*([A-Za-z0-9.-]+)(?::(\d{1,5}))?\s*$/.exec(s);
  if (!m) return null;
  const port = m[2] ? Number(m[2]) : defPort;
  if (!(port > 0 && port < 65536)) return null;
  return { host: m[1] ?? '', port };
}
