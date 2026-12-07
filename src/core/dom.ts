/** Seçiciyle eleman bulur; yoksa açık bir hata verir (sessiz null yerine). */
export function $<T extends Element = HTMLElement>(sel: string, root: ParentNode = document): T {
  const el = root.querySelector<T>(sel);
  if (!el) throw new Error(`Element not found: ${sel}`);
  return el;
}

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s: unknown): string => String(s).replace(/[&<>"']/g, (c) => ESC[c] ?? c);

/** null/undefined olmayan değeri garanti eder. */
export function must<T>(v: T | null | undefined, what: string): T {
  if (v === null || v === undefined) throw new Error(`Missing: ${what}`);
  return v;
}

export const COARSE = typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches;
export const isMobile = (): boolean => innerWidth < 900;
/** Yatay telefon: ayar sayfası alttan değil sağdan açılır (CSS'teki medya sorgusuyla aynı koşul). */
export const sideSheet = (): boolean => isMobile() && innerWidth > innerHeight && innerHeight <= 560;
/** Sağdan açılan sayfanın genişliği (CSS: min(380px, 52vw)). */
export const sideSheetW = (): number => Math.min(380, innerWidth * 0.52);

/**
 * Pencerenin ekranın görev çubuğu (Windows başlat çubuğu, macOS Dock) arkasında kalan alt kısmı, CSS piksel.
 * Pencere çalışma alanından taşınca (ör. uygulama olarak kurulu pencere aşağı kaydıysa) alttaki kartlar ve
 * düğmeler bu kadar yukarı alınır. Tam ekranda, telefonda ve ölçülemeyen durumlarda 0.
 */
export function hiddenBottom(): number {
  const sc = screen as Screen & { availTop?: number };
  if (typeof window === 'undefined' || !sc?.availHeight || innerWidth < 900) return 0;
  if (innerHeight >= sc.height - 1) return 0; // tam ekran: görev çubuğu görünmez
  const chrome = Math.max(0, outerHeight - innerHeight); // tarayıcı çubukları üstte varsayılır
  const bottom = screenY + chrome + innerHeight;
  const h = bottom - ((sc.availTop ?? 0) + sc.availHeight);
  return h > 0 && h < innerHeight / 3 ? Math.round(h) : 0;
}

/** --vb değişkenini günceller (pencere taşınınca olay gelmediği için ara ara da bakılır). */
export function watchHiddenBottom(): void {
  let last = -1;
  const upd = () => {
    const h = hiddenBottom();
    if (h === last) return;
    last = h;
    document.documentElement.style.setProperty('--vb', h + 'px');
  };
  upd();
  addEventListener('resize', upd);
  setInterval(upd, 1500);
}
