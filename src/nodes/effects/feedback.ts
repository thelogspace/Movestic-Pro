import type { NodeDef } from '../../core/types';
import { prog } from '../../core/gl/program';
import { clearTarget } from '../../core/gl/target';
import { S as STATE } from '../../core/state';
import { ui } from '../../core/bus';
import { t } from '../../core/i18n';
import { A, IMG, N, S } from '../../graph/params';
import { inTex, pass, tgt } from '../../graph/evaluate';

export const feedback: NodeDef = {
  key: 'geribesleme',
  cat: 'fx',
  ab: 'Gb',
  ins: IMG,
  out: 'img',
  ps: [
    N('son', 0.5, 1, 0.93, 0.001),
    N('zoom', 0.9, 1.1, 1.01, 0.001),
    N('don', -5, 5, 0.4),
    N('kx', -0.02, 0.02, 0, 0.0005),
    N('ky', -0.02, 0.02, 0, 0.0005),
    N('ton', -10, 10, 1.5, 0.1),
    S('mod', 3),
    A('sifirla'),
  ],
  fs: `uniform float u_son,u_zoom,u_don,u_kx,u_ky,u_ton,u_mod;
void main(){vec2 uv=unasp(rot(asp(vUv),-radians(u_don))/u_zoom)-vec2(u_kx,u_ky);
 vec4 pr=texture(t1,uv)*inb(uv)*u_son;pr.rgb=max(hue(pr.rgb,radians(u_ton)),0.);vec4 c=texture(t0,vUv),r;
 if(u_mod<.5)r=pr+c;else if(u_mod<1.5)r=max(pr,c);else r=c+pr*(1.-c.a);o=clamp(r,0.,1.);}`,
  run(n, rt) {
    const a = tgt(rt, 'a');
    const b = tgt(rt, 'b');
    if (rt.s.reset) {
      rt.s.reset = false;
      clearTarget(a);
      clearTarget(b);
    }
    if (!STATE.playing && rt.out) return;
    const flip = !!rt.s.flip;
    const src = flip ? a : b;
    const dst = flip ? b : a;
    rt.s.flip = !flip;
    pass(prog('geribesleme'), dst, n, [inTex(n, 0), src.tex]);
    rt.out = dst.tex;
  },
  act(_n, rt) {
    rt.s.reset = true;
    ui.toast(t('toast.feedback_reset'));
  },
};
