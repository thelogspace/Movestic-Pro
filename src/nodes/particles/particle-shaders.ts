import { NOISE3, RNG } from '../../core/gl/glsl-common';
import { SPRITE_FS, SPRITE_UNIFORMS, SPRITE_VS_MAIN } from '../../shared/sprites/sprite-glsl';

/**
 * Durum dokuları (MRT, ping-pong):
 *   A = konum xyz, yaş (sn)   B = hız xyz, ömür (sn; ≤0 ölü)   C = renk rgb (görüntü yayıcı), tohum
 * Doğum: halka tampon; [uSpawnStart, uSpawnStart+uSpawnCount) aralığındaki indeksler yeniden doğar.
 */
export const UPDATE_FS = `#version 300 es
precision highp float;precision highp int;precision highp sampler2D;
uniform sampler2D uA,uB,uC,uImg,uTgt;
uniform float uHasTgt,uTgtK,uTgtSize,uTgtTh,uTgtSwirl;
uniform int uS,uTotal,uSpawnStart,uSpawnCount;uniform uint uSeed;
uniform float uDt,uTime,uHasImg,uImgTh,uAspect;
uniform int uEmType,uDirType;
uniform vec3 uEmPos,uEmPrev,uDir,uGravity,uWind,uAttractPos;
uniform float uEmSize,uSpread,uSpeed,uSpeedRand,uLife,uLifeRand;
uniform float uDrag,uTurb,uTurbScale,uTurbSpeed,uVortex,uAttract,uFloor,uFloorY,uBounce;
layout(location=0) out vec4 oA;layout(location=1) out vec4 oB;layout(location=2) out vec4 oC;
${RNG}
${NOISE3}
vec3 randDir(inout uint s){float z=rnd(s)*2.-1.;float a=rnd(s)*6.2831853;float r=sqrt(max(1.-z*z,0.));return vec3(r*cos(a),r*sin(a),z);}
void main(){
 ivec2 ij=ivec2(gl_FragCoord.xy);int idx=ij.y*uS+ij.x;
 vec4 A=texelFetch(uA,ij,0),B=texelFetch(uB,ij,0),C=texelFetch(uC,ij,0);
 int rel=idx-uSpawnStart;if(rel<0)rel+=uTotal;
 if(rel<uSpawnCount){
  uint s=pcg(uint(idx)*1664525u^pcg(uSeed));
  vec3 center=mix(uEmPrev,uEmPos,rnd(s));
  vec3 off=vec3(0);vec3 col=vec3(1);bool img=false;
  if(uEmType==1){off=randDir(s)*pow(rnd(s),1./3.)*uEmSize;}
  else if(uEmType==2){off=(vec3(rnd(s),rnd(s),rnd(s))-.5)*2.*uEmSize;}
  else if(uEmType==3){float a=rnd(s)*6.2831853;off=vec3(cos(a),sin(a),0.)*uEmSize;}
  else if(uEmType==4){off=vec3((rnd(s)-.5)*2.*uEmSize,0.,0.);}
  else if(uEmType==5&&uHasImg>.5){
   vec2 uv=vec2(rnd(s),rnd(s));vec4 tc=texture(uImg,uv);
   for(int k=0;k<10;k++){if(tc.a*max(max(tc.r,tc.g),tc.b)/max(tc.a,1e-4)>uImgTh&&tc.a>.02)break;uv=vec2(rnd(s),rnd(s));tc=texture(uImg,uv);}
   off=vec3((uv.x-.5)*2.*uAspect,(uv.y-.5)*2.,(rnd(s)-.5)*.02)*uEmSize;col=tc.a>0.?tc.rgb/tc.a:vec3(0);img=true;
  }
  vec3 p=center+off;vec3 dir;
  if(uDirType==1){float ct=mix(1.,cos(uSpread),rnd(s));float st=sqrt(max(1.-ct*ct,0.));float ph=rnd(s)*6.2831853;
   vec3 t1=normalize(abs(uDir.y)<.99?cross(uDir,vec3(0,1,0)):cross(uDir,vec3(1,0,0)));vec3 t2=cross(uDir,t1);
   dir=uDir*ct+(t1*cos(ph)+t2*sin(ph))*st;}
  else if(uDirType==2){vec3 d=p-center;dir=length(d)>1e-4?normalize(d):randDir(s);}
  else if(uDirType==3){float a=rnd(s)*6.2831853;dir=vec3(cos(a),sin(a),0.);}
  else dir=randDir(s);
  float sp=uSpeed*max(1.+(rnd(s)-.5)*2.*uSpeedRand,0.);
  float life=max(uLife*(1.+(rnd(s)-.5)*2.*uLifeRand),.05);
  oA=vec4(p,0.);oB=vec4(dir*sp,life);oC=vec4(img?col:vec3(1),rnd(s));return;
 }
 if(B.w>0.&&A.w<B.w){
  vec3 p=A.xyz,v=B.xyz;float dt=uDt;
  v+=(uGravity+uWind)*dt;
  if(uTurb>0.)v+=curl3(p*uTurbScale+vec3(0.,0.,uTime*uTurbSpeed))*uTurb*dt;
  if(uVortex!=0.){vec3 r=p-uEmPos;v+=vec3(-r.y,r.x,0.)*uVortex*dt;}
  if(uAttract!=0.){vec3 d=uAttractPos-p;float l=length(d);v+=d/max(l,.05)*uAttract*dt/(1.+l*l);}
  if(uHasTgt>.5&&uTgtK>0.){
   // şekle çek: her parçacık tohumundan türetilen sabit bir hedef noktaya yaylanır
   uint s2=pcg(floatBitsToUint(C.w)^0x9e3779b9u);vec2 uv=vec2(rnd(s2),rnd(s2));vec4 tc=textureLod(uTgt,uv,0.);bool hit=false;
   for(int k=0;k<12;k++){if(tc.a>.02&&max(max(tc.r,tc.g),tc.b)>uTgtTh){hit=true;break;}uv=vec2(rnd(s2),rnd(s2));tc=textureLod(uTgt,uv,0.);}
   if(hit){vec3 tp=vec3((uv.x-.5)*2.*uAspect,(uv.y-.5)*2.,(rnd(s2)-.5)*.03)*uTgtSize;vec3 d=tp-p;
    v+=(d*uTgtK*8.+vec3(-d.y,d.x,0.)*uTgtSwirl*4.)*dt;v*=exp(-uTgtK*2.2*dt);}
  }
  v*=exp(-uDrag*dt);
  p+=v*dt;
  if(uFloor>.5&&p.y<uFloorY){p.y=uFloorY;v.y=-v.y*uBounce;v.xz*=.85;}
  A=vec4(p,A.w+dt);B.xyz=v;
 }
 oA=A;oB=B;oC=C;
}`;

/** Çizim: durum dokularından parçacık özellikleri. */
const GET = `
uniform highp sampler2D uA,uB,uC;uniform int uS;
uniform float uSize,uSizeRand,uOpacity;uniform int uSizeLife,uOpLife,uColMode;uniform vec3 uC1,uC2;uniform vec3 uPal[5];
vec3 pal(float x){x=clamp(x,0.,1.)*4.;int i=int(min(floor(x),3.));return mix(uPal[i],uPal[i+1],x-float(i));}
bool getParticle(int id,out vec3 pos,out vec3 vel,out vec3 col,out float size,out float alpha){
 ivec2 ij=ivec2(id%uS,id/uS);
 vec4 A=texelFetch(uA,ij,0),B=texelFetch(uB,ij,0),C=texelFetch(uC,ij,0);
 pos=A.xyz;vel=B.xyz;col=vec3(0);size=0.;alpha=0.;
 if(B.w<=0.||A.w>=B.w)return false;
 float t=A.w/B.w,r=C.a;
 size=uSize*max(1.+(fract(r*7.13)-.5)*2.*uSizeRand,.05);
 if(uSizeLife==1)size*=1.-t;else if(uSizeLife==2)size*=t;else if(uSizeLife==3)size*=sin(t*3.14159);else if(uSizeLife==4)size*=.55+.45*sin(t*28.+r*40.);
 alpha=uOpacity;
 if(uOpLife==1)alpha*=1.-t;else if(uOpLife==2)alpha*=smoothstep(0.,.15,t)*(1.-smoothstep(.55,1.,t));else if(uOpLife==3)alpha*=.25+.75*step(.5,fract(t*9.+r*3.));
 if(uColMode==0)col=uC1;else if(uColMode==1)col=mix(uC1,uC2,t);else if(uColMode==2)col=mix(uC1,uC2,fract(r*13.7));
 else if(uColMode==3)col=pal(.25+.75*fract(r*5.31));else if(uColMode==4)col=pal(.25+.75*t);else col=C.rgb;
 return true;}
`;

export const RENDER_VS = `#version 300 es
precision highp float;precision highp int;
${SPRITE_UNIFORMS}
${GET}
${SPRITE_VS_MAIN}`;

export const RENDER_FS = SPRITE_FS;
