/**
 * Eğitim güncelleme kuralı (testle zorlanır: tests/learn.test.ts).
 *
 * 1. Eğitimler son gözden geçirildiği sürüme ve modül sayısına bağlanır (TUTORIAL_REVIEW).
 * 2. Gözden geçirme gerekir:
 *    - ana sürüm değişince (2.x → 3.0),
 *    - aynı ana sürümde 10 küçük sürüm geçince (2.0 → 2.10),
 *    - modül sayısı gözden geçirmeden bu yana 10 ya da daha fazla değişince (eklenen / çıkarılan özellik).
 *    Gerekince test kırılır; eğitimler güncellenir, TUTORIAL_REVIEW yeni sürüme ve modül sayısına çekilir.
 * 3. Eğitim sayısı uygulama büyüdükçe artar: her 60 modül için 10 eğitim (10 → 20 → 30, en çok 30).
 * 4. Her eğitim yalnızca var olan modülleri kullanır ve iki dilde de adım sayısı kadar metni vardır (testle).
 */
export const TUTORIAL_REVIEW = { version: '2.13.0', modules: 84 } as const;

export type Ver = [major: number, minor: number, patch: number];

export function parseVer(v: string): Ver {
  const [a = 0, b = 0, c = 0] = v.split('.').map((x) => parseInt(x, 10) || 0);
  return [a, b, c];
}

export type ReviewReason = 'major' | 'minor10' | 'modules';

/** Gözden geçirme gerekiyorsa nedenini, gerekmiyorsa null döner. Saf fonksiyon. */
export function reviewDue(
  current: string,
  modules: number,
  review: { version: string; modules: number } = TUTORIAL_REVIEW,
): ReviewReason | null {
  const [ma, mi] = parseVer(current);
  const [ra, ri] = parseVer(review.version);
  if (ma !== ra) return 'major';
  if (mi - ri >= 10) return 'minor10';
  if (Math.abs(modules - review.modules) >= 10) return 'modules';
  return null;
}

/** Uygulamanın büyüklüğüne göre olması gereken en az eğitim sayısı: 10, 20 ya da 30. */
export function requiredTutorials(modules: number): number {
  return 10 * Math.min(3, Math.max(1, Math.ceil(modules / 60)));
}
