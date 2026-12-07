import { t } from '../core/i18n';
import { toast } from '../editor/toast';
import { commit } from '../graph/history';
import { restore, serialize } from '../graph/project';

/**
 * Bağlantıyla paylaşma: proje JSON'u tarayıcının kendi sıkıştırmasıyla (CompressionStream, deflate-raw)
 * küçültülür, base64url olarak adresin #p= kısmına yazılır. Sunucu yok: bağlantıyı açan kişi projeyi
 * doğrudan kendi tarayıcısında görür. Sıkıştırma yoksa sıkıştırılmamış #j= kullanılır.
 * Önceki projen kaybolmaz: bağlantı yüklenince geri al ile dönülebilir.
 */

/** Baytları base64url metne çevirir (= dolgusuz). Saf fonksiyon. */
export function toB64url(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
/** base64url → bayt. Saf fonksiyon. */
export function fromB64url(s: string): Uint8Array {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  const out = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i);
  return out;
}

async function pipe(data: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const res = new Response(new Blob([data]).stream().pipeThrough(stream));
  return new Uint8Array(await res.arrayBuffer());
}
const canZip = (): boolean => typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';

/** Projeyi bağlantı parçasına (#…) çevirir. */
export async function encodeProject(obj: unknown): Promise<string> {
  const raw = new TextEncoder().encode(JSON.stringify(obj));
  if (!canZip()) return 'j=' + toB64url(raw);
  return 'p=' + toB64url(await pipe(raw, new CompressionStream('deflate-raw')));
}

/** Bağlantı parçasından projeyi çözer; geçersizse null. */
export async function decodeProject(hash: string): Promise<unknown> {
  const h = hash.replace(/^#/, '');
  try {
    if (h.startsWith('j=')) return JSON.parse(new TextDecoder().decode(fromB64url(h.slice(2)))) as unknown;
    if (h.startsWith('p=') && canZip())
      return JSON.parse(
        new TextDecoder().decode(await pipe(fromB64url(h.slice(2)), new DecompressionStream('deflate-raw'))),
      ) as unknown;
  } catch {
    /* bozuk bağlantı */
  }
  return null;
}

/** Menüden: bağlantıyı oluşturur; telefonda paylaşım menüsü, değilse panoya kopyalar. */
export async function shareLink(): Promise<void> {
  const url = location.href.split('#')[0] + '#' + (await encodeProject(serialize()));
  const nav = navigator as Navigator & { share?: (d: { url: string; title?: string }) => Promise<void> };
  try {
    if (nav.share && matchMedia('(pointer: coarse)').matches) {
      await nav.share({ url, title: 'ilmek' });
      return;
    }
    await navigator.clipboard.writeText(url);
    toast(t('share.copied', { n: Math.round(url.length / 100) / 10 }), null, null, 4000);
  } catch {
    // pano izni yoksa bağlantıyı seçilebilir biçimde göster
    prompt(t('share.manual'), url);
  }
}

/** Açılışta adres bir proje taşıyorsa yükler (önceki proje geri al ile döner) ve adresi temizler. */
export async function loadFromLink(): Promise<boolean> {
  if (!/^#[pj]=/.test(location.hash)) return false;
  const g = await decodeProject(location.hash);
  history.replaceState(null, '', location.pathname + location.search);
  if (!g) {
    toast(t('share.bad'), null, null, 5000);
    return false;
  }
  restore({ ...(g as object), sid: undefined }, true); // paylaşılan proje bu cihazda yeni bir proje olur
  commit();
  toast(t('share.loaded'), null, null, 4000);
  return true;
}
