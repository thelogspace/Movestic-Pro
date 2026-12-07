import type { NodeDef } from '../../core/types';
import { ui } from '../../core/bus';
import { A, C, IMG } from '../../graph/params';

/**
 * Çıkış: önizlemenin, kaydın ve ekrana gönderilen görüntünün kaynağı. Birden çok Çıkış konabilir:
 * her biri ayrı bir pencereye / ekrana / projektöre gönderilir (Çıkış 1, Çıkış 2 … grafikteki sırayla).
 */
export const output: NodeDef = {
  key: 'cikis',
  cat: 'out',
  ab: 'Çk',
  ins: IMG,
  out: null,
  ps: [C('bg', '#000000'), A('gonder', undefined, 'screen')],
  fs: `uniform vec3 u_bg;void main(){vec4 c=texture(t0,vUv);o=vec4(c.rgb+u_bg*(1.-clamp(c.a,0.,1.)),1.);}`,
  act(n, _rt, key) {
    if (key === 'gonder') ui.outMenu(n.id);
  },
};
