/**
 * Kare kare (çevrimdışı) çizimde zamana bağlı kaynaklar: videolar ve müzik.
 * Normalde kendi saatleriyle çalarlar; çevrimdışı çizimde duraklatılır ve her karede proje zamanına sarılırlar.
 */
export interface Clocked {
  /** Duraklat, başlangıç konumunu sakla; gerekiyorsa sesi çöz. */
  begin(): Promise<void>;
  /** Başlangıçtan bu yana geçen süreye sar. */
  seek(elapsed: number): Promise<void>;
  /** Normal çalmaya dön. */
  end(): void;
  /** Dışa aktarmaya eklenecek ses (çözülmüş) ve başlangıç saniyesi; yoksa null. */
  track?(): { buffer: AudioBuffer; t0: number } | null;
  /** Çözülebilir bir ses dosyası var mı (ayar penceresi için, eşzamanlı). */
  hasTrack?(): boolean;
}

const items = new Set<Clocked>();

export function addClocked(c: Clocked): () => void {
  items.add(c);
  return () => items.delete(c);
}

export async function clockBegin(): Promise<void> {
  await Promise.all([...items].map((c) => c.begin().catch(() => {})));
}

export async function clockSeek(elapsed: number): Promise<void> {
  await Promise.all([...items].map((c) => c.seek(elapsed).catch(() => {})));
}

export function clockEnd(): void {
  for (const c of items) {
    try {
      c.end();
    } catch {
      /* kaynak kapanmış */
    }
  }
}

export function clockTrack(): { buffer: AudioBuffer; t0: number } | null {
  for (const c of items) {
    const tr = c.track?.();
    if (tr) return tr;
  }
  return null;
}

export const clockHasTrack = (): boolean => [...items].some((c) => c.hasTrack?.() ?? false);
