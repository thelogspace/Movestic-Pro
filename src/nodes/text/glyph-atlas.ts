import { gl } from '../../core/gl/context';
import { setSampling } from '../../core/gl/target';
import { GlyphRasterizer, CUTOFF } from './glyph-sdf';

export const ATLAS_SIZE = 72;
const BUFFER = 14;
const RADIUS = 16;
const WIDTH = 1024;
const MAX_HEIGHT = 4096;

export interface AtlasGlyph {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
  w: number;
  h: number;
  ox: number;
  oy: number;
  adv: number;
}

/** Bir yazı tipi için SDF glif atlası (tek kanallı doku). Glifler gerektikçe eklenir. */
export class GlyphAtlas {
  readonly raster: GlyphRasterizer;
  readonly glyphs = new Map<string, AtlasGlyph>();
  tex: WebGLTexture | null = null;
  private data = new Uint8Array(WIDTH * 256);
  private height = 256;
  private x = 0;
  private y = 0;
  private row = 0;
  private dirty = false;
  /** büyük harf yüksekliği (atlas px), satırları ortalamak için */
  readonly capHeight: number;

  constructor(readonly font: string) {
    this.raster = new GlyphRasterizer(font, ATLAS_SIZE, BUFFER, RADIUS);
    const m = this.raster.ctx.measureText('H');
    this.capHeight = m.actualBoundingBoxAscent || ATLAS_SIZE * 0.7;
  }

  /** SDF kenar değeri (0..1) ve px cinsinden alan yarıçapı: shader bunlarla keskinlik hesaplar. */
  static readonly EDGE = 1 - CUTOFF;
  static readonly RADIUS = RADIUS;

  get(ch: string): AtlasGlyph {
    let g = this.glyphs.get(ch);
    if (!g) {
      g = this.add(ch);
      this.glyphs.set(ch, g);
    }
    return g;
  }

  measure(s: string): number {
    return this.raster.measure(s);
  }

  private add(ch: string): AtlasGlyph {
    const s = this.raster.draw(ch);
    if (this.x + s.w > WIDTH) {
      this.x = 0;
      this.y += this.row + 1;
      this.row = 0;
    }
    while (this.y + s.h > this.height && this.height < MAX_HEIGHT) {
      const next = new Uint8Array(WIDTH * this.height * 2);
      next.set(this.data);
      this.data = next;
      this.height *= 2;
    }
    if (this.y + s.h > this.height) return { u0: 0, v0: 0, u1: 0, v1: 0, w: 0, h: 0, ox: 0, oy: 0, adv: s.adv };
    for (let r = 0; r < s.h; r++) this.data.set(s.data.subarray(r * s.w, (r + 1) * s.w), (this.y + r) * WIDTH + this.x);
    const g: AtlasGlyph = {
      u0: this.x / WIDTH,
      v0: this.y,
      u1: (this.x + s.w) / WIDTH,
      v1: this.y + s.h,
      w: s.w,
      h: s.h,
      ox: s.ox,
      oy: s.oy,
      adv: s.adv,
    };
    this.x += s.w + 1;
    this.row = Math.max(this.row, s.h);
    this.dirty = true;
    return g;
  }

  /** v koordinatları satır cinsinden saklanır; doku yüksekliği değişebildiği için burada bölünür. */
  vScale(): number {
    return 1 / this.height;
  }

  upload(): WebGLTexture {
    if (this.tex && !this.dirty) return this.tex;
    if (!this.tex) {
      this.tex = gl.createTexture();
      if (!this.tex) throw new Error('GPU memory');
    }
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, WIDTH, this.height, 0, gl.RED, gl.UNSIGNED_BYTE, this.data);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    setSampling(gl.LINEAR, gl.CLAMP_TO_EDGE);
    this.dirty = false;
    return this.tex;
  }
}

const ATLASES = new Map<string, GlyphAtlas>();

/** Yazı tipi başına tek atlas (bütün Yazı modülleri paylaşır). */
export function atlasFor(font: string): GlyphAtlas {
  let a = ATLASES.get(font);
  if (!a) {
    a = new GlyphAtlas(font);
    ATLASES.set(font, a);
  }
  return a;
}
