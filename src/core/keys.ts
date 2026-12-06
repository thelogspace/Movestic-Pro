/**
 * Klavye durumu (Klavye modülü için). Yazı alanına yazarken tuşlar sayılmaz.
 * Dinleyici ilk kullanımda kurulur.
 */
const down = new Set<string>();
const presses = new Map<string, number>();
let ready = false;

/** Modül ayarındaki tuş adını karşılaştırılabilir hale getirir. Saf fonksiyon. */
export function normKey(k: string): string {
  const s = k.trim().toLocaleLowerCase('tr');
  if (s === 'space' || s === 'boşluk' || s === 'bosluk') return ' ';
  if (s.length > 1 && /^f\d+$|^arrow|^enter$|^shift$/.test(s)) return s;
  return k === ' ' ? ' ' : s.slice(0, 1);
}

const typing = (t: EventTarget | null): boolean => {
  const el = t as HTMLElement | null;
  if (!el?.tagName) return false;
  if (el.tagName === 'TEXTAREA' || el.isContentEditable) return true;
  return (
    el.tagName === 'INPUT' && !['range', 'checkbox', 'color', 'button', 'file'].includes((el as HTMLInputElement).type)
  );
};

function ensure(): void {
  if (ready || typeof window === 'undefined') return;
  ready = true;
  addEventListener('keydown', (e) => {
    if (typing(e.target) || e.ctrlKey || e.metaKey) return;
    const k = normKey(e.key);
    if (!down.has(k) && !e.repeat) presses.set(k, (presses.get(k) ?? 0) + 1);
    down.add(k);
  });
  addEventListener('keyup', (e) => down.delete(normKey(e.key)));
  addEventListener('blur', () => down.clear());
}

export function keyDown(k: string): boolean {
  ensure();
  return down.has(k);
}
/** Tuşa toplam kaç kez basıldı (aç-kapa ve tetik için). */
export function keyPresses(k: string): number {
  ensure();
  return presses.get(k) ?? 0;
}
