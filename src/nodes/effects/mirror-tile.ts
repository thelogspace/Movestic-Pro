import type { NodeDef, Params } from '../../core/types';
import { IMG, N, S } from '../../graph/params';

const tiled = (p: Params) => Number(p.mod) >= 3;

/** Ayna / Döşe: yatay, dikey, dörtlü ayna; düz ya da aynalı döşeme (tuğla kaydırmalı), kayan desen. */
export const mirrorTile: NodeDef = {
  key: 'aynala',
  cat: 'fx',
  ab: 'Ay',
  isNew: true,
  ins: IMG,
  out: 'img',
  ps: [
    S('mod', 5, 2),
    N('tekrar', 1, 16, 3, 1, tiled),
    N('ofs', 0, 1, 0, 0.01, tiled),
    N('kx', -1, 1, 0),
    N('ky', -1, 1, 0),
  ],
  fs: `uniform float u_mod,u_tekrar,u_ofs,u_kx,u_ky;
void main(){vec2 s=vec2(u_kx,u_ky)*uTime*.2,uv=vUv;
 if(u_mod<2.5){if(u_mod<.5||u_mod>1.5)uv.x=.5-abs(uv.x-.5);if(u_mod>.5)uv.y=.5-abs(uv.y-.5);uv=mirr(uv+s);}
 else{vec2 p=vUv*u_tekrar;p.x+=floor(p.y)*u_ofs;p+=s*u_tekrar;uv=u_mod<3.5?fract(p):mirr(p);}
 o=texture(t0,uv);}`,
};
