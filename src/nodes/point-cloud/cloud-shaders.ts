import { NOISE3, RNG } from '../../core/gl/glsl-common';
import { LINE_VS_MAIN, SPRITE_FS, SPRITE_UNIFORMS, SPRITE_VS_MAIN } from '../../shared/sprites/sprite-glsl';

/**
 * Nokta bulutu: her nokta örnek indeksinden hesaplanır (durumsuz). Taban form → katman haritası →
 * fraktal alan → dağılma → bükülme → küresel alan → dalga → döndürme.
 */
const GET = `
uniform ivec3 uN;uniform int uForm,uFOct,uColMode;uniform vec3 uGen;uniform mat3 uRot;
uniform sampler2D uMap;uniform float uHasMap,uMapCol,uMapSize,uMapDisp,uMapCut;
uniform float uFAmp,uFFreq,uFSpeed,uFFlow,uDisperse,uTwist,uSph,uSphR,uRipA,uRipF,uRipS,uSize,uOpacity;
uniform vec3 uSphPos,uC1,uC2;uniform vec3 uPal[5];
${RNG}
${NOISE3}
vec3 pal(float x){x=clamp(x,0.,1.)*4.;int i=int(min(floor(x),3.));return mix(uPal[i],uPal[i+1],x-float(i));}
vec3 h3(int id){uint s=pcg(uint(id)*2654435761u+7u);return vec3(rnd(s),rnd(s),rnd(s));}
vec3 basePos(int id){
 int nx=uN.x,ny=uN.y,nz=uN.z;int ix=id%nx,iy=(id/nx)%ny,iz=id/(nx*ny);
 vec3 f=vec3(ix,iy,iz)/max(vec3(nx-1,ny-1,nz-1),vec3(1.));
 if(uForm==0){vec3 g=f-.5;if(nz==1)g.z=0.;return g*uGen;}
 float total=float(nx*ny);float i=float(ix+iy*nx);float layer=nz>1?mix(.35,1.,f.z):1.;
 if(uForm==1){float y=1.-2.*(i+.5)/total;float r=sqrt(max(1.-y*y,0.));float ph=i*2.39996323;return vec3(cos(ph)*r,y,sin(ph)*r)*.5*uGen*layer;}
 if(uForm==2){float u=f.x*6.2831853,v=f.y*6.2831853;float R=uGen.x*.33*layer,r=uGen.y*.16;return vec3((R+r*cos(v))*cos(u),r*sin(v),(R+r*cos(v))*sin(u));}
 if(uForm==3){float a=f.x*6.2831853;return vec3(cos(a)*uGen.x*.5*layer,(f.y-.5)*uGen.y,sin(a)*uGen.x*.5*layer);}
 if(uForm==4){vec3 h=h3(id);float t=i/total;float arm=floor(h.x*3.);float rad=sqrt(t)*uGen.x*.5;float a=rad*7./max(uGen.x,.1)+arm*2.0943951+(h.y-.5)*.5;
  return vec3(cos(a)*rad,(h.z-.5)*uGen.y*.12*(1.-t),sin(a)*rad);}
 if(uForm==6){float a=f.x*6.2831853*3.+float(iy)/float(ny)*6.2831853;float r=uGen.x*.22*layer;return vec3(cos(a)*r,(f.x-.5)*uGen.y,sin(a)*r);}
 if(uForm==7){int k=ix+iy*nx;int face=k%6;float j=float(k/6);float side=max(floor(sqrt(total/6.)),2.);
  vec2 q=clamp(vec2(mod(j,side),floor(j/side))/(side-1.)-.5,-.5,.5);vec3 c;
  if(face==0)c=vec3(q,.5);else if(face==1)c=vec3(q,-.5);else if(face==2)c=vec3(.5,q);else if(face==3)c=vec3(-.5,q);else if(face==4)c=vec3(q.x,.5,q.y);else c=vec3(q.x,-.5,q.y);
  return c*uGen.x*.6*layer;}
 return (h3(id)-.5)*uGen;}
vec3 fieldPos(int id,float time,out vec3 col,out float size,out float alpha){
 vec3 p=basePos(id);
 vec2 uv=clamp(p.xy/max(uGen.xy,vec2(1e-3))+.5,0.,1.);
 size=uSize;alpha=uOpacity;
 float zN=uGen.z>0.?clamp(p.z/uGen.z+.5,0.,1.):.5;
 if(uColMode==0)col=uC1;else if(uColMode==1)col=mix(uC1,uC2,uv.y);else if(uColMode==2)col=mix(uC1,uC2,zN);else col=pal(uv.y);
 if(uHasMap>.5){vec4 m=textureLod(uMap,uv,0.);float l=dot(m.rgb,vec3(.299,.587,.114));
  if(uMapCut>0.&&l<uMapCut)alpha=0.;
  if(uMapCol>.5)col=m.a>0.?m.rgb/m.a:vec3(0);
  size*=mix(1.,l*2.,uMapSize);p.z+=(l-.5)*uMapDisp;}
 if(uFAmp>0.)p+=fbm3(p*uFFreq+vec3(time*uFFlow,0.,time*uFSpeed),uFOct)*uFAmp;
 if(uDisperse>0.)p+=(h3(id+7919)-.5)*uDisperse;
 if(uTwist!=0.){float a=p.y*uTwist;float c=cos(a),s=sin(a);p.xz=vec2(c*p.x-s*p.z,s*p.x+c*p.z);}
 if(uSph>0.){vec3 d=p-uSphPos;float l=length(d);if(l<uSphR)p=uSphPos+d/max(l,1e-4)*mix(l,uSphR,uSph);}
 if(uRipA>0.){float r=length(p.xy);p.z+=sin(r*uRipF-time*uRipS)*uRipA*exp(-r*.4);}
 return uRot*p;}
bool getParticle(int id,out vec3 pos,out vec3 vel,out vec3 col,out float size,out float alpha){
 if(id>=uN.x*uN.y*uN.z){pos=vel=col=vec3(0);size=alpha=0.;return false;}
 pos=fieldPos(id,uTime,col,size,alpha);vel=vec3(0);
 if(uMB>0.){vec3 c2;float s2,a2;vel=(pos-fieldPos(id,uTime-1./30.,c2,s2,a2))*30.;}
 return alpha>.001;}
int lineStart(int s){int nx=uN.x;int row=s/(nx-1);return row*nx+s%(nx-1);}
`;

export const CLOUD_VS = `#version 300 es
precision highp float;precision highp int;
${SPRITE_UNIFORMS}
${GET}
${SPRITE_VS_MAIN}`;

export const CLOUD_LINE_VS = `#version 300 es
precision highp float;precision highp int;
${SPRITE_UNIFORMS}
${GET}
${LINE_VS_MAIN}`;

export const CLOUD_FS = SPRITE_FS;
