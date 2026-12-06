import { gl } from '../../core/gl/context';
import { progCustom, u1, u2, u3v, ui } from '../../core/gl/program';
import { blend } from '../../core/gl/target';
import type { Target } from '../../core/types';
import { GlyphAtlas } from './glyph-atlas';

/** Harf örneği başına float sayısı (5 × vec4). */
export const STRIDE = 20;

const VS = `#version 300 es
precision highp float;
layout(location=0) in vec2 aC;
layout(location=1) in vec4 iA; // merkez x,y (px, y aşağı), genişlik, yükseklik (px)
layout(location=2) in vec4 iB; // dönme z, x, y (rad), opaklık
layout(location=3) in vec4 iC; // atlas uv dikdörtgeni
layout(location=4) in vec4 iD; // renk rgb, bulanıklık
layout(location=5) in vec4 iE; // maske üst, maske alt (px), derinlik (px), sdf ölçeği (ekran px / atlas px)
uniform vec2 uRes,uShift;uniform float uPersp;
out vec2 vUv,vLoc,vMask;out vec4 vCol;out float vBlur,vY,vScale;
void main(){
 vec2 c=aC-.5;
 vec3 p=vec3(c.x*iA.z,c.y*iA.w,0.);
 float cx=cos(iB.y),sx=sin(iB.y);p=vec3(p.x,p.y*cx-p.z*sx,p.y*sx+p.z*cx);
 float cy=cos(iB.z),sy=sin(iB.z);p=vec3(p.x*cy+p.z*sy,p.y,-p.x*sy+p.z*cy);
 p.z+=iE.z;
 float f=uPersp/max(uPersp-p.z,1.);
 vec2 q=p.xy*f;
 float cz=cos(iB.x),sz=sin(iB.x);q=vec2(q.x*cz-q.y*sz,q.x*sz+q.y*cz);
 vec2 s=iA.xy+q+uShift;
 vY=s.y;vMask=iE.xy;vLoc=aC;
 vUv=mix(iC.xy,iC.zw,aC);
 vCol=vec4(iD.rgb,iB.w);vBlur=iD.w;vScale=iE.w*f;
 gl_Position=vec4(s.x/uRes.x*2.-1.,1.-s.y/uRes.y*2.,0.,1.);
}`;

const FS = `#version 300 es
precision highp float;
in vec2 vUv,vLoc,vMask;in vec4 vCol;in float vBlur,vY,vScale;out vec4 o;
uniform sampler2D uAtlas;
uniform float uEdge,uRadius,uOutline,uOnly,uGlow,uGrad,uShadow,uShadowA;
uniform vec3 uOutCol,uC2;
void main(){
 if(vMask.x<vMask.y&&(vY<vMask.x||vY>vMask.y))discard;
 float d=texture(uAtlas,vUv).r;
 // 1 sdf birimi = uRadius atlas px; kenar yumuşaklığı ekrandaki ~1 px
 float aa=clamp(.7/(uRadius*max(vScale,1e-3)),.002,.25);
 float w=aa+vBlur*.35+uShadow*.12;
 float fill=smoothstep(uEdge-w,uEdge+w,d);
 vec3 col=vCol.rgb;
 if(uGrad>.5)col=mix(uC2,col,vLoc.y);
 float a=fill;
 if(uOutline>0.){
  float oe=uEdge-uOutline;
  float oa=smoothstep(oe-w,oe+w,d);
  if(uOnly>.5){a=oa*(1.-smoothstep(uEdge-w,uEdge+w,d));col=uOutCol;}
  else{col=mix(uOutCol,col,fill);a=oa;}
 }
 if(uShadow>.5){o=vec4(0.,0.,0.,a*vCol.a*uShadowA);return;}
 vec4 r=vec4(col*a,a);
 if(uGlow>0.){float g=smoothstep(0.,uEdge,d);g=g*g*g*uGlow;r+=vec4(vCol.rgb*g,g*.6)*(1.-a);}
 o=r*vCol.a;
}`;

let vao: WebGLVertexArrayObject | null = null;
let inst: WebGLBuffer | null = null;
let cap = 0;

function setup(): void {
  vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const corners = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, corners);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  inst = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, inst);
  for (let i = 0; i < 5; i++) {
    gl.enableVertexAttribArray(1 + i);
    gl.vertexAttribPointer(1 + i, 4, gl.FLOAT, false, STRIDE * 4, i * 16);
    gl.vertexAttribDivisor(1 + i, 1);
  }
  gl.bindVertexArray(null);
}

export interface TextStyle {
  outline: number;
  only: boolean;
  outCol: [number, number, number];
  glow: number;
  grad: boolean;
  c2: [number, number, number];
  shadow: number;
  shadowOff: number;
}

/** Harf örneklerini hedefe çizer (önce gölge, sonra harfler). Hedef saydam temizlenir. */
export function drawGlyphs(tg: Target, atlas: GlyphAtlas, data: Float32Array, count: number, st: TextStyle): void {
  if (!vao) setup();
  gl.bindFramebuffer(gl.FRAMEBUFFER, tg.fb);
  gl.viewport(0, 0, tg.w, tg.h);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  if (!count) return;
  const tex = atlas.upload();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, inst);
  const bytes = count * STRIDE * 4;
  if (bytes > cap) {
    cap = Math.max(bytes, cap * 2, 4096);
    gl.bufferData(gl.ARRAY_BUFFER, cap, gl.DYNAMIC_DRAW);
  }
  gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, count * STRIDE);
  const pg = progCustom(
    '_text',
    () => VS,
    () => FS,
  );
  gl.useProgram(pg.p);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  ui(pg, 'uAtlas', 0);
  u2(pg, 'uRes', tg.w, tg.h);
  u1(pg, 'uPersp', tg.h * 1.6);
  u1(pg, 'uEdge', GlyphAtlas.EDGE);
  u1(pg, 'uRadius', GlyphAtlas.RADIUS);
  u1(pg, 'uOutline', st.outline);
  u1(pg, 'uOnly', st.only ? 1 : 0);
  u3v(pg, 'uOutCol', st.outCol);
  u1(pg, 'uGlow', st.glow);
  u1(pg, 'uGrad', st.grad ? 1 : 0);
  u3v(pg, 'uC2', st.c2);
  blend('normal');
  if (st.shadow > 0) {
    u1(pg, 'uShadow', 1);
    u1(pg, 'uShadowA', st.shadow);
    u2(pg, 'uShift', st.shadowOff, st.shadowOff);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
  }
  u1(pg, 'uShadow', 0);
  u2(pg, 'uShift', 0, 0);
  gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
  blend('off');
  gl.bindVertexArray(null);
}
