import { t } from '../core/i18n';
import { toast } from '../editor/toast';

/** Dosyayı tarayıcı indirmesiyle kaydeder (dış servis yok). */
export function saveFile(name: string, blob: Blob): void {
  try {
    const a = document.createElement('a');
    const url = URL.createObjectURL(blob);
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(url);
      a.remove();
    }, 2000);
  } catch {
    toast(t('toast.save_fail'));
  }
}
