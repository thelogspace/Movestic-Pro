/** WebGL2 bağlamı ve cihaz yetenekleri. Tek bağlam: önizleme tuvali. */
export let gl: WebGL2RenderingContext;

export interface Caps {
  /** modül çıkış dokularının biçimi */
  internal: number;
  type: number;
  /** 16-bit kayan nokta çıkış */
  half: boolean;
  /** parçacık durumu için en iyi kayan nokta biçimi (yoksa null) */
  stateInternal: number | null;
  stateType: number;
  maxTex: number;
  /** ekran kartının adı (tarayıcı gizlerse genel ad) */
  gpu: string;
  gpuKind: GpuKind;
}
export type GpuKind = 'soft' | 'integrated' | 'discrete' | 'unknown';

/** Ekran kartı adından türü: yazılım (işlemciyle çizim), tümleşik ya da harici. */
export function gpuKind(name: string): GpuKind {
  const s = name.toLowerCase();
  if (/swiftshader|llvmpipe|softpipe|software|basic render|microsoft basic/.test(s)) return 'soft';
  if (/nvidia|geforce|rtx|gtx|quadro|radeon rx|radeon pro|arc\(tm\) a|arc a\d/.test(s)) return 'discrete';
  if (/intel|uhd|iris|mali|adreno|apple|powervr|vivante|radeon\(tm\) graphics|radeon graphics|vega \d/.test(s))
    return 'integrated';
  return 'unknown';
}

function gpuName(): string {
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const raw = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  // ANGLE (Vendor, Ad Direct3D11 vs_5_0 ps_5_0, D3D11) → Ad
  const s = String(raw ?? '');
  const m = /^ANGLE \([^,]*,\s*(.+?)(?:\s+Direct3D|\s+\(0x|,|\)$)/.exec(s);
  return (m?.[1] ?? s).trim() || '?';
}
export let caps: Caps;
export let QUAD: WebGLVertexArrayObject;
export let EMPTY: WebGLTexture;

function canRender(internal: number, format: number, type: number): boolean {
  const t = gl.createTexture();
  const f = gl.createFramebuffer();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, internal, 4, 4, 0, format, type, null);
  gl.bindFramebuffer(gl.FRAMEBUFFER, f);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
  const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.deleteFramebuffer(f);
  gl.deleteTexture(t);
  return ok;
}

export function createContext(canvas: HTMLCanvasElement): boolean {
  const c = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    premultipliedAlpha: false,
    preserveDrawingBuffer: false,
    powerPreference: 'high-performance',
  });
  if (!c) return false;
  gl = c;
  const fullFloat = !!gl.getExtension('EXT_color_buffer_float');
  const halfFloat = fullFloat || !!gl.getExtension('EXT_color_buffer_half_float');
  const half = halfFloat && canRender(gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT);
  caps = {
    internal: half ? gl.RGBA16F : gl.RGBA8,
    type: half ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE,
    half,
    stateInternal: null,
    stateType: gl.FLOAT,
    maxTex: gl.getParameter(gl.MAX_TEXTURE_SIZE) as number,
    gpu: '',
    gpuKind: 'unknown',
  };
  caps.gpu = gpuName();
  caps.gpuKind = gpuKind(caps.gpu);
  if (fullFloat && canRender(gl.RGBA32F, gl.RGBA, gl.FLOAT)) {
    caps.stateInternal = gl.RGBA32F;
    caps.stateType = gl.FLOAT;
  } else if (half) {
    caps.stateInternal = gl.RGBA16F;
    caps.stateType = gl.HALF_FLOAT;
  }

  const vao = gl.createVertexArray();
  if (!vao) return false;
  QUAD = vao;
  gl.bindVertexArray(QUAD);
  const b = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, b);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);

  const e = gl.createTexture();
  if (!e) return false;
  EMPTY = e;
  gl.bindTexture(gl.TEXTURE_2D, EMPTY);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  gl.disable(gl.BLEND);
  return true;
}
