/** Çıkış penceresinde görüntü yerleşimi: 0 sığdır, 1 doldur, 2 uzat. */
export type Fit = 0 | 1 | 2;

/** Hedef çizim dikdörtgeni [x, y, w, h]. Saf fonksiyon. */
export function fitRect(sw: number, sh: number, dw: number, dh: number, fit: Fit): [number, number, number, number] {
  if (fit === 2 || sw <= 0 || sh <= 0) return [0, 0, dw, dh];
  const k = fit === 0 ? Math.min(dw / sw, dh / sh) : Math.max(dw / sw, dh / sh);
  const w = sw * k;
  const h = sh * k;
  return [(dw - w) / 2, (dh - h) / 2, w, h];
}
