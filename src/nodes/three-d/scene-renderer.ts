import { gl, EMPTY } from '../../core/gl/context';
import { progCustom, u1, u3, u3v, ui, um4 } from '../../core/gl/program';
import { lookAt, mat4, orbitEye, perspective } from '../../core/gl/mat4';
import type { Geo, Target } from '../../core/types';
import { mesh } from './meshes';
import { MATERIALS_GLSL } from '../../shared/materials';

const VS3 = `#version 300 es
layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in vec2 aT;
uniform mat4 uP,uV,uM;out vec3 vN,vW;out vec2 vT;
void main(){vec4 w=uM*vec4(aP,1.);vW=w.xyz;vN=mat3(uM)*aN;vT=aT;gl_Position=uP*uV*w;}`;
const FS3 = `#version 300 es
precision highp float;
in vec3 vN,vW;in vec2 vT;out vec4 o;
uniform vec3 uCol,uEye,uL,uLC,uBg;uniform float uAmb,uMode,uFog,uRim,uHasT,uTwo,uMetal,uRough,uEnv,uMat;uniform sampler2D tT;
${MATERIALS_GLSL}
void main(){vec3 n=normalize(vN),v=normalize(uEye-vW),l=normalize(uL);if(uTwo>.5&&dot(n,v)<0.)n=-n;
 vec3 base=uCol;if(uHasT>.5)base*=texture(tT,vT).rgb;
 float d=max(dot(n,l),0.);vec3 hv=normalize(l+v);float sp=pow(max(dot(n,hv),0.),48.),fr=pow(1.-max(dot(n,v),0.),3.);vec3 c;
 if(uMode<.5)c=base*(uAmb+d*uLC)+sp*uLC*.5+fr*uRim*uLC*.6;
 else if(uMode<1.5){float q=d>.65?1.:d>.3?.62:.28;c=base*(uAmb*.4+q*uLC)+step(.55,sp)*uLC*.7;if(dot(n,v)<.28)c*=.12;}
 else if(uMode<2.5)c=n*.5+.5;
 else if(uMode<3.5){vec3 r=reflect(-v,n);vec3 env=mix(vec3(.05,.04,.07),uLC*.9,smoothstep(-.15,.6,r.y));env+=smoothstep(.92,1.,.5+.5*sin(r.x*5.+r.z*3.))*.5;c=env*mix(vec3(1),base,.65)+sp*uLC*1.2+fr*uRim*.4;}
 else if(uMode<4.5)c=base;
 else if(uMode<5.5)c=PBR(n,v,l,base,uMetal,uRough,uLC,uEnv)+base*uAmb*.3+fr*uRim*uLC*.3;
 else c=MAT(n,v,l,uMat,base,uLC)+fr*uRim*uLC*.3;
 c=mix(c,uBg,1.-exp(-length(uEye-vW)*uFog*.12));o=vec4(c,1.);}`;

export interface Cam {
  d: number;
  az: number;
  el: number;
  fov: number;
}
export interface Look {
  mode: number;
  bg: [number, number, number];
  bgA: number;
  lc: [number, number, number];
  amb: number;
  rim: number;
  fog: number;
  la: number;
  tex?: WebGLTexture | null;
  /** Fiziksel (5): metalik, pürüzlülük, ortam yansıması; Materyal (6): kütüphane sırası */
  metal?: number;
  rough?: number;
  env?: number;
  mat?: number;
}

const PM = mat4();
const VM = mat4();

/** Geometrileri ışıklı olarak hedefe çizer (derinlik testli). */
export function renderScene(tg: Target, geos: Geo[], cam: Cam, st: Look): void {
  gl.bindFramebuffer(gl.FRAMEBUFFER, tg.fb);
  gl.viewport(0, 0, tg.w, tg.h);
  const bg = st.bg;
  const ba = st.bgA;
  gl.clearColor(bg[0] * ba, bg[1] * ba, bg[2] * ba, ba);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.DEPTH_TEST);
  const pg = progCustom(
    '_3d',
    () => VS3,
    () => FS3,
  );
  gl.useProgram(pg.p);
  const eye = orbitEye(cam.az, cam.el, cam.d);
  um4(pg, 'uP', perspective(PM, cam.fov, tg.w / tg.h, 0.05, 300));
  um4(pg, 'uV', lookAt(VM, eye, [0, 0, 0], [0, 1, 0]));
  u3v(pg, 'uEye', eye);
  const la = cam.az + st.la;
  u3(pg, 'uL', Math.sin(la) * 0.75, 0.65, Math.cos(la) * 0.75);
  u3v(pg, 'uLC', st.lc);
  u3v(pg, 'uBg', bg);
  u1(pg, 'uAmb', st.amb);
  u1(pg, 'uMode', st.mode);
  u1(pg, 'uFog', st.fog);
  u1(pg, 'uRim', st.rim);
  u1(pg, 'uMetal', st.metal ?? 0);
  u1(pg, 'uRough', st.rough ?? 0.4);
  u1(pg, 'uEnv', st.env ?? 1);
  u1(pg, 'uMat', st.mat ?? 0);
  u1(pg, 'uHasT', st.tex ? 1 : 0);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, st.tex ?? EMPTY);
  ui(pg, 'tT', 0);
  for (const g of geos) {
    const m = mesh(g.shape);
    gl.bindVertexArray(m.vao);
    u1(pg, 'uTwo', g.shape === 5 ? 1 : 0);
    for (const it of g.inst) {
      um4(pg, 'uM', it.m);
      u3v(pg, 'uCol', it.c);
      gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0);
    }
  }
  gl.disable(gl.DEPTH_TEST);
  gl.bindVertexArray(null);
}
