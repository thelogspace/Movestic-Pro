import type { NodeDef, Params } from '../../core/types';
import { B, IMG, N, S } from '../../graph/params';

/**
 * Projektör Bölme: geniş bir görüntüyü birden çok projektöre paylaştırır. Her Çıkış'ın önüne bir Bölme konur,
 * "Parça" o projektörün sırasıdır. Komşu parçalar "Örtüşme" kadar üst üste biner; ortak bölgede kenar
 * harmanlama (gama düzeltmeli rampa) ışık toplamını sabit tutar, böylece dikiş görünmez.
 * Serbest kipte istenen dikdörtgen kırpılır (farklı boyutlu yüzeyler için).
 */
const grid = (p: Params) => Number(p.kip) !== 3;
const cols = (p: Params) => Number(p.kip) === 0 || Number(p.kip) === 2;
const rows = (p: Params) => Number(p.kip) === 1 || Number(p.kip) === 2;
const free = (p: Params) => Number(p.kip) === 3;
const blend = (p: Params) => grid(p) && !!Number(p.harman);

/** Bir eksende c parça, o örtüşme: i. parçanın başlangıcı ve boyu (0–1). Saf fonksiyon (test edilir). */
export function piece(c: number, o: number, i: number): [number, number] {
  const n = Math.max(1, Math.round(c));
  const ov = n > 1 ? Math.min(Math.max(o, 0), 0.9) : 0;
  const w = 1 / (n - (n - 1) * ov);
  const k = Math.min(Math.max(Math.round(i), 0), n - 1);
  return [k * w * (1 - ov), w];
}

/** Parçanın kaynak görüntüdeki genişlik/yükseklik oranı (sw/sh kaynak boyutu). Çıkış penceresi bununla
 * doğru en-boyda gösterir: 16:9 görüntünün üçte biri 16:9'a gerilmez. */
export function pieceAspect(p: Params, sw: number, sh: number): number {
  const kip = Number(p.kip) || 0;
  if (kip === 3) return (Math.max(Number(p.bw) || 0.5, 0.01) * sw) / (Math.max(Number(p.bh) || 1, 0.01) * sh);
  const cx = kip === 1 ? 1 : Math.max(1, Math.round(Number(p.sut) || 2));
  const cy = kip === 0 ? 1 : Math.max(1, Math.round(Number(p.sat) || 2));
  const o = Number(p.ortus) || 0;
  return (piece(cx, o, 0)[1] * sw) / (piece(cy, o, 0)[1] * sh);
}

export const split: NodeDef = {
  key: 'bolme',
  cat: 'fx',
  ab: 'Bö',
  isNew: true,
  ins: IMG,
  out: 'img',
  ps: [
    S('kip', 4),
    N('sut', 1, 6, 2, 1, cols),
    N('sat', 1, 6, 2, 1, rows),
    N('sira', 1, 36, 1, 1, grid),
    N('ortus', 0, 0.5, 0.15, 0.005, grid),
    B('harman', 1, grid),
    N('hgam', 1, 3, 2.2, 0.05, blend),
    B('bolgeler', 0, grid),
    N('bx', 0, 1, 0, 0.001, free),
    N('by', 0, 1, 0, 0.001, free),
    N('bw', 0.01, 1, 0.5, 0.001, free),
    N('bh', 0.01, 1, 1, 0.001, free),
  ],
  fs: `uniform float u_kip,u_sut,u_sat,u_sira,u_ortus,u_harman,u_hgam,u_bolgeler,u_bx,u_by,u_bw,u_bh;
vec2 seg(float c,float o,float i){c=max(1.,floor(c+.5));o=c>1.?clamp(o,0.,.9):0.;float w=1./(c-(c-1.)*o);
 i=clamp(floor(i+.5),0.,c-1.);return vec2(i*w*(1.-o),w);}
float rmp(float x,float w){return w<=0.?1.:pow(smoothstep(0.,1.,clamp(x/w,0.,1.)),1./u_hgam);}
void main(){
 if(u_kip>2.5){vec2 uv=vec2(u_bx,u_by)+vUv*vec2(u_bw,u_bh);o=texture(t0,uv);return;}
 float cx=u_kip<.5||u_kip>1.5?max(1.,floor(u_sut+.5)):1.;
 float cy=u_kip>.5?max(1.,floor(u_sat+.5)):1.;
 float k=clamp(floor(u_sira+.5)-1.,0.,cx*cy-1.);
 float ix=mod(k,cx),iy=cy-1.-floor(k/cx);
 vec2 sx=seg(cx,u_ortus,ix),sy=seg(cy,u_ortus,iy);
 vec2 uv=vec2(sx.x,sy.x)+vUv*vec2(sx.y,sy.y);
 vec4 c=texture(t0,uv);
 float ox=cx>1.?u_ortus:0.,oy=cy>1.?u_ortus:0.;
 float l=ix>0.?ox:0.,r=ix<cx-1.?ox:0.,b=iy>0.?oy:0.,t=iy<cy-1.?oy:0.;
 if(u_harman>.5)c.rgb*=rmp(vUv.x,l)*rmp(1.-vUv.x,r)*rmp(vUv.y,b)*rmp(1.-vUv.y,t);
 if(u_bolgeler>.5){bool z=vUv.x<l||vUv.x>1.-r||vUv.y<b||vUv.y>1.-t;
  vec2 e=min(vUv,1.-vUv);float fr=step(min(e.x,e.y),.006);
  c.rgb=mix(c.rgb,vec3(1,.3,.25),z?.35:0.);c.rgb=mix(c.rgb,vec3(1,.85,.2),fr);}
 o=c;}`,
};
