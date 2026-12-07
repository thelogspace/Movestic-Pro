import type { GraphNode, NodeDef, Runtime } from '../../core/types';
import { gl } from '../../core/gl/context';
import { makeProgram, type Program } from '../../core/gl/program';
import { FH, VSQ } from '../../core/gl/glsl-common';
import { S as STATE, invalidate } from '../../core/state';
import { ui } from '../../core/bus';
import { t } from '../../core/i18n';
import { C, Code, I, N } from '../../graph/params';
import { inTex, pass, str, tgt } from '../../graph/evaluate';
import { local } from '../../graph/local-state';

/**
 * Özel Shader: kullanıcının yazdığı GLSL fragment gövdesi (ortak başlıkla: vUv, uRes, uTime, t0–t2, h0–h2,
 * yardımcılar asp/rot/hsv2rgb/fbm…). Dört kaydırıcı (u_a…u_d) ve bir renk (u_renk) her ayar gibi canlandırılabilir.
 * Yazarken her tuşta derlenmez: metin DEBOUNCE_MS boyunca değişmeyince derlenir. Hata olursa son çalışan sürüm
 * çizilmeye devam eder; hata satır numarası kullanıcının koduna göre düzeltilerek gösterilir.
 */
export const GLSL_DEFAULT = `// vUv: 0–1 koordinat · uTime: saniye · t0–t2: girişler (h0: bağlı mı)
// u_a … u_d: kaydırıcılar · u_renk: renk · o: çıkış rengi
void main() {
  vec2 p = asp(vUv);
  float r = length(p), a = atan(p.y, p.x);
  float w = sin(r * (12. + u_a * 40.) - uTime * 2. + sin(a * 6. + uTime) * u_b * 4.);
  vec3 col = mix(u_renk, hsv2rgb(vec3(r - uTime * .1, .7, 1.)), u_c) * (.5 + .5 * w);
  if (h0 > .5) col *= texture(t0, vUv).rgb * 1.6;
  o = vec4(col * (1. - smoothstep(.6, .9, r) * u_d), 1.);
}
`;

const DEBOUNCE_MS = 350;
const EXTRA = 'uniform float u_a,u_b,u_c,u_d;uniform vec3 u_renk;\n';
/** Ortak başlığın satır sayısı: hata satırları kullanıcının koduna göre kaydırılır. */
const HEAD_LINES = (FH + EXTRA).split('\n').length - 1;

/** Derleyici günlüğündeki "0:<satır>" numaralarını kullanıcı koduna çevirir. Saf fonksiyon. */
export function fixLog(log: string, offset = HEAD_LINES, line = (n: number) => `${n}:`): string {
  return log
    .replace(/ERROR:\s*0:(\d+):/g, (_, l: string) => line(Math.max(1, Number(l) - offset)))
    .split(String.fromCharCode(0))
    .join('')
    .trim()
    .slice(0, 400);
}

interface GState {
  pg: Program | null;
  src: string;
  pending: string;
  since: number;
}
const gs = (rt: Runtime) => local<GState>(rt, () => ({ pg: null, src: '', pending: '', since: 0 }));

function setWarn(n: GraphNode, rt: Runtime, msg: string | null): void {
  if (rt.warn === msg) return;
  rt.warn = msg;
  ui.setNodeError(n.id, msg);
  if (STATE.sel !== n.id) return;
  // paneli yeniden çizmeden (yazarken imleç kaybolmasın) hata satırını günceller
  const row = document.querySelector('#panel .row.code');
  if (!row) return;
  let p = row.querySelector('.cerr');
  if (msg) {
    if (!p) row.appendChild((p = Object.assign(document.createElement('p'), { className: 'cerr' })));
    p.textContent = msg;
  } else p?.remove();
}

function compile(n: GraphNode, rt: Runtime, st: GState, code: string): void {
  st.src = code;
  try {
    const pg = makeProgram(VSQ, FH + EXTRA + code);
    if (st.pg) gl.deleteProgram(st.pg.p);
    st.pg = pg;
    setWarn(n, rt, null);
  } catch (e) {
    const msg = e instanceof Error ? e.message.replace(/^Shader:\s*/, '') : String(e);
    setWarn(
      n,
      rt,
      fixLog(msg, HEAD_LINES, (l) => t('nodes.glsl.line', { n: l })),
    );
  }
}

export const customGlsl: NodeDef = {
  key: 'glsl',
  cat: 'fx',
  ab: 'Gl',
  isNew: true,
  ins: [I('img'), I('img'), I('img')],
  out: 'img',
  ps: [
    Code('kod', GLSL_DEFAULT),
    N('a', 0, 1, 0.3),
    N('b', 0, 1, 0.5),
    N('c', 0, 1, 0.5),
    N('d', 0, 1, 1),
    C('renk', '#ff7a59'),
  ],
  run(n, rt) {
    const st = gs(rt);
    const code = str(n, 'kod');
    const now = performance.now();
    if (!st.pg && !st.src) compile(n, rt, st, code);
    else if (code !== st.src) {
      if (code !== st.pending) {
        st.pending = code;
        st.since = now;
        setTimeout(invalidate, DEBOUNCE_MS + 30); // duraklatılmışken de derlensin
      }
      if (now - st.since >= DEBOUNCE_MS) compile(n, rt, st, code);
    }
    if (!st.pg) throw new Error(rt.warn ?? 'GLSL');
    const tg = tgt(rt, 'o');
    pass(st.pg, tg, n, [inTex(n, 0), inTex(n, 1), inTex(n, 2)]);
    rt.out = tg.tex;
  },
  dispose(rt) {
    const st = gs(rt);
    if (st.pg) gl.deleteProgram(st.pg.p);
    st.pg = null;
  },
};
