import { gl, EMPTY } from '../../core/gl/context';
import { progCustom, u1, u2, u3, u3v, ui, um4 } from '../../core/gl/program';
import { lookAt, mat4, orbitEye, perspective, type V3 } from '../../core/gl/mat4';
import type { Geo, Target } from '../../core/types';
import { edgeMesh, mesh } from './meshes';
import { MATERIALS_GLSL } from '../../shared/materials';
import { projMatrix, viewMatrix, type ProjCam } from '../mapping/calib';

const VS3 = `#version 300 es
layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in vec2 aT;
layout(location=3) in vec3 aB;layout(location=4) in vec3 aE;
uniform mat4 uP,uV,uM;out vec3 vN,vW,vB,vE;out vec2 vT;
void main(){vec4 w=uM*vec4(aP,1.);vW=w.xyz;vN=mat3(uM)*aN;vT=aT;vB=aB;vE=aE;gl_Position=uP*uV*w;}`;

/**
 * Gölgeleme (uMode) + 3B mapping efektleri (uFx). Efektler dünya konumu, yüz normali ve modelin boyutuyla (uR)
 * çalışır: gerçek nesnenin üstünde gezen çizgiler, dolma, ızgara, yüz yüz parlama, halkalar, akan gürültü,
 * keskin kenar çizgileri ve dönen ışık. uFxK gölgelemeyi karartır: 1'de yalnız efekt ışığı kalır (beyaz nesneye
 * yansıtırken en temiz görünüm).
 */
const FS3 = `#version 300 es
precision highp float;
in vec3 vN,vW,vB,vE;in vec2 vT;out vec4 o;
uniform vec3 uCol,uEye,uL,uLC,uBg,uFxC;uniform float uAmb,uMode,uFog,uRim,uHasT,uTwo,uMetal,uRough,uEnv,uMat,uKap;
uniform float uFx,uFxS,uFxW,uFxL,uFxG,uFxK,uFxA,uTime,uR;uniform vec2 uVp;uniform sampler2D tT;
${MATERIALS_GLSL}
float h3(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
  mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float axisC(){vec3 q=vW/uR*.5+.5;return uFxA<.5?q.y:uFxA<1.5?q.x:uFxA<2.5?q.z:length(vW)/uR;}
float fxMask(vec3 n){float t=uTime*uFxS,w=max(uFxW,.003),s=axisC();
 if(uFx<1.5){float d=fract(s-t*.25);return exp(-d/(w*2.))+exp(-(1.-d)/(w*.25));}
 if(uFx<2.5){float L=uFxL;return smoothstep(L+w*.2,L-w*.2,s)*.55+1.-smoothstep(0.,w*.4,abs(s-L));}
 if(uFx<3.5){vec3 g=abs(fract(vW/uFxG+.5)-.5)*uFxG,fw=fwidth(vW)+1e-4,lw=vec3(w*uFxG*.3);
  vec3 l=1.-smoothstep(lw,lw+fw*1.5,g);return max(max(l.x,l.y),l.z)*(.65+.35*sin(t*3.-length(vW)*3.));}
 if(uFx<4.5){vec3 fn=normalize(cross(dFdx(vW),dFdy(vW)));float id=h3(floor(fn*2.5+.25)); // .25 kayması: eksene paralel yüzlerde tam sayı sınırına düşmez
  return pow(max(0.,sin(t*2.+id*6.2832)),mix(2.,24.,1.-clamp(w*4.,0.,1.)));}
 if(uFx<5.5){float x=fract(length(vW)/uR*1.5-t*.4);return smoothstep(1.-w*3.,1.,x);}
 if(uFx<6.5){return smoothstep(.52,.58+w,vn(vW/max(uFxG,.05)*1.5+vec3(.2,.7,.3)*t));}
 if(uFx<7.5){vec3 fw=fwidth(vB)+1e-5;vec3 d=vB/fw+(1.-vE)*1e4;float m=min(min(d.x,d.y),d.z);
  float px=1.+w*30.;return 1.-smoothstep(px-1.,px+1.,m);}
 vec3 L=normalize(vec3(cos(t),.35*sin(t*.7),sin(t)));return pow(max(dot(n,L),0.),mix(1.,10.,1.-clamp(w*3.,0.,1.)))*1.3;}
vec3 tex(vec3 n){
 if(uKap<.5)return texture(tT,vT).rgb;
 if(uKap<1.5){vec3 q=vW/uR*.5+.5,b=pow(abs(n),vec3(4));b/=b.x+b.y+b.z;
  return texture(tT,q.zy).rgb*b.x+texture(tT,q.xz).rgb*b.y+texture(tT,q.xy).rgb*b.z;}
 return texture(tT,gl_FragCoord.xy/uVp).rgb;}
void main(){vec3 n=normalize(vN),v=normalize(uEye-vW),l=normalize(uL);if(uTwo>.5&&dot(n,v)<0.)n=-n;
 if(uMode>6.5){float d=length(uEye-vW),e=length(uEye);
  o=vec4(uMode<7.5?vec3(clamp(1.-(d-(e-uR))/(2.*uR),0.,1.)):uMode<8.5?clamp(vW/uR*.5+.5,0.,1.):vec3(vT,0),1.);return;}
 vec3 base=uCol;if(uHasT>.5)base*=tex(n);
 float d=max(dot(n,l),0.);vec3 hv=normalize(l+v);float sp=pow(max(dot(n,hv),0.),48.),fr=pow(1.-max(dot(n,v),0.),3.);vec3 c;
 if(uMode<.5)c=base*(uAmb+d*uLC)+sp*uLC*.5+fr*uRim*uLC*.6;
 else if(uMode<1.5){float q=d>.65?1.:d>.3?.62:.28;c=base*(uAmb*.4+q*uLC)+step(.55,sp)*uLC*.7;if(dot(n,v)<.28)c*=.12;}
 else if(uMode<2.5)c=n*.5+.5;
 else if(uMode<3.5){vec3 r=reflect(-v,n);vec3 env=mix(vec3(.05,.04,.07),uLC*.9,smoothstep(-.15,.6,r.y));env+=smoothstep(.92,1.,.5+.5*sin(r.x*5.+r.z*3.))*.5;c=env*mix(vec3(1),base,.65)+sp*uLC*1.2+fr*uRim*.4;}
 else if(uMode<4.5)c=base;
 else if(uMode<5.5)c=PBR(n,v,l,base,uMetal,uRough,uLC,uEnv)+base*uAmb*.3+fr*uRim*uLC*.3;
 else c=MAT(n,v,l,uMat,base,uLC)+fr*uRim*uLC*.3;
 if(uFx>.5)c=c*(1.-uFxK)+fxMask(n)*uFxC;
 c=mix(c,uBg,1.-exp(-length(uEye-vW)*uFog*.12));o=vec4(c,1.);}`;

export interface Cam {
  d: number;
  az: number;
  el: number;
  fov: number;
  /** verilirse yörünge yerine kalibre projektör kamerası */
  pc?: ProjCam | null;
}
export interface Fx {
  /** 0 yok, 1 tarama, 2 dolma, 3 ızgara, 4 yüz parlaması, 5 halkalar, 6 gürültü, 7 kenar çizgisi, 8 dönen ışık */
  kind: number;
  col: [number, number, number];
  speed: number;
  width: number;
  level: number;
  grid: number;
  dark: number;
  /** 0 Y, 1 X, 2 Z, 3 merkezden */
  axis: number;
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
  /** doku kaplama: 0 UV, 1 üç düzlemli, 2 ekrandan */
  kap?: number;
  /** Fiziksel (5): metalik, pürüzlülük, ortam yansıması; Materyal (6): kütüphane sırası */
  metal?: number;
  rough?: number;
  env?: number;
  mat?: number;
  fx?: Fx | null;
  time?: number;
}

export const FX_EDGE = 7;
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
  let eye: V3;
  let az = cam.az;
  if (cam.pc) {
    eye = [cam.pc.x, cam.pc.y, cam.pc.z];
    az = (cam.pc.yaw * Math.PI) / 180;
    um4(pg, 'uP', projMatrix(PM, cam.pc, tg.w / tg.h, 0.05, 300));
    um4(pg, 'uV', viewMatrix(VM, cam.pc));
  } else {
    eye = orbitEye(cam.az, cam.el, cam.d);
    um4(pg, 'uP', perspective(PM, cam.fov, tg.w / tg.h, 0.05, 300));
    um4(pg, 'uV', lookAt(VM, eye, [0, 0, 0], [0, 1, 0]));
  }
  u3v(pg, 'uEye', eye);
  const la = az + st.la;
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
  u1(pg, 'uKap', st.kap ?? 0);
  u2(pg, 'uVp', tg.w, tg.h);
  u1(pg, 'uTime', st.time ?? 0);
  u1(pg, 'uR', Math.max(0.05, ...geos.map((g) => g.R)));
  const fx = st.fx;
  u1(pg, 'uFx', fx?.kind ?? 0);
  if (fx) {
    u3v(pg, 'uFxC', fx.col);
    u1(pg, 'uFxS', fx.speed);
    u1(pg, 'uFxW', fx.width);
    u1(pg, 'uFxL', fx.level);
    u1(pg, 'uFxG', fx.grid);
    u1(pg, 'uFxK', fx.dark);
    u1(pg, 'uFxA', fx.axis);
  }
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, st.tex ?? EMPTY);
  ui(pg, 'tT', 0);
  const edges = fx?.kind === FX_EDGE;
  for (const g of geos) {
    const m = mesh(g.shape);
    const em = edges ? edgeMesh(g.shape) : null;
    gl.bindVertexArray(em ? em.vao : m.vao);
    if (!em) {
      // kenar verisi yok: çizgi çıkmasın
      gl.vertexAttrib3f(3, 1, 1, 1);
      gl.vertexAttrib3f(4, 0, 0, 0);
    }
    u1(pg, 'uTwo', g.shape === 5 ? 1 : 0);
    for (const it of g.inst) {
      um4(pg, 'uM', it.m);
      u3v(pg, 'uCol', it.c);
      if (em) gl.drawArrays(gl.TRIANGLES, 0, em.n);
      else gl.drawElements(gl.TRIANGLES, m.n, m.type, 0);
    }
  }
  gl.disable(gl.DEPTH_TEST);
  gl.bindVertexArray(null);
}
