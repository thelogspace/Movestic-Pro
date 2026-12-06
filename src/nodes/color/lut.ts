import type { NodeDef, Runtime } from '../../core/types';
import { gl } from '../../core/gl/context';
import { prog, u1, ui as uInt } from '../../core/gl/program';
import { invalidate } from '../../core/state';
import { ui } from '../../core/bus';
import { F, IMG, N, S } from '../../graph/params';
import { inTex, pass, sel, tgt } from '../../graph/evaluate';
import { local } from '../../graph/local-state';
import { parseCube } from './cube';

/** Hazır görünümler (kendi formüllerimiz) + son seçenek: yüklenen .cube dosyası. */
export const LOOKS = 8;

interface LutState {
  tex: WebGLTexture | null;
  size: number;
}
const st = (rt: Runtime) => local<LutState>(rt, () => ({ tex: null, size: 0 }));

/**
 * LUT / Film görünümü: hazır sinema görünümleri (turkuaz-turuncu, ağartma atlama, çapraz banyo, sepya, kara film…)
 * ya da kendi .cube renk tablon. Güç ile orijinale harmanlanır.
 */
export const lut: NodeDef = {
  key: 'lut',
  cat: 'col',
  ab: 'Lt',
  isNew: true,
  ins: IMG,
  out: 'img',
  ps: [S('gorunum', LOOKS + 1), F('dosya', '.cube,text/plain'), N('guc', 0, 1, 1)],
  fs: `uniform float u_gorunum,u_guc,uHasL,uLS;uniform highp sampler3D uL;
vec3 look(vec3 c,float m){float l=lum(c);
 if(m<.5){vec3 t=mix(vec3(.0,.36,.42),vec3(1.,.62,.3),smoothstep(.15,.85,l));return mix(c,t*(.35+l),.45)*1.05;}
 if(m<1.5){vec3 b=mix(c,vec3(l),.6);return clamp((b-.5)*1.45+.5,0.,1.);}
 if(m<2.5){return vec3(smoothstep(.05,.95,c.r),pow(c.g,.85)*1.04,c.b*.72+.1);}
 if(m<3.5){return vec3(l)*vec3(1.07,.86,.62)+vec3(.04,.02,0);}
 if(m<4.5){float k=smoothstep(.08,.92,l);return vec3(k*k*(3.-2.*k));}
 if(m<5.5){return mix(c,vec3(l*.6,l*.85,l*1.15)+vec3(0.,.02,.06),.55);}
 if(m<6.5){return mix(c,vec3(l*1.2,l*.85,l*.55)+vec3(.06,.02,0),.5)*1.04;}
 return mix(c,vec3(.55)+(c-.5)*.55,.65)+vec3(.03,.02,.05);}
void main(){vec4 c=texture(t0,vUv);vec3 r=c.a>0.?clamp(c.rgb/c.a,0.,1.):vec3(0);vec3 g;
 if(u_gorunum>${(LOOKS - 0.5).toFixed(1)}){if(uHasL<.5){o=c;return;}float s=uLS;g=texture(uL,(r*(s-1.)+.5)/s).rgb;}
 else g=look(r,u_gorunum);
 o=vec4(mix(r,clamp(g,0.,1.),u_guc)*c.a,c.a);}`,
  run(n, rt) {
    const s = st(rt);
    const tg = tgt(rt, 'o');
    pass(prog('lut'), tg, n, [inTex(n, 0)], (pg) => {
      gl.activeTexture(gl.TEXTURE4);
      gl.bindTexture(gl.TEXTURE_3D, s.tex);
      uInt(pg, 'uL', 4);
      u1(pg, 'uHasL', s.tex && sel(n, 'gorunum') === LOOKS ? 1 : 0);
      u1(pg, 'uLS', s.size || 2);
      gl.activeTexture(gl.TEXTURE0);
    });
    rt.out = tg.tex;
  },
  onFile(n, rt, f) {
    void f.text().then((txt) => {
      const s = st(rt);
      try {
        const c = parseCube(txt);
        if (!s.tex) s.tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_3D, s.tex);
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGB8, c.size, c.size, c.size, 0, gl.RGB, gl.UNSIGNED_BYTE, c.data);
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
        for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R])
          gl.texParameteri(gl.TEXTURE_3D, k, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.bindTexture(gl.TEXTURE_3D, null);
        s.size = c.size;
        rt.fname = c.title || f.name;
        n.p.gorunum = LOOKS;
        rt.err = null;
      } catch {
        rt.err = 'LUT (.cube)';
      }
      invalidate();
      ui.renderPanel();
    });
  },
  dispose(rt) {
    const s = st(rt);
    if (s.tex) gl.deleteTexture(s.tex);
    s.tex = null;
  },
};
