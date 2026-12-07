import { gl, EMPTY } from '../../core/gl/context';
import { progCustom, u1, u2, u3, u3v, u4, ui, um4, type Program } from '../../core/gl/program';
import { lookAt, mat4, mul, orbitEye, ortho, perspective, type V3 } from '../../core/gl/mat4';
import { isMobile } from '../../core/dom';
import type { Deform, Geo, Target } from '../../core/types';
import { DENSE, edgeMesh, mesh } from './meshes';
import { MATERIALS_GLSL } from '../../shared/materials';
import { projMatrix, viewMatrix, type ProjCam } from '../mapping/calib';

/**
 * Bükücü: yerel uzayda biçim bozma. Sıra: patlatma (yüzler normalleri boyunca, kendi merkezlerine doğru
 * küçülerek) → şişirme + gürültü (köşe normali boyunca) → eksen boyunca burma → eğme. Yeni normal, iki teğet
 * yönde küçük adımla aynı dönüşümden bulunur. Gölge geçişi de aynı kodu kullanır.
 */
const DEF = `uniform vec4 uD1,uD2;uniform vec3 uD3;
vec3 dh3(vec3 p){p=fract(p*vec3(.1031,.103,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx)*2.-1.;}
float dg(vec3 i,vec3 f,vec3 o){return dot(dh3(i+o),f-o);}
float dn(vec3 p){vec3 i=floor(p),f=fract(p),u=f*f*(3.-2.*f);
return mix(mix(mix(dg(i,f,vec3(0)),dg(i,f,vec3(1,0,0)),u.x),mix(dg(i,f,vec3(0,1,0)),dg(i,f,vec3(1,1,0)),u.x),u.y),
mix(mix(dg(i,f,vec3(0,0,1)),dg(i,f,vec3(1,0,1)),u.x),mix(dg(i,f,vec3(0,1,1)),dg(i,f,vec3(1)),u.x),u.y),u.z);}
// eksen q.y'ye, eğme yönü q.x'e: X ve Y ekseninde eğme derinliğe (z) doğru, Z ekseninde x'e doğru
vec3 dA(vec3 p){return uD2.z<.5?p.zxy:uD2.z<1.5?p.zyx:p.xzy;}
vec3 dI(vec3 q){return uD2.z<.5?q.yzx:uD2.z<1.5?q.zyx:q.xzy;}
vec3 dS(vec3 p,vec3 n){
p+=n*(uD1.w+uD1.x*dn(p*uD1.y+vec3(uD1.z,uD1.z*.7,-uD1.z*.4)));
vec3 q=dA(p);float a=uD2.x*q.y,c=cos(a),s=sin(a);q.xz=vec2(c*q.x-s*q.z,s*q.x+c*q.z);
if(abs(uD2.y)>1e-4){float r=1./uD2.y,th=q.y*uD2.y;q=vec3(r-(r-q.x)*cos(th),(r-q.x)*sin(th),q.z);}
return dI(q);}
void deform(inout vec3 p,inout vec3 n,vec3 fc,vec3 fn){
if(uD3.z<.5)return;
if(uD3.x>0.&&dot(fn,fn)>.5){float h=fract(sin(dot(fc,vec3(12.9898,78.233,37.719)))*43758.5453);
p=fc+(p-fc)*(1.-uD3.y)+fn*uD3.x*(.35+h);}
vec3 t1=normalize(cross(n,abs(n.y)<.9?vec3(0,1,0):vec3(1,0,0))),t2=cross(n,t1);
const float e=.004;vec3 q0=dS(p,n),q1=dS(p+t1*e,n),q2=dS(p+t2*e,n);
vec3 m=cross(q1-q0,q2-q0);n=dot(m,m)>1e-14?normalize(m):n;p=q0;}`;

const VS3 = `#version 300 es
layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in vec2 aT;
layout(location=3) in vec3 aB;layout(location=4) in vec3 aE;layout(location=5) in vec3 aC;layout(location=6) in vec3 aF;
uniform mat4 uP,uV,uM;out vec3 vN,vW,vB,vE;out vec2 vT;
${DEF}
void main(){vec3 p=aP,n=aN;deform(p,n,aC,aF);vec4 w=uM*vec4(p,1.);vW=w.xyz;vN=mat3(uM)*n;vT=aT;vB=aB;vE=aE;gl_Position=uP*uV*w;}`;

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
uniform vec3 uL2,uLC2,uLP,uLC3;uniform float uLR,uGround,uGR,uBgA;uniform vec2 uGC;
uniform float uSh,uShK,uShS,uShT;uniform mat4 uLM;uniform highp sampler2DShadow tS;
${MATERIALS_GLSL}
/* gölge haritası: dönük Poisson diski + donanım karşılaştırması (yumuşak kenar) */
const vec2 PD[12]=vec2[12](vec2(-.326,-.406),vec2(-.840,-.074),vec2(-.696,.457),vec2(-.203,.621),vec2(.962,-.195),vec2(.473,-.480),
 vec2(.519,.767),vec2(.185,-.893),vec2(.507,.064),vec2(.896,.412),vec2(-.322,-.933),vec2(-.792,-.598));
float shadowV(vec3 n,vec3 l){if(uSh<.5)return 1.;
 vec4 p=uLM*vec4(vW+n*uR*.012,1.);vec3 q=p.xyz/p.w*.5+.5;
 if(q.x<0.||q.y<0.||q.x>1.||q.y>1.||q.z>1.)return 1.;
 float b=.0015+.004*(1.-max(dot(n,l),0.));float a=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)*6.2832;
 mat2 R=mat2(cos(a),sin(a),-sin(a),cos(a));float r=uShT*(1.+uShS*uShS*24.),s=0.;
 for(int i=0;i<12;i++)s+=texture(tS,vec3(q.xy+R*PD[i]*r,q.z-b));return s/12.;}
/* ek ışıkların yalnız doğrudan katkısı (ortam ve yansıma bir kez sayılır) */
vec3 PBRD(vec3 n,vec3 v,vec3 l,vec3 base,float metal,float rough,vec3 lc){
 float a=max(rough*rough,.002);vec3 h=normalize(l+v);float nl=max(dot(n,l),0.),nv=max(dot(n,v),.001),nh=max(dot(n,h),0.),vh=max(dot(v,h),0.);
 vec3 f0=mix(vec3(.04),base,metal);vec3 F=f0+(1.-f0)*pow(1.-vh,5.);
 float a2=a*a,dd=nh*nh*(a2-1.)+1.;float D=a2/(3.14159*dd*dd);float k=(rough+1.)*(rough+1.)/8.;
 float G=nl/(nl*(1.-k)+k)*nv/(nv*(1.-k)+k);vec3 spec=D*G*F/(4.*nl*nv+1e-4);
 return ((1.-F)*(1.-metal)*base/3.14159+spec)*lc*nl*3.;}
vec3 addL(vec3 n,vec3 v,vec3 l,vec3 lc,vec3 base,float md){
 float d=max(dot(n,l),0.);vec3 h=normalize(l+v);float nh=max(dot(n,h),0.);
 if(md<.5)return base*d*lc+pow(nh,48.)*lc*.5;
 if(md<1.5)return base*(d>.65?1.:d>.3?.62:d>.04?.28:0.)*lc;
 if(md<2.5||(md>3.5&&md<4.5))return vec3(0);
 if(md<3.5)return pow(nh,48.)*lc*1.2;
 if(md<5.5)return PBRD(n,v,l,base,uMetal,uRough,lc);
 return base*d*lc*.8+pow(nh,60.)*lc*.6;}
vec3 extra(vec3 n,vec3 v,vec3 base,float md){vec3 c=vec3(0);
 if(dot(uLC2,uLC2)>0.)c+=addL(n,v,normalize(uL2),uLC2,base,md);
 if(dot(uLC3,uLC3)>0.){vec3 d=uLP-vW;float r=length(d),x=r/max(uLR,1e-3);
  c+=addL(n,v,d/max(r,1e-4),uLC3*(1.-smoothstep(.6,1.,x))/(1.+x*x*4.),base,md);}
 return c;}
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
 float vis=shadowV(n,l),lit=mix(1.,vis,uShK);
 if(uGround>.5){float e=smoothstep(.45,1.,length(vW.xz-uGC)/uGR);
  if(uGround>1.5){float s=(1.-vis)*uShK*(1.-e);o=uBgA<.5?vec4(0,0,0,s):vec4(uBg*(1.-s),1.);return;}
  float dd=max(dot(n,l),0.);vec3 g=uCol*(uAmb+dd*uLC*lit)+extra(n,v,uCol,0.);
  g=mix(g,uBg,1.-exp(-length(uEye-vW)*uFog*.12));o=vec4(mix(g,uBg,e)*mix(1.,uBgA,e),mix(1.,uBgA,e));return;}
 if(uMode>6.5){float d=length(uEye-vW),e=length(uEye);
  o=vec4(uMode<7.5?vec3(clamp(1.-(d-(e-uR))/(2.*uR),0.,1.)):uMode<8.5?clamp(vW/uR*.5+.5,0.,1.):vec3(vT,0),1.);return;}
 vec3 base=uCol;if(uHasT>.5)base*=tex(n);vec3 LC=uLC*lit;
 float d=max(dot(n,l),0.);vec3 hv=normalize(l+v);float sp=pow(max(dot(n,hv),0.),48.),fr=pow(1.-max(dot(n,v),0.),3.);vec3 c;
 if(uMode<.5)c=base*(uAmb+d*LC)+sp*LC*.5+fr*uRim*uLC*.6;
 else if(uMode<1.5){float q=d>.65?1.:d>.3?.62:.28;c=base*(uAmb*.4+q*LC)+step(.55,sp)*LC*.7;if(dot(n,v)<.28)c*=.12;}
 else if(uMode<2.5)c=n*.5+.5;
 else if(uMode<3.5){vec3 r=reflect(-v,n);vec3 env=mix(vec3(.05,.04,.07),uLC*.9,smoothstep(-.15,.6,r.y));env+=smoothstep(.92,1.,.5+.5*sin(r.x*5.+r.z*3.))*.5;c=env*mix(vec3(1),base,.65)*mix(.55,1.,lit)+sp*LC*1.2+fr*uRim*.4;}
 else if(uMode<4.5)c=base*lit;
 else if(uMode<5.5)c=PBR(n,v,l,base,uMetal,uRough,LC,uEnv)+base*uAmb*.3+fr*uRim*uLC*.3;
 else c=MAT(n,v,l,uMat,base,LC)+fr*uRim*uLC*.3;
 c+=extra(n,v,base,uMode);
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
  /** anahtar ışığın yüksekliği (rad); yoksa ~41° */
  lel?: number;
  /** dolgu ışığı: kameraya göre açı, yükseklik (rad), renk × güç (siyah = kapalı) */
  fill?: { az: number; el: number; c: [number, number, number] } | null;
  /** nokta ışık: konum (model yarıçapı biriminde), renk × güç, menzil (yarıçap biriminde) */
  point?: { p: V3; c: [number, number, number]; range: number } | null;
  /** anahtar ışığın gölgesi: yumuşaklık 0–1, koyuluk 0–1 */
  shadow?: { soft: number; dark: number } | null;
  /** zemin: 1 düz zemin (renkli), 2 yalnız gölge (saydam arkaplanla birleştirmek için) */
  ground?: { mode: number; col: [number, number, number] } | null;
}

/* ---------- bükücü ---------- */
function setDef(pg: Program, d: Deform | null | undefined): void {
  u3v(pg, 'uD3', d ? [d.explode, d.shrink, 1] : [0, 0, 0]);
  if (!d) return;
  u4(pg, 'uD1', d.amp, d.freq, d.t, d.inflate);
  u4(pg, 'uD2', d.twist, d.bend, d.axis, 0);
}
/** Patlatma ve kenar efekti yüz başına veri ister: indissiz ağ (çok büyük modelde yok, o zaman indisli). */
function geoMesh(g: Geo, edges: boolean): { vao: WebGLVertexArrayObject; draw: () => void } {
  const flat = edges || (g.def?.explode ?? 0) > 0;
  const em = flat ? edgeMesh(g.shape) : null;
  if (em) return { vao: em.vao, draw: () => gl.drawArrays(gl.TRIANGLES, 0, em.n) };
  const m = mesh(g.shape);
  return { vao: m.vao, draw: () => gl.drawElements(gl.TRIANGLES, m.n, m.type, 0) };
}
/** İndisli ağda yüz başına öznitelik yok: sabit değerler (kenar çizilmez, patlatma uygulanmaz). */
function flatDefaults(): void {
  gl.vertexAttrib3f(3, 1, 1, 1);
  gl.vertexAttrib3f(4, 0, 0, 0);
  gl.vertexAttrib3f(5, 0, 0, 0);
  gl.vertexAttrib3f(6, 0, 0, 0);
}
/** Bükücünün yerel sınır kutusuna eklediği pay (kabaca: gürültü + şişirme + patlatma + eğme). */
function defPad(d: Deform | null | undefined, ext: number): number {
  if (!d) return 0;
  return (
    Math.abs(d.inflate) +
    Math.abs(d.amp) +
    d.explode * 1.4 +
    ext * Math.min(1, (Math.abs(d.bend) * ext) / 2) +
    (d.twist ? ext * 0.45 : 0)
  );
}

/* ---------- gölge haritası ---------- */
const SH_VS = `#version 300 es
layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=5) in vec3 aC;layout(location=6) in vec3 aF;
uniform mat4 uLM,uM;
${DEF}
void main(){vec3 p=aP,n=aN;deform(p,n,aC,aF);gl_Position=uLM*uM*vec4(p,1.);}`;
const SH_FS = `#version 300 es
precision mediump float;void main(){}`;
interface ShadowMap {
  fb: WebGLFramebuffer;
  tex: WebGLTexture;
  size: number;
}
let SHM: ShadowMap | null = null;
let SH_DUMMY: WebGLTexture | null = null;

function depthTex(size: number): WebGLTexture {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, size, size);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
  return tex;
}
/** Gölge kapalıyken de gölge örnekleyicisine geçerli bir derinlik dokusu bağlanır. */
function dummyShadow(): WebGLTexture {
  if (!SH_DUMMY) {
    SH_DUMMY = depthTex(1);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, SH_DUMMY, 0);
    gl.clearDepth(1);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(fb);
  }
  return SH_DUMMY;
}
function shadowMap(size: number): ShadowMap {
  if (SHM?.size === size) return SHM;
  if (SHM) {
    gl.deleteFramebuffer(SHM.fb);
    gl.deleteTexture(SHM.tex);
  }
  const tex = depthTex(size);
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0);
  gl.drawBuffers([gl.NONE]);
  gl.readBuffer(gl.NONE);
  SHM = { fb, tex, size };
  return SHM;
}

/* ---------- zemin ---------- */
let GROUND: WebGLVertexArrayObject | null = null;
function groundVao(): WebGLVertexArrayObject {
  if (GROUND) return GROUND;
  const vao = gl.createVertexArray();
  if (!vao) throw new Error('GPU memory');
  gl.bindVertexArray(vao);
  const data: [number[], number][] = [
    [[-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3],
    [[0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3],
    [[0, 0, 1, 0, 1, 1, 0, 1], 2],
  ];
  data.forEach(([arr, k], i) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, k, gl.FLOAT, false, 0, 0);
  });
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array([0, 2, 1, 0, 3, 2]), gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  GROUND = vao;
  return vao;
}
/** Sahnenin dünya sınır kutusu (kopyaların dönüşümüyle, sınır kutusu köşelerinden): [x0,y0,z0,x1,y1,z1]. */
function bounds(geos: Geo[]): number[] {
  const o = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (const g of geos) {
    const b0 = mesh(g.shape).bb;
    const pad = defPad(g.def, Math.max(b0[3] - b0[0], b0[4] - b0[1], b0[5] - b0[2]) / 2);
    const b = [b0[0] - pad, b0[1] - pad, b0[2] - pad, b0[3] + pad, b0[4] + pad, b0[5] + pad] as const;
    for (const it of g.inst) {
      const m = it.m;
      for (let c = 0; c < 8; c++) {
        const x = c & 1 ? b[3] : b[0];
        const y = c & 2 ? b[4] : b[1];
        const z = c & 4 ? b[5] : b[2];
        for (let k = 0; k < 3; k++) {
          const v = (m[k] ?? 0) * x + (m[4 + k] ?? 0) * y + (m[8 + k] ?? 0) * z + (m[12 + k] ?? 0);
          o[k] = Math.min(o[k] ?? v, v);
          o[k + 3] = Math.max(o[k + 3] ?? v, v);
        }
      }
    }
  }
  return o.every(Number.isFinite) ? o : [-1, -1, -1, 1, 1, 1];
}

const LV = mat4();
const LP = mat4();
const LM = mat4();
const GM = mat4();
/**
 * Anahtar ışıktan derinlik geçişi. Dik izdüşüm kutusu gölge düşürenleri (sahnenin sınır kutusu) kapsar;
 * zemindeki gölge, ışık doğrultusunda düşürenle aynı haritaya düştüğü için ayrıca yer gerekmez.
 */
function shadowPass(geos: Geo[], L: V3, bb: number[]): Float32Array {
  const sm = shadowMap(isMobile() ? 1024 : 2048);
  const C: V3 = [
    ((bb[0] ?? 0) + (bb[3] ?? 0)) / 2,
    ((bb[1] ?? 0) + (bb[4] ?? 0)) / 2,
    ((bb[2] ?? 0) + (bb[5] ?? 0)) / 2,
  ];
  const B = Math.max(
    0.05,
    Math.hypot((bb[3] ?? 0) - (bb[0] ?? 0), (bb[4] ?? 0) - (bb[1] ?? 0), (bb[5] ?? 0) - (bb[2] ?? 0)) * 0.55,
  );
  const eye: V3 = [C[0] + L[0] * B * 3, C[1] + L[1] * B * 3, C[2] + L[2] * B * 3];
  lookAt(LV, eye, C, Math.abs(L[1]) > 0.98 ? [0, 0, 1] : [0, 1, 0]);
  ortho(LP, -B, B, -B, B, B, B * 8);
  mul(LM, LP, LV);
  gl.bindFramebuffer(gl.FRAMEBUFFER, sm.fb);
  gl.viewport(0, 0, sm.size, sm.size);
  gl.clearDepth(1);
  gl.clear(gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.POLYGON_OFFSET_FILL);
  gl.polygonOffset(2, 4);
  const pg = progCustom(
    '_3dsh',
    () => SH_VS,
    () => SH_FS,
  );
  gl.useProgram(pg.p);
  um4(pg, 'uLM', LM);
  for (const g of geos) {
    const gm = geoMesh(g, false);
    gl.bindVertexArray(gm.vao);
    flatDefaults();
    setDef(pg, g.def);
    for (const it of g.inst) {
      um4(pg, 'uM', it.m);
      gm.draw();
    }
  }
  gl.disable(gl.POLYGON_OFFSET_FILL);
  gl.bindVertexArray(null);
  return LM;
}

export const FX_EDGE = 7;
const PM = mat4();
const VM = mat4();

/** Geometrileri ışıklı olarak hedefe çizer (derinlik testli). */
export function renderScene(tg: Target, geos: Geo[], cam: Cam, st: Look): void {
  const R = Math.max(0.05, ...geos.map((g) => g.R));
  const data = st.mode > 6.5; // veri haritalarında ışık, gölge ve zemin yok
  // anahtar ışığın yönü: kameraya göre açı + yükseklik
  const az0 = cam.pc ? (cam.pc.yaw * Math.PI) / 180 : cam.az;
  const la = az0 + st.la;
  const lel = st.lel ?? 0.7137;
  const L: V3 = [Math.sin(la) * Math.cos(lel), Math.sin(lel), Math.cos(la) * Math.cos(lel)];
  const shadow = !data && st.shadow && geos.length ? st.shadow : null;
  const bb = shadow || st.ground?.mode ? bounds(geos) : null;
  const lm = shadow && bb ? shadowPass(geos, L, bb) : null;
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
  u3v(pg, 'uL', L);
  u3v(pg, 'uLC', st.lc);
  const f = st.fill;
  if (f) {
    const a = az + f.az;
    u3(pg, 'uL2', Math.sin(a) * Math.cos(f.el), Math.sin(f.el), Math.cos(a) * Math.cos(f.el));
  }
  u3v(pg, 'uLC2', f ? f.c : [0, 0, 0]);
  const pt = st.point;
  u3v(pg, 'uLC3', pt ? pt.c : [0, 0, 0]);
  if (pt) {
    u3(pg, 'uLP', pt.p[0] * R, pt.p[1] * R, pt.p[2] * R);
    u1(pg, 'uLR', pt.range * R);
  }
  u1(pg, 'uSh', lm ? 1 : 0);
  if (lm && shadow) {
    um4(pg, 'uLM', lm);
    u1(pg, 'uShK', shadow.dark);
    u1(pg, 'uShS', shadow.soft);
    u1(pg, 'uShT', 1 / (SHM?.size ?? 2048));
  } else u1(pg, 'uShK', 0);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, lm && SHM ? SHM.tex : dummyShadow());
  ui(pg, 'tS', 1);
  u1(pg, 'uBgA', st.bgA);
  u1(pg, 'uGround', 0);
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
  u1(pg, 'uR', R);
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
  const gr = !data && st.ground && st.ground.mode > 0 && geos.length ? st.ground : null;
  if (gr) {
    // zemin: modelin altında geniş, kenarı arkaplana karışan düzlem (efektler ve doku uygulanmaz)
    const half = bb ? Math.hypot((bb[3] ?? 0) - (bb[0] ?? 0), (bb[5] ?? 0) - (bb[2] ?? 0)) / 2 : R;
    const GR = Math.max(R, half) * 4;
    GM.fill(0);
    GM[0] = GR;
    GM[5] = 1;
    GM[10] = GR;
    GM[13] = (bb?.[1] ?? -R) - R * 0.002;
    GM[12] = bb ? ((bb[0] ?? 0) + (bb[3] ?? 0)) / 2 : 0;
    GM[14] = bb ? ((bb[2] ?? 0) + (bb[5] ?? 0)) / 2 : 0;
    u2(pg, 'uGC', GM[12], GM[14]);
    GM[15] = 1;
    u1(pg, 'uGround', gr.mode);
    u1(pg, 'uGR', GR);
    u1(pg, 'uHasT', 0);
    u1(pg, 'uTwo', 1);
    u3v(pg, 'uCol', gr.col);
    um4(pg, 'uM', GM);
    gl.bindVertexArray(groundVao());
    flatDefaults();
    setDef(pg, null);
    gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
    u1(pg, 'uGround', 0);
    u1(pg, 'uHasT', st.tex ? 1 : 0);
  }
  const edges = fx?.kind === FX_EDGE;
  for (const g of geos) {
    const gm = geoMesh(g, edges);
    gl.bindVertexArray(gm.vao);
    // indisli ağda kenar verisi yok: çizgi çıkmasın (indissizde öznitelik dizileri bunları ezer)
    flatDefaults();
    setDef(pg, g.def);
    // patlatılan parçaların arkası görünür
    u1(pg, 'uTwo', g.shape === 5 || g.shape === DENSE + 5 || (g.def?.explode ?? 0) > 0 ? 1 : 0);
    for (const it of g.inst) {
      um4(pg, 'uM', it.m);
      u3v(pg, 'uCol', it.c);
      gm.draw();
    }
  }
  gl.disable(gl.DEPTH_TEST);
  gl.bindVertexArray(null);
}
