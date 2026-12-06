import { describe, expect, it } from 'vitest';
import {
  DEFAULT_EXPORT,
  EXPORT_LIMITS,
  clampSettings,
  estimateBytes,
  exportFileName,
  formatBytes,
  pickMime,
  progressAt,
  videoBitrate,
} from '../src/export/export-plan';
import { resolutionFor } from '../src/core/state';
import { envelopeAt, risingEdge } from '../src/nodes/numbers/trigger';
import { lagStep, springStep } from '../src/nodes/numbers/smooth';

describe('export limits', () => {
  it('clamps duration, quality and fps into the allowed range', () => {
    const s = clampSettings({ sec: 999, q: 9, fps: 24 });
    expect(s.sec).toBe(EXPORT_LIMITS.maxSec);
    expect(s.q).toBe(EXPORT_LIMITS.maxQ);
    expect(s.fps).toBe(DEFAULT_EXPORT.fps);
    expect(clampSettings({ sec: -3 }).sec).toBe(EXPORT_LIMITS.minSec);
    expect(clampSettings(null)).toEqual(DEFAULT_EXPORT);
    expect(clampSettings({ sec: Number.NaN }).sec).toBe(DEFAULT_EXPORT.sec);
  });
  it('every preset duration is within limits', () => {
    for (const d of EXPORT_LIMITS.durations) expect(clampSettings({ sec: d }).sec).toBe(d);
  });
  it('bitrate grows with pixels and quality, within bounds', () => {
    const lo = videoBitrate(640, 360, 30, false);
    const hi = videoBitrate(1920, 1080, 60, true);
    expect(hi).toBeGreaterThan(lo);
    expect(lo).toBeGreaterThanOrEqual(1.5e6);
    expect(hi).toBeLessThanOrEqual(30e6);
  });
  it('size estimate is proportional to duration and adds audio', () => {
    const a = estimateBytes({ ...DEFAULT_EXPORT, sec: 10, audio: false }, 1280, 720);
    const b = estimateBytes({ ...DEFAULT_EXPORT, sec: 20, audio: false }, 1280, 720);
    expect(b).toBeCloseTo(a * 2, -2);
    expect(estimateBytes({ ...DEFAULT_EXPORT, sec: 10, audio: true }, 1280, 720)).toBeGreaterThan(a);
    expect(formatBytes(2_500_000)).toBe('2.5 MB');
  });
});

describe('format choice', () => {
  it('prefers MP4 with audio when available', () => {
    expect(pickMime(() => true, true)).toEqual({ mime: 'video/mp4;codecs=avc1.42E01F,mp4a.40.2', ext: 'mp4' });
  });
  it('falls back to WebM with Opus', () => {
    const r = pickMime((m) => m.startsWith('video/webm;codecs=vp9'), true);
    expect(r).toEqual({ mime: 'video/webm;codecs=vp9,opus', ext: 'webm' });
  });
  it('survives a throwing support check', () => {
    expect(
      pickMime(() => {
        throw new Error('x');
      }, false),
    ).toEqual({ mime: '', ext: 'webm' });
  });
  it('builds a descriptive file name', () => {
    expect(exportFileName(new Date(2026, 11, 6, 9, 5, 3), 'mp4', 1920, 1080, 15)).toBe(
      'ilmek-20261206-090503-1920x1080-15s.mp4',
    );
  });
  it('progress and seconds left', () => {
    expect(progressAt(2500, 10)).toEqual({ p: 0.25, left: 8 });
    expect(progressAt(12000, 10)).toEqual({ p: 1, left: 0 });
  });
});

describe('resolutionFor', () => {
  it('short edge is the quality, even sizes', () => {
    expect(resolutionFor(3, 0)).toEqual([1920, 1080]);
    expect(resolutionFor(2, 2)).toEqual([720, 1280]);
    expect(resolutionFor(1, 1)).toEqual([540, 540]);
  });
});

describe('trigger and smoothing', () => {
  it('envelope rises during attack and decays after', () => {
    expect(envelopeAt(-1, 0.1, 0.5)).toBe(0);
    expect(envelopeAt(0.05, 0.1, 0.5)).toBeCloseTo(0.5);
    expect(envelopeAt(0.1, 0.1, 0.5)).toBeCloseTo(1);
    expect(envelopeAt(0.6, 0.1, 0.5)).toBeLessThan(0.1);
  });
  it('rising edge needs to cross the threshold from below', () => {
    expect(risingEdge(0.2, 0.7, 0.5)).toBe(true);
    expect(risingEdge(0.6, 0.7, 0.5)).toBe(false);
    expect(risingEdge(0.49, 0.7, 0.5)).toBe(false); // histerezis
  });
  it('lag approaches the target, spring settles on it', () => {
    let y = 0;
    for (let i = 0; i < 120; i++) y = lagStep(y, 1, 1 / 60, 0.3);
    expect(y).toBeGreaterThan(0.99);
    expect(lagStep(0, 1, 1 / 60, 0)).toBe(1);
    let s: [number, number] = [0, 0];
    let peak = 0;
    for (let i = 0; i < 600; i++) {
      s = springStep(s[0], s[1], 1, 1 / 60, 120, 0.25);
      peak = Math.max(peak, s[0]);
    }
    expect(peak).toBeGreaterThan(1.05); // yaylanma
    expect(s[0]).toBeCloseTo(1, 2);
  });
});
