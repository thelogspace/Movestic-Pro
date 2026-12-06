import type { NodeDef, Params, Runtime } from '../../core/types';
import { gl } from '../../core/gl/context';
import { prog, ui as uInt } from '../../core/gl/program';
import { setSampling } from '../../core/gl/target';
import { analyserOf, liveAnalyser, readFreq, readWave } from '../../core/audio-bus';
import { C, I, N, S } from '../../graph/params';
import { P, inSource, pass, tgt } from '../../graph/evaluate';
import { local } from '../../graph/local-state';

const BINS = 512;
interface SpecState {
  tex: WebGLTexture | null;
  data: Uint8Array<ArrayBuffer>;
  f: Float32Array;
  fb: Uint8Array<ArrayBuffer>;
  wb: Uint8Array<ArrayBuffer>;
}
const st = (rt: Runtime) =>
  local<SpecState>(rt, () => ({
    tex: null,
    data: new Uint8Array(BINS * 2),
    f: new Float32Array(BINS),
    fb: new Uint8Array(BINS),
    wb: new Uint8Array(1024),
  }));

const notWave = (p: Params) => Number(p.mod) !== 3;

/** Spektrum: çalan sesin frekanslarını çubuk, ayna, daire ya da dalga biçimi olarak çizer (Ses modülüyle). */
export const spectrum: NodeDef = {
  key: 'spektrum',
  cat: 'src',
  ab: 'Sp',
  isNew: true,
  ins: [I('num')],
  out: 'img',
  hint: 'hint.spectrum',
  ps: [
    S('mod', 4),
    N('adet', 8, 128, 48, 1, notWave),
    N('kaz', 0.2, 4, 1.4),
    N('yuk', 0.1, 1, 0.8),
    N('kal', 0.1, 1, 0.7, 0.01),
    N('yum', 0, 0.95, 0.6),
    C('c1', '#4fc1c9'),
    C('c2', '#ff7a59'),
  ],
  fs: `uniform sampler2D uSpec;uniform float u_mod,u_adet,u_kaz,u_yuk,u_kal;uniform vec3 u_c1,u_c2;
float F(float x){return texture(uSpec,vec2(exp2(mix(1.,8.6,x))/512.,.5)).r;}
float W(float x){return texture(uSpec,vec2(x,.5)).g;}
void main(){vec3 col=vec3(0);float a=0.;
 if(u_mod<1.5){float y=u_mod<.5?vUv.y:abs(vUv.y-.5)*2.;float b=floor(vUv.x*u_adet),fx=fract(vUv.x*u_adet);
  float v=clamp(F((b+.5)/u_adet)*u_kaz,0.,1.)*u_yuk;float on=step(abs(fx-.5),u_kal*.5)*step(y,v)*step(.001,v);
  col=mix(u_c1,u_c2,y/max(u_yuk,.01));a=on;}
 else if(u_mod<2.5){vec2 p=asp(vUv);float r=length(p),an=atan(p.y,p.x)/PI*.5+.5;float x=abs(an*2.-1.);
  float b=floor(x*u_adet),fx=fract(x*u_adet);float v=clamp(F((b+.5)/u_adet)*u_kaz,0.,1.);float r0=.16,r1=r0+v*.34*u_yuk;
  a=step(r0,r)*step(r,r1)*step(abs(fx-.5),u_kal*.5);a=max(a,smoothstep(.006,0.,abs(r-r0+.012)));col=mix(u_c1,u_c2,(r-r0)/(.34*u_yuk));}
 else{float w=(W(vUv.x)-.5)*u_kaz*u_yuk;float d=abs(vUv.y-.5-w);float th=.004+.012*u_kal;a=smoothstep(th,th*.3,d);
  col=mix(u_c1,u_c2,abs(w)*3.);a+=.25*smoothstep(th*6.,0.,d);}
 a=clamp(a,0.,1.);o=vec4(col*a,a);}`,
  run(n, rt) {
    const s = st(rt);
    const src = inSource(n, 0); // bağlı Ses modülü; bağlı değilse en son başlayan ses
    const an = src ? analyserOf(src) : liveAnalyser();
    const k = P(n, 'yum');
    if (an) {
      readFreq(an, s.fb);
      readWave(an, s.wb);
    } else {
      s.fb.fill(0);
      s.wb.fill(128);
    }
    for (let i = 0; i < BINS; i++) {
      const f = (s.f[i] = (s.f[i] ?? 0) * k + (s.fb[i] ?? 0) * (1 - k));
      s.data[i * 2] = f;
      s.data[i * 2 + 1] = s.wb[i * 2] ?? 128;
    }
    if (!s.tex) {
      s.tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, s.tex);
      setSampling(gl.LINEAR, gl.CLAMP_TO_EDGE);
    } else gl.bindTexture(gl.TEXTURE_2D, s.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, BINS, 1, 0, gl.RG, gl.UNSIGNED_BYTE, s.data);
    const tg = tgt(rt, 'o');
    const tex = s.tex;
    pass(prog('spektrum'), tg, n, [], (pg) => {
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      uInt(pg, 'uSpec', 3);
      gl.activeTexture(gl.TEXTURE0);
    });
    rt.out = tg.tex;
  },
  dispose(rt) {
    const s = st(rt);
    if (s.tex) gl.deleteTexture(s.tex);
    s.tex = null;
  },
};
