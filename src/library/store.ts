/**
 * Proje geçmişi deposu: tarayıcının kendi IndexedDB'si (sunucu yok, veri cihazda kalır).
 * İki tablo: meta (liste için hafif bilgiler + küçük görsel) ve data (proje JSON'u; yalnız açılırken okunur).
 * IndexedDB yoksa (gizli sekme, kapalı depolama) her işlem sessizce boş döner.
 */
export interface ProjMeta {
  id: string;
  name: string;
  saved: boolean;
  created: number;
  updated: number;
  nodes: number;
  thumb: string;
}

const DB = 'ilmek-lib';
const META = 'meta';
const DATA = 'data';
let dbp: Promise<IDBDatabase | null> | null = null;

function open(): Promise<IDBDatabase | null> {
  dbp ??= new Promise((res) => {
    try {
      if (typeof indexedDB === 'undefined') return res(null);
      const rq = indexedDB.open(DB, 1);
      rq.onupgradeneeded = () => {
        const db = rq.result;
        if (!db.objectStoreNames.contains(META)) db.createObjectStore(META, { keyPath: 'id' });
        if (!db.objectStoreNames.contains(DATA)) db.createObjectStore(DATA, { keyPath: 'id' });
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

export const storeAvailable = async (): Promise<boolean> => !!(await open());

function done(tx: IDBTransaction): Promise<boolean> {
  return new Promise((res) => {
    tx.oncomplete = () => res(true);
    tx.onerror = () => res(false);
    tx.onabort = () => res(false);
  });
}

export async function listMeta(): Promise<ProjMeta[]> {
  const db = await open();
  if (!db) return [];
  return new Promise((res) => {
    try {
      const rq = db.transaction(META).objectStore(META).getAll();
      rq.onsuccess = () => res((rq.result as ProjMeta[]).sort((a, b) => b.updated - a.updated));
      rq.onerror = () => res([]);
    } catch {
      res([]);
    }
  });
}

export async function getData(id: string): Promise<string | null> {
  const db = await open();
  if (!db) return null;
  return new Promise((res) => {
    try {
      const rq = db.transaction(DATA).objectStore(DATA).get(id);
      rq.onsuccess = () => res((rq.result as { json?: string } | undefined)?.json ?? null);
      rq.onerror = () => res(null);
    } catch {
      res(null);
    }
  });
}

/** Meta ve (verilirse) proje verisini tek işlemde yazar. */
export async function put(meta: ProjMeta, json?: string): Promise<boolean> {
  const db = await open();
  if (!db) return false;
  try {
    const tx = db.transaction([META, DATA], 'readwrite');
    tx.objectStore(META).put(meta);
    if (json !== undefined) tx.objectStore(DATA).put({ id: meta.id, json });
    return await done(tx);
  } catch {
    return false; // kota dolu
  }
}

export async function remove(ids: string[]): Promise<void> {
  const db = await open();
  if (!db || !ids.length) return;
  try {
    const tx = db.transaction([META, DATA], 'readwrite');
    for (const id of ids) {
      tx.objectStore(META).delete(id);
      tx.objectStore(DATA).delete(id);
    }
    await done(tx);
  } catch {
    /* yok say */
  }
}
