/**
 * Parçacık ve Nokta Bulutu için ortak sprite çizim shader'ları.
 * Her modül şu fonksiyonu sağlar (GLSL):
 *   bool getParticle(int id, out vec3 pos, out vec3 vel, out vec3 col, out float size, out float alpha)
 * Ortak ana gövde: perspektif izdüşüm, alan derinliği (odak dışı yumuşama), hareket bulanıklığı (hıza göre uzama).
 */
export const SPRITE_UNIFORMS = `
uniform mat4 uView,uProj;uniform vec2 uRes;uniform float uSizeK,uMB,uFocus,uDof,uTime;
`;

export const PROJECT = `
bool project(vec3 pos,out vec2 px,out float z,out float depth){
 vec4 vp=uView*vec4(pos,1.);z=-vp.z;if(z<.02)return false;
 vec4 cp=uProj*vp;px=(cp.xy/cp.w*.5+.5)*uRes;depth=cp.z/cp.w;return true;}
`;

/** Nokta sprite'ları: örnek başına bir dörtgen. */
export const SPRITE_VS_MAIN = `
layout(location=0) in vec2 aC;
out vec2 vQ;out vec3 vCol;out float vA,vSoft,vStretch;
${PROJECT}
void main(){
 vec3 pos,vel,col;float size,alpha;
 vec2 px;float z,depth;
 if(!getParticle(gl_InstanceID,pos,vel,col,size,alpha)||alpha<=.001||!project(pos,px,z,depth)){gl_Position=vec4(2.,2.,2.,1.);return;}
 float r=size*uSizeK/z;
 float soft=0.;
 if(uDof>0.){float c=uDof*abs(z-uFocus)/z*uRes.y*.03;float r2=r+c;alpha*=(r*r+.5)/(r2*r2+.5);soft=clamp(c/max(r2,1e-3),0.,1.);r=r2;}
 if(r<.75){alpha*=r/.75;r=.75;}
 vec2 dir=vec2(1.,0.);float len=0.;
 if(uMB>0.){vec2 p2;float z2,d2;if(project(pos-vel*uMB,p2,z2,d2)){vec2 dp=px-p2;len=min(length(dp),uRes.y*.25);if(len>.01)dir=dp/len;}}
 vec2 perp=vec2(-dir.y,dir.x);
 float hl=r+len*.5;
 vec2 c=px-dir*len*.5+dir*aC.x*hl+perp*aC.y*r;
 gl_Position=vec4(c/uRes*2.-1.,depth,1.);
 vStretch=len*.5/max(r,1e-3);
 vQ=vec2(aC.x*(1.+vStretch),aC.y);
 vCol=col;vA=alpha/(1.+vStretch*.6);vSoft=soft;
}`;

/** Çizgiler (Nokta Bulutu): getParticle(id) ile getParticle(id2) arası kalın dörtgen. lineNext(id) modül sağlar. */
export const LINE_VS_MAIN = `
layout(location=0) in vec2 aC;
uniform float uLineW;
out vec2 vQ;out vec3 vCol;out float vA,vSoft,vStretch;
${PROJECT}
void main(){
 int a=lineStart(gl_InstanceID);
 vec3 p0,p1,v,c0,c1;float s0,s1,a0,a1;
 vec2 x0,x1;float z0,z1,d0,d1;
 bool ok=getParticle(a,p0,v,c0,s0,a0)&&getParticle(a+1,p1,v,c1,s1,a1)&&project(p0,x0,z0,d0)&&project(p1,x1,z1,d1);
 if(!ok||max(a0,a1)<=.001){gl_Position=vec4(2.,2.,2.,1.);return;}
 vec2 d=x1-x0;float l=length(d);vec2 dir=l>1e-3?d/l:vec2(1,0);vec2 n=vec2(-dir.y,dir.x);
 float t=aC.x*.5+.5;
 float w=max(uLineW*mix(s0,s1,t)*uSizeK/mix(z0,z1,t),.6);
 float alpha=mix(a0,a1,t);
 if(w<1.){alpha*=w;w=1.;}
 vec2 c=mix(x0,x1,t)+n*aC.y*w;
 gl_Position=vec4(c/uRes*2.-1.,mix(d0,d1,t),1.);
 vQ=vec2(0.,aC.y);vCol=mix(c0,c1,t);vA=alpha;vSoft=0.;vStretch=0.;
}`;

/** Şekiller: 0 yumuşak, 1 parlak, 2 disk, 3 halka, 4 yıldız, 5 kare, 6 bokeh, 7 doku, 8 çizgi (kenarı yumuşak bant). */
export const SPRITE_FS = `#version 300 es
precision highp float;
in vec2 vQ;in vec3 vCol;in float vA,vSoft,vStretch;out vec4 o;
uniform int uShape;uniform sampler2D uSprite;
void main(){
 vec2 q=vQ;
 float dx=max(abs(q.x)-vStretch,0.);
 float r=length(vec2(dx,q.y));
 float a;
 float aa=.12+vSoft;
 if(uShape==0){float k=clamp(1.-r*r,0.,1.);a=k*k;}
 else if(uShape==1){a=exp(-r*r*7.)+.28*exp(-r*3.2)*(1.-smoothstep(.8,1.,r));}
 else if(uShape==2){a=1.-smoothstep(1.-aa,1.,r);}
 else if(uShape==3){a=1.-smoothstep(.14,.14+aa,abs(r-.72));}
 else if(uShape==4){vec2 s=vec2(dx,q.y);float rays=exp(-abs(s.x)*9.)*exp(-abs(s.y)*1.6)+exp(-abs(s.y)*9.)*exp(-abs(s.x)*1.6);a=clamp(exp(-r*r*14.)+rays*.75,0.,1.)*(1.-smoothstep(.85,1.,r));}
 else if(uShape==5){float m=max(dx,abs(q.y));a=1.-smoothstep(.86-aa*.5,.86+aa*.5,m);}
 else if(uShape==6){vec2 s=abs(vec2(dx,q.y));float h=max(s.x*.866+s.y*.5,s.y);a=(1.-smoothstep(.82-aa,.86,h))*(.55+.45*smoothstep(.4,.84,h));}
 else if(uShape==7){vec4 t=texture(uSprite,vec2(dx*sign(q.x),q.y)*.5+.5);o=vec4(t.rgb*vCol,t.a)*vA;return;}
 else{a=1.-smoothstep(.35,1.,abs(q.y));}
 if(r>1.&&uShape!=8)discard;
 if(vSoft>0.)a=mix(a,(1.-r*r),vSoft*.7);
 a=clamp(a,0.,1.)*vA;
 o=vec4(vCol*a,a);
}`;
