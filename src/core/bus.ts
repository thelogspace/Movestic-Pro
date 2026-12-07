/**
 * Çekirdek → arayüz çağrıları. Çekirdek arayüzü içe aktarmaz (bağımlılık tek yönlü kalır);
 * arayüz açılışta bu kancaları doldurur.
 */
export const ui = {
  renderPanel: (): void => {},
  select: (_id: string | null, _quiet?: boolean): void => {},
  toast: (_msg: string, _actionLabel?: string | null, _action?: (() => void) | null, _ms?: number): void => {},
  mount: (_id: string): void => {},
  unmount: (_id: string): void => {},
  remountAll: (): void => {},
  refreshPorts: (_id: string): void => {},
  drawWires: (): void => {},
  setNodeError: (_id: string, _msg: string | null): void => {},
  updUndo: (): void => {},
  /** oynat/durdur düğmesini durumla eşitle */
  updPlay: (): void => {},
  /** çıkış çözünürlüğü değişti (tuval + küçük önizlemeler) */
  onResolution: (): void => {},
  fit: (): void => {},
  /** bir Çıkış'ın ekrana gönderme menüsü (çoklu projektör) */
  outMenu: (_id: string): void => {},
  /** yeni boş proje açıldı (başlangıç kartı) */
  onBlank: (): void => {},
  /** eğitim başlat (boş durum kartlarındaki "Nasıl yapılır" düğmeleri) */
  startTut: (_key: string): void => {},
};
