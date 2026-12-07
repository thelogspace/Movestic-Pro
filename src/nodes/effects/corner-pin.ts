import type { GraphNode, NodeDef } from '../../core/types';
import { prog, u3 } from '../../core/gl/program';
import { A, B, IMG, N } from '../../graph/params';
import { P, inTex, pass, tgt } from '../../graph/evaluate';
import { commit } from '../../graph/history';

/**
 * Köşe Sabitle (projeksiyon eşleme): görüntünün dört köşesi serbestçe taşınır; arası perspektif doğru
 * (homografi) gerilir. Projeksiyonu eğik bir duvara, kutuya ya da sahne dekoruna oturtmak için.
 * Köşeler, modül seçiliyken önizlemenin üstündeki tutamaçlarla sürüklenir (viewer/corner-handles).
 * Koordinatlar 0–1 (sol alt 0,0); çerçeve dışına taşabilir (-0.5 … 1.5).
 */
export type Quad = [number, number, number, number, number, number, number, number];
/** Ayar anahtarları köşe sırasıyla: sol alt, sağ alt, sağ üst, sol üst (x, y). */
export const PIN_KEYS = ['k1x', 'k1y', 'k2x', 'k2y', 'k3x', 'k3y', 'k4x', 'k4y'] as const;
const DEF: Quad = [0, 0, 1, 0, 1, 1, 0, 1];

/** Birim kareyi (0,0)(1,0)(1,1)(0,1) dörtgene taşıyan homografi, satır sıralı 3×3. Saf fonksiyon. */
export function squareToQuad(q: Quad): number[] {
  const [x0, y0, x1, y1, x2, y2, x3, y3] = q;
  const dx1 = x1 - x2;
  const dx2 = x3 - x2;
  const dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2;
  const dy2 = y3 - y2;
  const dy3 = y0 - y1 + y2 - y3;
  if (Math.abs(dx3) < 1e-9 && Math.abs(dy3) < 1e-9) return [x1 - x0, x3 - x0, x0, y1 - y0, y3 - y0, y0, 0, 0, 1];
  const det = dx1 * dy2 - dx2 * dy1 || 1e-9;
  const g = (dx3 * dy2 - dx2 * dy3) / det;
  const h = (dx1 * dy3 - dx3 * dy1) / det;
  return [x1 - x0 + g * x1, x3 - x0 + h * x3, x0, y1 - y0 + g * y1, y3 - y0 + h * y3, y0, g, h, 1];
}

/** 3×3 ters matris (satır sıralı); tekilse birim matris. Saf fonksiyon. */
export function invert3(m: number[]): number[] {
  const [a = 0, b = 0, c = 0, d = 0, e = 0, f = 0, g = 0, h = 0, i = 0] = m;
  const A0 = e * i - f * h;
  const B0 = -(d * i - f * g);
  const C0 = d * h - e * g;
  const det = a * A0 + b * B0 + c * C0;
  if (Math.abs(det) < 1e-12) return [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const k = 1 / det;
  return [
    A0 * k,
    -(b * i - c * h) * k,
    (b * f - c * e) * k,
    B0 * k,
    (a * i - c * g) * k,
    -(a * f - c * d) * k,
    C0 * k,
    -(a * h - b * g) * k,
    (a * e - b * d) * k,
  ];
}

export const quadOf = (n: GraphNode): Quad => PIN_KEYS.map((k) => P(n, k)) as Quad;

export const cornerPin: NodeDef = {
  key: 'kose',
  cat: 'fx',
  ab: 'Kö',
  isNew: true,
  ins: IMG,
  out: 'img',
  ps: [
    ...PIN_KEYS.map((k, i) => N(k, -0.5, 1.5, DEF[i] ?? 0, 0.001)),
    N('yum', 0, 0.2, 0, 0.001),
    B('izgara'),
    A('sifirla'),
  ],
  fs: `uniform vec3 uR0,uR1,uR2;uniform float u_yum,u_izgara;
void main(){vec3 q=vec3(vUv,1.);float w=dot(uR2,q);vec2 uv=vec2(dot(uR0,q),dot(uR1,q))/w;
 float e=min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y));
 float m=w<=0.?0.:u_yum>0.?smoothstep(0.,u_yum,e):inb(uv);
 vec4 c=texture(t0,clamp(uv,0.,1.))*m;
 if(u_izgara>.5&&m>0.){vec2 g8=uv*8.;vec2 g=abs(fract(g8+.5)-.5)/max(fwidth(g8),1e-4);float l=1.-min(min(g.x,g.y),1.);
  c=mix(c,vec4(1.,.48,.35,1.),l*.85*m);}
 o=c;}`,
  run(n, rt) {
    const inv = invert3(squareToQuad(quadOf(n)));
    const tg = tgt(rt, 'o');
    pass(prog('kose'), tg, n, [inTex(n, 0)], (pg) => {
      u3(pg, 'uR0', inv[0] ?? 1, inv[1] ?? 0, inv[2] ?? 0);
      u3(pg, 'uR1', inv[3] ?? 0, inv[4] ?? 1, inv[5] ?? 0);
      u3(pg, 'uR2', inv[6] ?? 0, inv[7] ?? 0, inv[8] ?? 1);
    });
    rt.out = tg.tex;
  },
  act(n) {
    PIN_KEYS.forEach((k, i) => (n.p[k] = DEF[i] ?? 0));
    commit();
  },
};
