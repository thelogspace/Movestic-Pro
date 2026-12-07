/**
 * Dosya deposu: modüllere yüklenen dosyalar (3B model, görsel, video, ses, LUT) tarayıcının IndexedDB'sinde
 * içerik özetiyle (SHA-256) saklanır; projede yalnızca bu özet tutulur. Proje yeniden açılınca dosya
 * depodan okunup modüle geri verilir. Veri cihazda kalır, sunucu yok.
 * Toplam boyut MAX_TOTAL'ı aşınca en uzun süredir kullanılmayanlar silinir (açık projenin dosyaları hariç).
 */
const DB = 'ilmek-assets';
const FILES = 'files';
export const MAX_FILE = 512 * 1024 * 1024;
const MAX_TOTAL = 1536 * 1024 * 1024;
export const ASSET_ID = /^[a-f0-9]{64}$/;

interface Rec {
  id: string;
  name: string;
  type: string;
  size: number;
  used: number;
  blob: Blob;
}

let dbp: Promise<IDBDatabase | null> | null = null;
function open(): Promise<IDBDatabase | null> {
  dbp ??= new Promise((res) => {
    try {
      if (typeof indexedDB === 'undefined') return res(null);
      const rq = indexedDB.open(DB, 1);
      rq.onupgradeneeded = () => {
        if (!rq.result.objectStoreNames.contains(FILES)) rq.result.createObjectStore(FILES, { keyPath: 'id' });
      };
      rq.onsuccess = () => res(rq.result);
      rq.onerror = () => res(null);
      rq.onblocked = () => res(null);
    } catch {
      res(null);
    }
  });
  return dbp;
}

const hex = (b: ArrayBuffer): string => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');

/** İçerik özeti (aynı dosya iki kez saklanmaz). */
export async function assetId(f: Blob): Promise<string | null> {
  try {
    if (!crypto?.subtle) return null;
    return hex(await crypto.subtle.digest('SHA-256', await f.arrayBuffer()));
  } catch {
    return null;
  }
}

function req<T>(r: IDBRequest<T>): Promise<T | null> {
  return new Promise((res) => {
    r.onsuccess = () => res(r.result);
    r.onerror = () => res(null);
  });
}

/** Dosyayı saklar; özetini döndürür (depo yoksa ya da dosya çok büyükse null). */
export async function storeAsset(f: File, keep: ReadonlySet<string> = new Set()): Promise<string | null> {
  if (f.size > MAX_FILE) return null;
  const db = await open();
  const id = db ? await assetId(f) : null;
  if (!db || !id) return null;
  try {
    const st = db.transaction(FILES, 'readwrite').objectStore(FILES);
    const old = await req(st.get(id) as IDBRequest<Rec | undefined>);
    const rec: Rec = old
      ? { ...old, used: Date.now() }
      : { id, name: f.name, type: f.type, size: f.size, used: Date.now(), blob: f };
    await req(db.transaction(FILES, 'readwrite').objectStore(FILES).put(rec));
    await prune(db, new Set([...keep, id]));
    return id;
  } catch {
    return null;
  }
}

/** Saklanan dosya (yoksa null); kullanım zamanı güncellenir. */
export async function loadAsset(id: string): Promise<File | null> {
  if (!ASSET_ID.test(id)) return null;
  const db = await open();
  if (!db) return null;
  try {
    const r = await req(db.transaction(FILES).objectStore(FILES).get(id) as IDBRequest<Rec | undefined>);
    if (!r) return null;
    void req(
      db
        .transaction(FILES, 'readwrite')
        .objectStore(FILES)
        .put({ ...r, used: Date.now() }),
    );
    return new File([r.blob], r.name, { type: r.type });
  } catch {
    return null;
  }
}

async function prune(db: IDBDatabase, keep: ReadonlySet<string>): Promise<void> {
  // yalnız üst bilgiler gerekir ama getAll blob'ları da getirir; blob'lar tembel okunur, bellek şişmez
  const all = (await req(db.transaction(FILES).objectStore(FILES).getAll() as IDBRequest<Rec[]>)) ?? [];
  let total = all.reduce((s, r) => s + r.size, 0);
  if (total <= MAX_TOTAL) return;
  const st = db.transaction(FILES, 'readwrite').objectStore(FILES);
  for (const r of all.sort((a, b) => a.used - b.used)) {
    if (total <= MAX_TOTAL) break;
    if (keep.has(r.id)) continue;
    st.delete(r.id);
    total -= r.size;
  }
}
