import { describe, expect, it } from 'vitest';
import { S } from '../src/core/state';
import { onTransport, type Transport } from '../src/core/audio-bus';
import {
  RATES,
  STEP_FPS,
  effectiveRate,
  nudgeRate,
  rateLabel,
  setRate,
  stepFrame,
  syncTransport,
} from '../src/live/transport';

describe('transport (play / pause, speed, frame step)', () => {
  it('speed snaps to the allowed list and nudges within it', () => {
    setRate(0.5);
    expect(S.rate).toBe(0.5);
    setRate(0.3);
    expect(S.rate).toBe(1);
    for (let i = 0; i < 10; i++) nudgeRate(-1);
    expect(S.rate).toBe(RATES[0]);
    for (let i = 0; i < 10; i++) nudgeRate(1);
    expect(S.rate).toBe(RATES[RATES.length - 1]);
    expect(rateLabel(0.25)).toMatch(/^0[.,]25×$/);
    setRate(1);
  });

  it('export always runs at normal speed', () => {
    setRate(0.25);
    S.exporting = true;
    expect(effectiveRate()).toBe(1);
    S.exporting = false;
    expect(effectiveRate()).toBe(0.25);
    setRate(1);
  });

  it('frame step pauses, moves time by one frame and tells media', () => {
    const got: Transport[] = [];
    const off = onTransport((tp) => got.push(tp));
    S.playing = true;
    S.time = 1;
    stepFrame(1);
    expect(S.playing).toBe(false);
    expect(S.time).toBeCloseTo(1 + 1 / STEP_FPS, 9);
    expect(S.stepDt).toBeCloseTo(1 / STEP_FPS, 9); // simülasyonlar bir kare ilerler
    expect(got.at(-1)?.step).toBeCloseTo(1 / STEP_FPS, 9);
    S.stepDt = 0;
    stepFrame(-1);
    expect(S.time).toBeCloseTo(1, 9);
    expect(S.stepDt).toBe(0); // geri adımda simülasyon ilerlemez
    S.time = 0;
    stepFrame(-1);
    expect(S.time).toBe(0); // sıfırın altına inmez
    off();
  });

  it('play / speed changes reach media once', () => {
    const got: Transport[] = [];
    const off = onTransport((tp) => got.push(tp));
    S.playing = true;
    setRate(0.5);
    syncTransport();
    syncTransport();
    expect(got.length).toBe(1);
    expect(got[0]).toEqual({ playing: true, rate: 0.5, step: 0 });
    setRate(1);
    syncTransport();
    off();
  });
});
