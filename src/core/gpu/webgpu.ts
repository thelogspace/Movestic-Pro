/**
 * WebGPU erişimi (tarayıcının kendi API'si). TypeScript'in DOM tiplerinde WebGPU yok; dış tip paketi
 * eklememek için yalnız kullandığımız kısmın tipleri burada (W3C WebGPU belirtimindeki adlarla) yazıldı.
 * Aygıt bir kez, ilk isteyen modülde, yüksek performans kartından istenir; kaybolursa sonraki istekte yeniden.
 */
export type Desc = Record<string, unknown>;

export interface WBuffer {
  destroy(): void;
}
export interface WTexture {
  createView(d?: Desc): WView;
  destroy(): void;
}
export type WView = object;
export type WSampler = object;
export type WBindGroup = object;
export interface WPipeline {
  getBindGroupLayout(i: number): object;
}
export interface WShader {
  getCompilationInfo(): Promise<{ messages: readonly { type: string; message: string; lineNum: number }[] }>;
}
export interface WPass {
  setPipeline(p: WPipeline): void;
  setBindGroup(i: number, g: WBindGroup): void;
  draw(v: number, i?: number): void;
  dispatchWorkgroups(x: number, y?: number, z?: number): void;
  setBlendConstant(c: number[]): void;
  end(): void;
}
export interface WEncoder {
  beginRenderPass(d: Desc): WPass;
  beginComputePass(d?: Desc): WPass;
  finish(): object;
}
export interface WQueue {
  writeBuffer(b: WBuffer, offset: number, data: BufferSource): void;
  submit(cmds: object[]): void;
}
export interface WDevice {
  readonly queue: WQueue;
  readonly lost: Promise<{ message: string }>;
  readonly limits: { maxStorageBufferBindingSize: number; maxBufferSize: number };
  createBuffer(d: Desc): WBuffer;
  createTexture(d: Desc): WTexture;
  createSampler(d?: Desc): WSampler;
  createShaderModule(d: Desc): WShader;
  createComputePipeline(d: Desc): WPipeline;
  createRenderPipeline(d: Desc): WPipeline;
  createBindGroup(d: Desc): WBindGroup;
  createCommandEncoder(): WEncoder;
}
export interface WCanvasContext {
  configure(d: Desc): void;
  getCurrentTexture(): WTexture;
}
interface WAdapter {
  requestDevice(d?: Desc): Promise<WDevice>;
  readonly limits: { maxStorageBufferBindingSize: number; maxBufferSize: number };
}
interface WGpu {
  requestAdapter(d?: Desc): Promise<WAdapter | null>;
  getPreferredCanvasFormat(): string;
}

/** Belirtimdeki kullanım bayrakları (GPUBufferUsage / GPUTextureUsage). */
export const BUF = { COPY_DST: 0x08, VERTEX: 0x20, UNIFORM: 0x40, STORAGE: 0x80 } as const;
export const TEX = { TEXTURE_BINDING: 0x04, RENDER_ATTACHMENT: 0x10 } as const;

const gpu = (): WGpu | null => (navigator as unknown as { gpu?: WGpu }).gpu ?? null;
export const webgpuAvailable = (): boolean => !!gpu() && typeof OffscreenCanvas !== 'undefined';
export const canvasFormat = (): string => gpu()?.getPreferredCanvasFormat() ?? 'bgra8unorm';

let pending: Promise<WDevice | null> | null = null;
let device: WDevice | null = null;
/** Aygıt kaybolunca artan sayaç: modüller kaynaklarını yeniden kurar. */
export let deviceEpoch = 0;

/** Aygıtı ister (bir kez); destek yoksa ya da kart vermezse null. */
export function getDevice(): Promise<WDevice | null> {
  if (device) return Promise.resolve(device);
  if (pending) return pending;
  const g = gpu();
  if (!g) return Promise.resolve(null);
  pending = (async () => {
    try {
      const ad = await g.requestAdapter({ powerPreference: 'high-performance' });
      if (!ad) return null;
      const d = await ad.requestDevice({
        requiredLimits: {
          maxStorageBufferBindingSize: Math.min(ad.limits.maxStorageBufferBindingSize, 256 * 1024 * 1024),
          maxBufferSize: Math.min(ad.limits.maxBufferSize, 256 * 1024 * 1024),
        },
      });
      device = d;
      void d.lost.then(() => {
        device = null;
        pending = null;
        deviceEpoch++;
      });
      return d;
    } catch {
      return null; // kart yok / reddetti: bu oturumda yeniden denenmez (her karede sormasın)
    }
  })();
  return pending;
}

/** Hazırsa aygıt (beklemeden). */
export const deviceNow = (): WDevice | null => device;
