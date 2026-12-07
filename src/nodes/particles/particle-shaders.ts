import { NOISE3, RNG } from '../../core/gl/glsl-common';
import { PROJECT, SPRITE_FS, SPRITE_UNIFORMS, SPRITE_VS_MAIN } from '../../shared/sprites/sprite-glsl';

/**
 * Durum dokuları (MRT, ping-pong):
 *   A = konum xyz, yaş (sn)   B = hız xyz, ömür (sn; ≤0 ölü)   C = renk rgb (görüntü yayıcı), tohum
 * Doğum: halka tampon; [uSpawnStart, uSpawnStart+uSpawnCount) aralığındaki indeksler yeniden doğar.
 */
const HEAD = `#version 300 es
precision highp float;precision highp int;precision highp sampler2D;`;

/** Ana ve alt parçacıkların ortak kuvvetleri. */
const PHYS = `
uniform float uDt,uTime;
uniform vec3 uEmPos,uGravity,uWind,uAttractPos;
uniform float uDrag,uTurb,uTurbScale,uTurbSpeed,uVortex,uAttract,uFloor,uFloorY,uBounce;
uniform vec3 uSphPos,uWallB;uniform float uSph,uSphR,uBuoy,uFlow,uFlowV;
${RNG}
${NOISE3}
vec3 randDir(inout uint s){float z=rnd(s)*2.-1.;float a=rnd(s)*6.2831853;float r=sqrt(max(1.-z*z,0.));return vec3(r*cos(a),r*sin(a),z);}
// age: 0 (yeni doğmuş) … 1 (ömrünün sonu)
void forces(vec3 p,inout vec3 v,float dt,float age){
 v+=(uGravity+uWind)*dt;
 // kaldırma: sıcak gaz gibi genç parçacıklar yükselir, soğudukça etkisi azalır
 if(uBuoy!=0.)v.y+=uBuoy*(1.-age)*dt;
 if(uTurb>0.||uFlow>0.){vec3 cf=curl3(p*uTurbScale+vec3(0.,0.,uTime*uTurbSpeed));
  if(uTurb>0.)v+=cf*uTurb*dt;
  // akışkan görünüm: hız, akış alanına (kıvrımlı, sıkıştırılamaz) yumuşakça uyar; parçacıklar duman / su gibi şeritler oluşturur
  if(uFlow>0.)v=mix(v,cf*uFlowV+uWind,1.-exp(-uFlow*dt));}
 if(uVortex!=0.){vec3 r=p-uEmPos;v+=vec3(-r.y,r.x,0.)*uVortex*dt;}
 if(uAttract!=0.){vec3 d=uAttractPos-p;float l=length(d);v+=d/max(l,.05)*uAttract*dt/(1.+l*l);}
 // küresel alan: yarıçap içindeki parçacıkları dışarı iter (eksi: içe çeker), merkeze yaklaştıkça güçlü
 if(uSph!=0.){vec3 d=p-uSphPos;float l=length(d);if(l<uSphR&&l>1e-4)v+=d/l*uSph*(1.-l/uSphR)*8.*dt;}
}
void integrate(inout vec3 p,inout vec3 v,float dt){
 v*=exp(-uDrag*dt);
 p+=v*dt;
 if(uFloor>.5&&p.y<uFloorY){p.y=uFloorY;v.y=-v.y*uBounce;v.xz*=.85;}
 // duvarlar: kutu içinde sekme (uWallB = yarı boyutlar; 0 ise kapalı)
 if(uWallB.x>0.){vec3 o=abs(p)-uWallB;
  if(o.x>0.){p.x=sign(p.x)*uWallB.x;v.x=-v.x*uBounce;}
  if(o.y>0.){p.y=sign(p.y)*uWallB.y;v.y=-v.y*uBounce;}
  if(o.z>0.){p.z=sign(p.z)*uWallB.z;v.z=-v.z*uBounce;}}
}
layout(location=0) out vec4 oA;layout(location=1) out vec4 oB;layout(location=2) out vec4 oC;
`;

/** Sürü ızgarası: dünya kutusu ±2.4, 24³ hücre, 6×4 dilimli 144×96 doku. */
const FLOCK_CELL = `
ivec2 fcellIx(vec3 p){vec3 g=clamp((p/4.8+.5)*24.,0.,23.999);ivec3 c=ivec3(g);return ivec2(c.z%6*24+c.x,c.z/6*24+c.y);}
vec4 fcell(sampler2D t,vec3 p){return texelFetch(t,fcellIx(p),0);}`;
export const FLOCK_W = 144;
export const FLOCK_H = 96;

/** Sürü ızgarasına toplama: her canlı parçacık hücresine (hız, 1) ekler (toplamalı karışım, gl.POINTS). */
export const FLOCK_SPLAT_VS = `${HEAD}
uniform sampler2D uA,uB;uniform int uS;out vec4 vV;
${FLOCK_CELL}
void main(){ivec2 ij=ivec2(gl_VertexID%uS,gl_VertexID/uS);vec4 A=texelFetch(uA,ij,0),B=texelFetch(uB,ij,0);
 vV=vec4(0);gl_PointSize=1.;
 if(B.w<=0.||A.w>=B.w){gl_Position=vec4(2.,2.,2.,1.);return;}
 vec2 px=vec2(fcellIx(A.xyz))+.5;gl_Position=vec4(px/vec2(144.,96.)*2.-1.,0.,1.);vV=vec4(B.xyz,1.);}`;
export const FLOCK_SPLAT_FS = `${HEAD}
in vec4 vV;out vec4 o;void main(){o=vV;}`;

export const UPDATE_FS = `${HEAD}
uniform sampler2D uA,uB,uC,uImg,uTgt;
uniform float uHasTgt,uTgtK,uTgtSize,uTgtTh,uTgtSwirl;
uniform int uS,uTotal,uSpawnStart,uSpawnCount;uniform uint uSeed;
uniform float uHasImg,uImgTh,uAspect;
uniform int uEmType,uDirType,uGrid,uGridZ;
uniform vec3 uEmPrev,uDir;
uniform float uEmSize,uSpread,uSpeed,uSpeedRand,uLife,uLifeRand;
uniform sampler2D uModel;uniform int uModelN;uniform float uModelK;
uniform float uFlock,uFlockR,uFlockSep,uCrowd;uniform sampler2D uFG;uniform float uHasFG;
${PHYS}
${FLOCK_CELL}
// sürü: komşulara yaklaş (bütünlük), hızını onlarınkine uydur (hizalanma), kalabalıktan uzaklaş (ayrılma).
// Izgara varsa (her karede parçacık hızları 24³ hücreye toplanır): hücrenin ortalama hızı + yoğunluk eğimi.
// Yoksa (8 bit cihaz): aynı anda doğmuş 4 komşu + 6 rastgele örnek.
void flock(int idx,vec3 p,inout vec3 v,float dt){
 if(uHasFG>.5){
  vec4 c0=fcell(uFG,p);vec3 av=c0.a>.5?c0.rgb/c0.a:v;float h=max(uFlockR,.21);
  vec3 gr=vec3(fcell(uFG,p+vec3(h,0,0)).a-fcell(uFG,p-vec3(h,0,0)).a,fcell(uFG,p+vec3(0,h,0)).a-fcell(uFG,p-vec3(0,h,0)).a,fcell(uFG,p+vec3(0,0,h)).a-fcell(uFG,p-vec3(0,0,h)).a);
  float gn=length(gr);vec3 gd=gn>1e-3?gr/gn:vec3(0);
  // seyrekken yoğuna doğru, kalabalıkta (uCrowd üstü) dışarı doğru
  float k=1.-2.*smoothstep(uCrowd*.4,uCrowd,c0.a);
  v+=((av-v)*2.2+gd*k*1.6*max(uFlockSep,.1))*uFlock*dt;
 }else{
 vec3 co=vec3(0),al=vec3(0),se=vec3(0);float nn=0.;uint fs=pcg(uint(idx)*2891336453u^uSeed);
 for(int k=0;k<10;k++){
  int j=k<4?idx+(k<2?k-2:k-1):int(rnd(fs)*float(uTotal));j=(j%uTotal+uTotal)%uTotal;
  ivec2 jj=ivec2(j%uS,j/uS);vec4 Aj=texelFetch(uA,jj,0),Bj=texelFetch(uB,jj,0);
  if(j==idx||Bj.w<=0.||Aj.w>=Bj.w)continue;
  vec3 d=Aj.xyz-p;float l=length(d);if(l>uFlockR||l<1e-5)continue;
  nn+=1.;co+=d;al+=Bj.xyz;if(l<uFlockR*.45)se-=d/(l*l)*uFlockR*.05;}
 if(nn>0.)v+=(co/nn*2.5+(al/nn-v)*2.+se*uFlockSep)*uFlock*dt;}
 // sürü hızı: yayıcı hızına (uSpeed) doğru tutulur; görüş alanından kaçanlar yayıcıya geri döner
 float sp=length(v);v*=mix(1.,max(uSpeed,.05)/max(sp,1e-4),min(uFlock*dt*.7,1.));
 vec3 hd=uEmPos-p;v+=hd*max(length(hd)-1.3,0.)*uFlock*dt;
 // yavaşça dolaşan hedef: sürü sahnede kıvrılarak gezinir
 vec3 goal=uEmPos+vec3(sin(uTime*.37),sin(uTime*.29+1.)*.55,cos(uTime*.23))*1.1;v+=(goal-p)*.22*uFlock*dt;
}
void main(){
 ivec2 ij=ivec2(gl_FragCoord.xy);int idx=ij.y*uS+ij.x;
 vec4 A=texelFetch(uA,ij,0),B=texelFetch(uB,ij,0),C=texelFetch(uC,ij,0);
 int rel=idx-uSpawnStart;if(rel<0)rel+=uTotal;
 if(rel<uSpawnCount){
  uint s=pcg(uint(idx)*1664525u^pcg(uSeed));
  vec3 center=mix(uEmPrev,uEmPos,rnd(s));
  vec3 off=vec3(0),nrm=vec3(0);vec3 col=vec3(1);bool img=false;
  if(uEmType==1){off=randDir(s)*pow(rnd(s),1./3.)*uEmSize;}
  else if(uEmType==2){off=(vec3(rnd(s),rnd(s),rnd(s))-.5)*2.*uEmSize;}
  else if(uEmType==3){float a=rnd(s)*6.2831853;off=vec3(cos(a),sin(a),0.)*uEmSize;}
  else if(uEmType==4){off=vec3((rnd(s)-.5)*2.*uEmSize,0.,0.);}
  else if(uEmType==6){float g=float(max(uGrid,1)),gz=float(max(uGridZ,1));
   vec3 c=floor(vec3(rnd(s)*g,rnd(s)*g,rnd(s)*gz));off=vec3((c.xy+.5)/g-.5,gz>1.?(c.z+.5)/gz-.5:0.)*2.*uEmSize;}
  else if(uEmType==7){off=randDir(s)*uEmSize;}
  else if(uEmType==8){float a=rnd(s)*6.2831853;float rr=sqrt(rnd(s))*uEmSize;off=vec3(cos(a)*rr,0.,sin(a)*rr);}
  else if(uEmType==9&&uModelN>0){
   // 3B model: yüzeyden (alana göre ağırlıklı) önceden örneklenmiş noktalar; satır blokları konum / normal / renk
   int k=min(int(rnd(s)*float(uModelN)),uModelN-1);ivec2 mt=ivec2(k%64,k/64);
   off=texelFetch(uModel,mt,0).xyz*uModelK;nrm=texelFetch(uModel,mt+ivec2(0,32),0).xyz;col=texelFetch(uModel,mt+ivec2(0,64),0).rgb;img=true;}
  else if(uEmType==5&&uHasImg>.5){
   vec2 uv=vec2(rnd(s),rnd(s));vec4 tc=texture(uImg,uv);
   for(int k=0;k<10;k++){if(tc.a*max(max(tc.r,tc.g),tc.b)/max(tc.a,1e-4)>uImgTh&&tc.a>.02)break;uv=vec2(rnd(s),rnd(s));tc=texture(uImg,uv);}
   off=vec3((uv.x-.5)*2.*uAspect,(uv.y-.5)*2.,(rnd(s)-.5)*.02)*uEmSize;col=tc.a>0.?tc.rgb/tc.a:vec3(0);img=true;
  }
  vec3 p=center+off;vec3 dir;
  if(uDirType==1){float ct=mix(1.,cos(uSpread),rnd(s));float st=sqrt(max(1.-ct*ct,0.));float ph=rnd(s)*6.2831853;
   vec3 t1=normalize(abs(uDir.y)<.99?cross(uDir,vec3(0,1,0)):cross(uDir,vec3(1,0,0)));vec3 t2=cross(uDir,t1);
   dir=uDir*ct+(t1*cos(ph)+t2*sin(ph))*st;}
  else if(uDirType==2){vec3 d=p-center;dir=dot(nrm,nrm)>.5?nrm:length(d)>1e-4?normalize(d):randDir(s);}
  else if(uDirType==3){float a=rnd(s)*6.2831853;dir=vec3(cos(a),sin(a),0.);}
  else dir=randDir(s);
  float sp=uSpeed*max(1.+(rnd(s)-.5)*2.*uSpeedRand,0.);
  float life=max(uLife*(1.+(rnd(s)-.5)*2.*uLifeRand),.05);
  oA=vec4(p,0.);oB=vec4(dir*sp,life);oC=vec4(img?col:vec3(1),rnd(s));return;
 }
 if(B.w>0.&&A.w<B.w){
  vec3 p=A.xyz,v=B.xyz;float dt=uDt;
  forces(p,v,dt,A.w/B.w);
  if(uFlock>0.)flock(idx,p,v,dt);
  if(uHasTgt>.5&&uTgtK>0.){
   // şekle çek: her parçacık tohumundan türetilen sabit bir hedef noktaya yaylanır
   uint s2=pcg(floatBitsToUint(C.w)^0x9e3779b9u);vec2 uv=vec2(rnd(s2),rnd(s2));vec4 tc=textureLod(uTgt,uv,0.);bool hit=false;
   for(int k=0;k<12;k++){if(tc.a>.02&&max(max(tc.r,tc.g),tc.b)>uTgtTh){hit=true;break;}uv=vec2(rnd(s2),rnd(s2));tc=textureLod(uTgt,uv,0.);}
   if(hit){vec3 tp=vec3((uv.x-.5)*2.*uAspect,(uv.y-.5)*2.,(rnd(s2)-.5)*.03)*uTgtSize;vec3 d=tp-p;
    v+=(d*uTgtK*8.+vec3(-d.y,d.x,0.)*uTgtSwirl*4.)*dt;v*=exp(-uTgtK*2.2*dt);}
  }
  integrate(p,v,dt);
  A=vec4(p,A.w+dt);B.xyz=v;
 }
 oA=A;oB=B;oC=C;
}`;

/**
 * Alt yayıcı: her ana parçacığın uK×uK'lık kendi alt yuvaları vardır (alt doku = ana doku × uK).
 * Ana durumun yeni (uPA..) ve önceki (uQA, uQB) hâli karşılaştırılarak doğum/ölüm anı bulunur.
 * uMode 1: yol boyunca sürekli   2: ana parçacık ölünce patlama   3: doğunca saçılma
 */
export const SUB_FS = `${HEAD}
uniform sampler2D uA,uB,uC,uPA,uPB,uPC,uQA,uQB;
uniform int uK,uMode;uniform uint uSeed;
uniform float uRate,uSubSpeed,uInherit,uSubLife,uColSeed;
${PHYS}
void main(){
 ivec2 ij=ivec2(gl_FragCoord.xy);ivec2 pij=ij/uK;
 vec4 A=texelFetch(uA,ij,0),B=texelFetch(uB,ij,0),C=texelFetch(uC,ij,0);
 vec4 PA=texelFetch(uPA,pij,0),PB=texelFetch(uPB,pij,0),QA=texelFetch(uQA,pij,0),QB=texelFetch(uQB,pij,0);
 bool pAlive=PB.w>0.&&PA.w<PB.w,qAlive=QB.w>0.&&QA.w<QB.w,alive=B.w>0.&&A.w<B.w;
 bool reborn=pAlive&&qAlive&&PA.w<QA.w;
 uint s=pcg(uint(ij.y*8192+ij.x)*747796405u^pcg(uSeed));
 bool spawn=false;vec3 p0=vec3(0),v0=vec3(0);
 if(uMode==1){
  if(!alive&&pAlive&&rnd(s)<uRate*uDt/float(uK*uK)){spawn=true;p0=(qAlive&&!reborn)?mix(QA.xyz,PA.xyz,rnd(s)):PA.xyz;v0=PB.xyz;}
 }else if(uMode==2){
  if(qAlive&&(!pAlive||reborn)){spawn=true;p0=QA.xyz+QB.xyz*uDt;v0=QB.xyz;}
 }else if(uMode==3){
  if(pAlive&&(!qAlive||reborn)){spawn=true;p0=PA.xyz;v0=PB.xyz;}
 }
 if(spawn){
  vec3 d=randDir(s);float sp=uSubSpeed*(.35+.65*rnd(s));
  float life=max(uSubLife*(.6+.8*rnd(s)),.05);
  vec4 pc=texelFetch(uPC,pij,0);
  oA=vec4(p0,0.);oB=vec4(v0*uInherit+d*sp,life);oC=vec4(pc.rgb,uColSeed>.5?pc.a:rnd(s));return;
 }
 if(alive){vec3 p=A.xyz,v=B.xyz;forces(p,v,uDt,A.w/B.w);integrate(p,v,uDt);A=vec4(p,A.w+uDt);B.xyz=v;}
 oA=A;oB=B;oC=C;
}`;

/** İz kaydı: konum + doğum zamanı (ölü: w=-1). Doğum zamanı, yeniden doğan parçacığın eski izini ayırt eder. */
export const TRAIL_REC_FS = `${HEAD}
uniform sampler2D uA,uB;uniform float uSimTime;out vec4 o;
void main(){ivec2 ij=ivec2(gl_FragCoord.xy);vec4 A=texelFetch(uA,ij,0),B=texelFetch(uB,ij,0);
 o=(B.w>0.&&A.w<B.w)?vec4(A.xyz,uSimTime-A.w):vec4(0,0,0,-1);}`;

/** Çizim: durum dokularından parçacık özellikleri. */
const GET = `
uniform highp sampler2D uA,uB,uC;uniform int uS;
uniform float uSize,uSizeRand,uOpacity,uSpin,uSpinRand;uniform int uSizeLife,uOpLife,uColMode;uniform vec3 uC1,uC2,uC3;uniform vec3 uPal[5];
uniform float uSzC[8],uOpC[8],uCMid;
// elle çizilen ömür eğrisi: 8 eşit aralıklı nokta, doğrusal ara değer
float crv(float c[8],float t){float x=clamp(t,0.,1.)*7.;int i=int(min(floor(x),6.));return mix(c[i],c[i+1],x-float(i));}
vec3 pal(float x){x=clamp(x,0.,1.)*4.;int i=int(min(floor(x),3.));return mix(uPal[i],uPal[i+1],x-float(i));}
bool getParticle(int id,out vec3 pos,out vec3 vel,out vec3 col,out float size,out float alpha){
 ivec2 ij=ivec2(id%uS,id/uS);
 vec4 A=texelFetch(uA,ij,0),B=texelFetch(uB,ij,0),C=texelFetch(uC,ij,0);
 pos=A.xyz;vel=B.xyz;col=vec3(0);size=0.;alpha=0.;
 if(B.w<=0.||A.w>=B.w)return false;
 float t=A.w/B.w,r=C.a;gSeed=r;
 // dönme: rastgele başlangıç açısı + yaşla dönme (hız rastgeleliği ve yarısı ters yönde)
 if(uSpin!=0.||uSpinRand>0.)gSpin=r*6.2831853*uSpinRand+A.w*uSpin*(1.+(fract(r*3.71)-.5)*2.*uSpinRand)*(uSpinRand>.5&&fract(r*9.13)<.5?-1.:1.);
 size=uSize*max(1.+(fract(r*7.13)-.5)*2.*uSizeRand,.05);
 if(uSizeLife==1)size*=1.-t;else if(uSizeLife==2)size*=t;else if(uSizeLife==3)size*=sin(t*3.14159);else if(uSizeLife==4)size*=.55+.45*sin(t*28.+r*40.);else if(uSizeLife==5)size*=crv(uSzC,t);
 alpha=uOpacity;
 if(uOpLife==1)alpha*=1.-t;else if(uOpLife==2)alpha*=smoothstep(0.,.15,t)*(1.-smoothstep(.55,1.,t));else if(uOpLife==3)alpha*=.25+.75*step(.5,fract(t*9.+r*3.));else if(uOpLife==4)alpha*=crv(uOpC,t);
 if(uColMode==0)col=uC1;else if(uColMode==1)col=mix(uC1,uC2,t);else if(uColMode==2)col=mix(uC1,uC2,fract(r*13.7));
 else if(uColMode==3)col=pal(.25+.75*fract(r*5.31));else if(uColMode==4)col=pal(.25+.75*t);
 else if(uColMode==6)col=t<uCMid?mix(uC1,uC2,t/max(uCMid,1e-3)):mix(uC2,uC3,(t-uCMid)/max(1.-uCMid,1e-3));else col=C.rgb;
 return true;}
`;

export const RENDER_VS = `#version 300 es
precision highp float;precision highp int;
${SPRITE_UNIFORMS}
${GET}
${SPRITE_VS_MAIN}`;

export const RENDER_FS = SPRITE_FS;

/**
 * Gölge haritası: parçacıklar ışığın baktığı düzleme yumuşak lekeler olarak toplanır (toplamalı karışım).
 * Kanal i, ışığa eşik Tᵢ'den (.8 .6 .4 .2) daha yakın parçacıkların yoğunluğunu taşır. getParticle'daki boyut dünya yarıçapıdır.
 */
export const SHADOW_VS = `#version 300 es
precision highp float;precision highp int;
${SPRITE_UNIFORMS}
${GET}
layout(location=0) in vec2 aC;
uniform float uLTex;
out vec2 vQ;out float vA,vD;
void main(){
 vec3 pos,vel,col;float size,alpha;vQ=vec2(0);vA=0.;vD=0.;
 if(!getParticle(gl_InstanceID,pos,vel,col,size,alpha)||alpha<=.001){gl_Position=vec4(2.,2.,2.,1.);return;}
 vec2 lp=vec2(dot(pos,uLX),dot(pos,uLY))/uLExt;
 float r=max(size/uLExt,3./uLTex);
 gl_Position=vec4(lp+aC*r,0.,1.);
 vQ=aC;vA=alpha*min(1.,size/uLExt/r*4.);vD=clamp(dot(pos,uLZ)/uLExt*.5+.5,0.,1.);
}`;
export const SHADOW_FS = `#version 300 es
precision highp float;
in vec2 vQ;in float vA,vD;out vec4 o;
void main(){float r2=dot(vQ,vQ);if(r2>1.)discard;float a=(1.-r2)*(1.-r2)*vA;
 o=a*vec4(step(.8,vD),step(.6,vD),step(.4,vD),step(.2,vD));}`;

/**
 * İz şeritleri: örnek başına (parçacık, parça). Nokta 0 parçacığın şimdiki konumu, 1.. halka tampondaki geçmiş.
 * Uçlardan biri başka bir hayata aitse (doğum zamanı farklı) parça çizilmez.
 */
export const TRAIL_VS = `#version 300 es
precision highp float;precision highp int;
${SPRITE_UNIFORMS}
${GET}
${PROJECT}
layout(location=0) in vec2 aC;
uniform highp sampler2DArray uH;
uniform int uSeg,uHead,uFilled,uLayers;uniform float uSimTime,uTrailW,uFade,uTaper;
out vec2 vQ;out vec3 vCol;out float vA,vSoft,vStretch,vSeed;
bool pt(int id,int j,vec3 cur,float birth,out vec3 p){
 p=cur;if(j==0)return true;
 if(j-1>=uFilled)return false;
 int L=(uHead-(j-1)+uLayers)%uLayers;
 vec4 h=texelFetch(uH,ivec3(id%uS,id/uS,L),0);
 p=h.xyz;return h.w>=0.&&abs(h.w-birth)<.01+abs(birth)*.001;}
void main(){
 int id=gl_InstanceID/uSeg,j=gl_InstanceID-id*uSeg;
 vec3 pos,vel,col;float size,alpha;
 vec3 p0,p1;vec2 x0,x1;float z0,z1,d0,d1;
 gl_Position=vec4(2.,2.,2.,1.);vQ=vec2(0);vCol=vec3(0);vA=0.;vSoft=0.;vStretch=0.;vSeed=0.;
 if(!getParticle(id,pos,vel,col,size,alpha)||alpha<=.001)return;
 float birth=uSimTime-texelFetch(uA,ivec2(id%uS,id/uS),0).w;
 if(!(pt(id,j,pos,birth,p0)&&pt(id,j+1,pos,birth,p1)&&project(p0,x0,z0,d0)&&project(p1,x1,z1,d1)))return;
 vec2 d=x1-x0;float l=length(d);vec2 dir=l>1e-3?d/l:vec2(1,0);vec2 n=vec2(-dir.y,dir.x);
 float t=aC.x*.5+.5;float f=(float(j)+t)/float(uSeg);
 float w=max(uTrailW*size*uSizeK/mix(z0,z1,t)*(1.-uTaper*f),.5);
 float a=alpha*(1.-uFade*f);
 if(w<1.){a*=w;w=1.;}
 vec2 c=mix(x0,x1,t)+n*aC.y*w;
 gl_Position=vec4(c/uRes*2.-1.,mix(d0,d1,t),1.);
 vQ=vec2(0.,aC.y);vCol=col;vA=a;
}`;
