import type { NodeDef } from '../../core/types';
import { B, C, N, S } from '../../graph/params';

/**
 * Test Deseni: projektörü yüzeye hizalamak için. Izgara çizgileri piksel kalınlığındadır ve merkezden
 * başlar (orta haç her zaman vardır); hücreler kare kalır. Numaralı ızgarada hücre numaraları yedi bölmeli
 * rakamla (kendi çizimimiz) yazılır: hangi hücrenin nereye düştüğü kolayca görülür.
 */
export const testPattern: NodeDef = {
  key: 'testdesen',
  cat: 'src',
  ab: 'Td',
  isNew: true,
  ins: [],
  out: 'img',
  ps: [
    S('tip', 6),
    N('hucre', 2, 32, 8, 1, (p) => Number(p.tip) <= 2),
    N('kal', 1, 8, 2, 0.5, (p) => Number(p.tip) !== 3 && Number(p.tip) !== 4),
    C('renk', '#ffffff', (p) => Number(p.tip) !== 3 && Number(p.tip) !== 4),
    C('arka', '#000000', (p) => Number(p.tip) <= 2),
    B('cerceve', 1, (p) => Number(p.tip) <= 2),
  ],
  fs: `uniform float u_tip,u_hucre,u_kal,u_cerceve;uniform vec3 u_renk,u_arka;
float sdSeg(vec2 p,vec2 a,vec2 b){vec2 pa=p-a,ba=b-a;return length(pa-ba*clamp(dot(pa,ba)/dot(ba,ba),0.,1.));}
// yedi bölmeli rakam; p: rakam kutusu (0–.6 × 0–1), dönüş: piksel uzaklığına çevrilecek mesafe
float digit(vec2 p,int d){int M[10]=int[10](63,6,91,79,102,109,125,7,127,111);int m=M[d];float r=1e3;
 if((m&1)!=0)r=min(r,sdSeg(p,vec2(.1,1),vec2(.5,1)));if((m&2)!=0)r=min(r,sdSeg(p,vec2(.5,1),vec2(.5,.5)));
 if((m&4)!=0)r=min(r,sdSeg(p,vec2(.5,.5),vec2(.5,0)));if((m&8)!=0)r=min(r,sdSeg(p,vec2(.1,0),vec2(.5,0)));
 if((m&16)!=0)r=min(r,sdSeg(p,vec2(.1,0),vec2(.1,.5)));if((m&32)!=0)r=min(r,sdSeg(p,vec2(.1,.5),vec2(.1,1)));
 if((m&64)!=0)r=min(r,sdSeg(p,vec2(.1,.5),vec2(.5,.5)));return r;}
float number(vec2 p,int v){int n=v>=100?3:v>=10?2:1;float w=.62;p.x+=(float(n-1)*w+.6)*.5;float r=1e3;
 for(int i=0;i<3;i++){if(i>=n)break;int k=n-1-i;int dv=k==2?v/100:k==1?(v/10)%10:v%10;r=min(r,digit(p-vec2(float(i)*w,-.5),dv));}return r;}
float line(float d,float k){return 1.-smoothstep(k*.5-.5,k*.5+.5,d);}
void main(){vec2 px=vUv*uRes,c=uRes*.5;float k=u_kal,m=0.;
 float cs=uRes.x/max(u_hucre,1.);vec2 q=px-c;
 if(u_tip<2.5){
  vec2 g=abs(mod(q+cs*.5,cs)-cs*.5);float grid=line(min(g.x,g.y),k);
  if(u_tip<.5){float R=min(uRes.x,uRes.y);
   m=max(grid,line(abs(length(q)-R*.45),k));
   m=max(m,line(min(abs(q.x),abs(q.y)),k*2.)*step(max(abs(q.x),abs(q.y)),cs*.5));
   vec2 n=normalize(uRes.yx*vec2(1,-1));m=max(m,line(abs(dot(q,n)),k)*.6);m=max(m,line(abs(dot(q,vec2(n.x,-n.y))),k)*.6);
   for(int i=0;i<4;i++){vec2 o=vec2(i%2==0?-1.:1.,i<2?-1.:1.)*(uRes*.5-R*.12);m=max(m,line(abs(length(q-o)-R*.08),k));}}
  else if(u_tip<1.5){vec2 cell=floor((q+cs*.5)/cs);m=mod(cell.x+cell.y,2.);}
  else{float cols=max(u_hucre,1.),rows=max(1.,floor(uRes.y/cs+.5));vec2 cz=uRes/vec2(cols,rows);
   // tam hücreler (satır sayısı yuvarlanır); numaralar sol üstten başlar
   vec2 cell=floor(px/cz);int idx=int((rows-1.-cell.y)*cols+cell.x)+1;
   vec2 g2=abs(mod(px+cz*.5,cz)-cz*.5);m=line(min(g2.x,g2.y),k);float sc=min(cz.x,cz.y)*.28;
   vec2 lp=(mod(px,cz)-cz*.5)/sc;m=max(m,line(number(lp,min(idx,999))*sc,k*1.5));}
  if(u_cerceve>.5)m=max(m,line(min(min(px.x,uRes.x-px.x),min(px.y,uRes.y-px.y)),k*4.));
  o=vec4(mix(u_arka,u_renk,m),1.);return;}
 if(u_tip<3.5){vec3 bars[8]=vec3[8](vec3(.75),vec3(.75,.75,0),vec3(0,.75,.75),vec3(0,.75,0),vec3(.75,0,.75),vec3(.75,0,0),vec3(0,0,.75),vec3(0));
  if(vUv.y>.33){o=vec4(bars[int(clamp(vUv.x*8.,0.,7.))],1.);return;}
  o=vec4(vec3(floor(vUv.x*16.)/15.),1.);return;}
 if(u_tip<4.5){o=vec4(vec3(floor(vUv.x*11.)/10.),1.);return;}
 o=vec4(u_renk,1.);}`,
};
