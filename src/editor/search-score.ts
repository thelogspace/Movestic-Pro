/** Arama eşleştirme (saf; arayüze dokunmaz, test edilir). */

/** Türkçe harfleri sadeleştirir (arama "isik" ile "Işık"ı da bulur). */
export function fold(s: string): string {
  return s
    .toLocaleLowerCase('tr')
    .replace(/ı/g, 'i')
    .replace(/ş/g, 's')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
}

/** Eşleşme puanı: ad başı > kelime başı > ad içinde > açıklamada; eşleşmezse 0. Saf (test edilir). */
export function score(q: string, name: string, extra = ''): number {
  if (!q) return 0;
  const n = fold(name);
  const words = q.split(/\s+/).filter(Boolean);
  let s = 0;
  for (const w of words) {
    if (n.startsWith(w)) s += 4;
    else if (new RegExp(`(^|[\\s(/·-])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(n)) s += 3;
    else if (n.includes(w)) s += 2;
    else if (fold(extra).includes(w)) s += 0.6;
    else return 0;
  }
  return s;
}
