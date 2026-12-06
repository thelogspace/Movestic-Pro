/** Tam ekran üçgeni çizen vertex shader. */
export const VSQ = `#version 300 es
layout(location=0) in vec2 p;out vec2 vUv;void main(){vUv=p*.5+.5;gl_Position=vec4(p,0.,1.);}`;

/**
 * Görüntü modüllerinin ortak fragment başlığı.
 * uRes çözünürlük, uTime zaman, vUv 0–1 koordinat, o çıkış (premultiplied alpha),
 * t0..t2 girişler, h0..h2 bağlı mı (0/1).
 */
export const FH = `#version 300 es
precision highp float;
in vec2 vUv;out vec4 o;
uniform vec2 uRes;uniform float uTime;uniform sampler2D t0,t1,t2;uniform float h0,h1,h2;
#define PI 3.14159265
#define ASP (uRes.x/uRes.y)
float hash12(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float hash13(vec3 q){q=fract(q*.1031);q+=dot(q,q.zyx+31.32);return fract((q.x+q.y)*q.z);}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(hash13(i),hash13(i+vec3(1,0,0)),f.x),mix(hash13(i+vec3(0,1,0)),hash13(i+vec3(1,1,0)),f.x),f.y),
 mix(mix(hash13(i+vec3(0,0,1)),hash13(i+vec3(1,0,1)),f.x),mix(hash13(i+vec3(0,1,1)),hash13(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p,float oc,float md){float a=.5,s=0.,n=0.;for(int i=0;i<8;i++){if(float(i)>=oc)break;float v=vn(p);
 if(md>.5&&md<1.5){v=abs(v*2.-1.);}else if(md>1.5){v=1.-abs(v*2.-1.);v*=v;}
 s+=a*v;n+=a;p=p*2.03+vec3(17.1,3.7,9.2);a*=.5;}return s/n;}
vec3 hsv2rgb(vec3 c){vec3 p=abs(fract(c.xxx+vec3(1.,2./3.,1./3.))*6.-3.);return c.z*mix(vec3(1),clamp(p-1.,0.,1.),c.y);}
vec3 hue(vec3 c,float a){vec3 k=vec3(.57735);float ca=cos(a);return c*ca+cross(k,c)*sin(a)+k*dot(k,c)*(1.-ca);}
vec2 rot(vec2 p,float a){float c=cos(a),s=sin(a);return vec2(c*p.x-s*p.y,s*p.x+c*p.y);}
float lum(vec3 c){return dot(c,vec3(.299,.587,.114));}
vec2 mirr(vec2 u){return 1.-abs(1.-mod(u,2.));}
vec2 asp(vec2 uv){vec2 p=uv-.5;p.x*=ASP;return p;}
vec2 unasp(vec2 p){p.x/=ASP;return p+.5;}
float inb(vec2 u){return step(0.,u.x)*step(0.,u.y)*step(u.x,1.)*step(u.y,1.);}
`;

/** Motorun kendi kullandığı tam ekran programları. */
export const INTERNAL: Record<string, string> = {
  _blur: `uniform vec2 uDir;uniform float uR,uTh;
vec4 S(vec2 u){vec4 c=texture(t0,u);if(uTh>=0.)c*=smoothstep(uTh,uTh+.25,lum(c.rgb));return c;}
void main(){vec2 st=uDir/uRes*uR/8.;vec4 s=vec4(0);float ws=0.;for(int i=-8;i<=8;i++){float f=float(i),w=exp(-f*f/32.);s+=S(vUv+st*f)*w;ws+=w;}o=s/ws;}`,
  _media: `uniform float uMA,u_fit,u_ayna;
void main(){vec2 uv=vUv;if(u_ayna>.5)uv.x=1.-uv.x;float oa=ASP,ma=uMA;vec2 s=vec2(1);
 if(u_fit<.5){if(ma>oa)s.x=oa/ma;else s.y=ma/oa;}else{if(ma>oa)s.y=ma/oa;else s.x=oa/ma;}
 uv=(uv-.5)*s+.5;o=texture(t0,uv)*inb(uv);}`,
  _copy: `void main(){o=texture(t0,vUv);}`,
  _show: `uniform float uChk;
void main(){vec4 c=texture(t0,vUv);vec3 bg=vec3(0);if(uChk>.5){vec2 q=floor(gl_FragCoord.xy/8.);bg=vec3(.09+.05*mod(q.x+q.y,2.));}
 o=vec4(c.rgb+bg*(1.-clamp(c.a,0.,1.)),1.);}`,
};

/**
 * 3D gradyan gürültü (kendi uygulamamız; pcg karması ile rastgele birim vektörler, quintic yumuşatma)
 * + kıvrım (curl) alanı ve vektör fbm. RNG'den sonra eklenmeli. Parçacık ve Nokta Bulutu kullanır.
 */
export const NOISE3 = `
vec3 _g3(vec3 i){uvec3 q=uvec3(ivec3(i));uint h=pcg(q.x*73856093u^pcg(q.y*19349663u^pcg(q.z*83492791u)));
 float a=float(h&65535u)*(6.2831853/65536.);float z=float(h>>16)*(2./65536.)-1.;float r=sqrt(max(1.-z*z,0.));return vec3(r*cos(a),r*sin(a),z);}
float snoise(vec3 p){vec3 i=floor(p),f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.);
 float n000=dot(_g3(i),f),n100=dot(_g3(i+vec3(1,0,0)),f-vec3(1,0,0)),n010=dot(_g3(i+vec3(0,1,0)),f-vec3(0,1,0)),n110=dot(_g3(i+vec3(1,1,0)),f-vec3(1,1,0));
 float n001=dot(_g3(i+vec3(0,0,1)),f-vec3(0,0,1)),n101=dot(_g3(i+vec3(1,0,1)),f-vec3(1,0,1)),n011=dot(_g3(i+vec3(0,1,1)),f-vec3(0,1,1)),n111=dot(_g3(i+vec3(1,1,1)),f-vec3(1,1,1));
 return 1.8*mix(mix(mix(n000,n100,u.x),mix(n010,n110,u.x),u.y),mix(mix(n001,n101,u.x),mix(n011,n111,u.x),u.y),u.z);}
vec3 snoise3(vec3 p){return vec3(snoise(p),snoise(p+vec3(31.4,-17.2,9.7)),snoise(p+vec3(-23.9,41.3,-5.1)));}
vec3 curl3(vec3 p){const float e=.08;
 vec3 dx=vec3(e,0,0),dy=vec3(0,e,0),dz=vec3(0,0,e);
 vec3 px0=snoise3(p-dx),px1=snoise3(p+dx),py0=snoise3(p-dy),py1=snoise3(p+dy),pz0=snoise3(p-dz),pz1=snoise3(p+dz);
 return vec3(py1.z-py0.z-pz1.y+pz0.y,pz1.x-pz0.x-px1.z+px0.z,px1.y-px0.y-py1.x+py0.x)/(2.*e);}
vec3 fbm3(vec3 p,int oct){vec3 s=vec3(0);float a=.5;for(int i=0;i<4;i++){if(i>=oct)break;s+=a*snoise3(p);p=p*2.02+vec3(5.3,1.7,9.1);a*=.5;}return s;}
`;

/** GPU tamsayı karıştırıcı (pcg, Jarzynski & Olano 2020'deki yayımlanmış algoritma) tabanlı rastgele. */
export const RNG = `
uint pcg(uint v){uint s=v*747796405u+2891336453u;uint w=((s>>((s>>28u)+4u))^s)*277803737u;return (w>>22u)^w;}
float rnd(inout uint s){s=pcg(s);return float(s)*(1./4294967295.);}
`;
