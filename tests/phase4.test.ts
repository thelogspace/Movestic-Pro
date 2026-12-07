import { describe, expect, it } from 'vitest';
import { OfflineAnalyser, fft, windowAt } from '../src/core/fft';
import { ZipWriter, crc32, dosTime } from '../src/export/zip';
import { encodeWav, sliceLoop } from '../src/export/wav';
import {
  DEFAULT_EXPORT,
  EXPORT_LIMITS,
  clampSettings,
  estimateBytes,
  frameCount,
  frameName,
  framesFolderName,
} from '../src/export/export-plan';
import { SUB_EDGES, subEdge } from '../src/nodes/particles/particles-node';
import { QUALITY, liveMaxQFor, resolutionFor } from '../src/core/state';
import { BANDS_HZ, bandBins, bandLevel, follow, onsetStep } from '../src/nodes/numbers/freq-band';

describe('fft', () => {
  it('finds the bin of a pure tone', () => {
    const n = 256;
    const re = new Float64Array(n);
    const im = new Float64Array(n);
    for (let i = 0; i < n; i++) re[i] = Math.sin((2 * Math.PI * 10 * i) / n);
    fft(re, im);
    let best = 0;
    for (let k = 1; k < n / 2; k++) if (Math.hypot(re[k]!, im[k]!) > Math.hypot(re[best]!, im[best]!)) best = k;
    expect(best).toBe(10);
    expect(Math.hypot(re[10]!, im[10]!)).toBeCloseTo(n / 2, 6);
  });

  it('matches the analyser byte format: silence is 0, a loud tone peaks near its bin', () => {
    const a = new OfflineAnalyser(1024, 0);
    const f = new Uint8Array(512);
    const w = new Uint8Array(1024);
    a.analyse(new Float32Array(1024), f, w);
    expect(Math.max(...f)).toBe(0);
    expect(w[0]).toBe(128);
    const s = new Float32Array(1024).map((_, i) => 0.8 * Math.sin((2 * Math.PI * 40 * i) / 1024));
    a.analyse(s, f, w);
    const peak = f.indexOf(Math.max(...f));
    expect(Math.abs(peak - 40)).toBeLessThanOrEqual(1);
    expect(f[peak]).toBeGreaterThan(200);
    expect(f[200]).toBeLessThan(f[peak]! / 2);
  });

  it('window wraps around a looping track and mixes channels', () => {
    const l = new Float32Array([1, 2, 3, 4]);
    const r = new Float32Array([3, 4, 5, 6]);
    const out = new Float32Array(3);
    windowAt([l, r], 1, 1, out); // ends at sample 1: samples -2,-1,0 → 2,3,0
    expect([...out]).toEqual([4, 5, 2]);
  });
});

describe('zip', () => {
  it('crc32 matches the standard check value', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  });

  it('writes a readable store-only archive', async () => {
    const z = new ZipWriter(new Date(2026, 11, 6, 12, 30, 10));
    z.add('a.txt', new TextEncoder().encode('merhaba'));
    z.add('klasör/b.bin', new Uint8Array([1, 2, 3]));
    const buf = new Uint8Array(await z.finish().arrayBuffer());
    const v = new DataView(buf.buffer);
    expect(v.getUint32(0, true)).toBe(0x04034b50);
    const e = buf.length - 22;
    expect(v.getUint32(e, true)).toBe(0x06054b50);
    expect(v.getUint16(e + 10, true)).toBe(2);
    const cd = v.getUint32(e + 16, true);
    expect(v.getUint32(cd, true)).toBe(0x02014b50);
    expect(z.entries).toBe(2);
    expect(new TextDecoder().decode(buf.subarray(30, 35))).toBe('a.txt');
    expect(new TextDecoder().decode(buf.subarray(35, 42))).toBe('merhaba');
  });

  it('dos time packs date fields', () => {
    const [, d] = dosTime(new Date(2026, 11, 6));
    expect(d >> 9).toBe(46);
    expect((d >> 5) & 15).toBe(12);
    expect(d & 31).toBe(6);
  });
});

describe('wav', () => {
  it('writes a valid 16-bit header and clips samples', () => {
    const b = encodeWav([new Float32Array([0, 1, -1, 2])], 48000);
    const v = new DataView(b.buffer);
    expect(new TextDecoder().decode(b.subarray(0, 4))).toBe('RIFF');
    expect(v.getUint32(24, true)).toBe(48000);
    expect(v.getUint32(40, true)).toBe(8);
    expect(v.getInt16(46, true)).toBe(32767);
    expect(v.getInt16(48, true)).toBe(-32768);
    expect(v.getInt16(50, true)).toBe(32767);
  });

  it('slices a looping track across its end', () => {
    const [c] = sliceLoop([new Float32Array([0, 1, 2, 3])], 1, 2, 5);
    expect([...c!]).toEqual([2, 3, 0, 1, 2]);
  });
});

describe('frame export plan', () => {
  it('frame mode allows cinema rates and 4K; video mode stays at 1080p', () => {
    const f = clampSettings({ mode: 1, fps: 24, q: 5 });
    expect(f.fps).toBe(24);
    expect(f.q).toBe(5);
    expect(clampSettings({ mode: 1, q: 5 }, 3).q).toBe(3);
    const v = clampSettings({ mode: 0, fps: 24, q: 5 });
    expect(v.fps).toBe(DEFAULT_EXPORT.fps);
    expect(v.q).toBe(EXPORT_LIMITS.maxQ);
    expect(clampSettings({ mode: 7 as 0 }).mode).toBe(0);
  });

  it('counts and names frames in order', () => {
    expect(frameCount({ sec: 10, fps: 24 })).toBe(240);
    expect(frameName(7)).toBe('kare_00007.png');
    expect(frameName(12345)).toBe('kare_12345.png');
    expect(framesFolderName(new Date(2026, 0, 2, 3, 4, 5), 1920, 1080, 30)).toBe(
      'ilmek-20260102-030405-1920x1080-30fps-png',
    );
  });

  it('frame size estimate grows with pixels and frames', () => {
    const s = clampSettings({ mode: 1, sec: 10, fps: 30, audio: false });
    expect(estimateBytes(s, 3840, 2160)).toBeGreaterThan(estimateBytes(s, 1920, 1080) * 3.9);
    expect(estimateBytes({ ...s, audio: true }, 1920, 1080)).toBeGreaterThan(estimateBytes(s, 1920, 1080));
  });

  it('live 4K on computers, 1080p cap on phones and small GPUs', () => {
    expect(QUALITY[liveMaxQFor(false, 16384)]).toBe(2160);
    expect(QUALITY[liveMaxQFor(true, 16384)]).toBe(1080);
    expect(QUALITY[liveMaxQFor(false, 2560)]).toBe(1440);
    expect(QUALITY[liveMaxQFor(false, 2048)]).toBe(1080);
    expect(resolutionFor(5, 0)).toEqual([3840, 2160]);
    expect(resolutionFor(4, 2)).toEqual([1440, 2560]);
  });
});

describe('sub-emitter layout', () => {
  it('clamps children per parent to the texture limit', () => {
    expect(subEdge(64, 12, 1024)).toBe(12);
    expect(subEdge(256, 8, 1024)).toBe(4);
    expect(subEdge(512, 4, 1024)).toBe(2);
    expect(subEdge(1024, 4, 512)).toBe(1);
    expect(SUB_EDGES.map((k) => k * k)).toEqual([1, 4, 16, 64, 144]);
  });
});

describe('frequency band', () => {
  it('maps Hz ranges to analyser bins', () => {
    expect(bandBins(60, 250, 48000, 1024)).toEqual([1, 6]);
    expect(bandBins(20, 60, 48000, 1024)).toEqual([0, 2]);
    expect(bandBins(6000, 30000, 48000, 1024)).toEqual([128, 512]);
    expect(bandBins(500, 400, 44100, 2048)).toEqual([18, 24]);
    expect(BANDS_HZ.every(([a, b]) => a < b)).toBe(true);
  });

  it('averages bins and follows with attack / release', () => {
    expect(bandLevel([255, 255, 0, 0], 0, 2)).toBe(1);
    expect(bandLevel([255, 255, 0, 0], 0, 4)).toBe(0.5);
    expect(follow(0, 1, 0.1, 0, 1)).toBe(1);
    const down = follow(1, 0, 0.1, 0, 1);
    expect(down).toBeGreaterThan(0.85);
    expect(down).toBeLessThan(1);
  });

  it('fires on a sudden rise and decays, but not on steady level', () => {
    const o = { avg: 0, env: 0, since: 1, prev: 0 };
    let fired = 0;
    for (let i = 0; i < 120; i++) if (onsetStep(o, 0.3, 1 / 60, 0.5, 0.3)) fired++;
    expect(fired).toBeLessThanOrEqual(1);
    expect(onsetStep(o, 0.9, 1 / 60, 0.5, 0.3)).toBe(true);
    expect(o.env).toBe(1);
    onsetStep(o, 0.3, 0.3, 0.5, 0.3);
    expect(o.env).toBeCloseTo(Math.exp(-1), 5);
  });
});
