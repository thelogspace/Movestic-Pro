import { describe, expect, it } from 'vitest';
import { ccMsg, clockBpm, midiClock, midiFeed, noteOff, noteOn } from '../src/core/midi';
import { clockTicks } from '../src/nodes/numbers/midi-out';

describe('MIDI çıkışı ve saati', () => {
  it('kanal mesajlarını doğru bayt dizisine çevirir', () => {
    expect(ccMsg(1, 7, 1)).toEqual([0xb0, 7, 127]);
    expect(ccMsg(16, 74, 0.5)).toEqual([0xbf, 74, 64]);
    expect(ccMsg(2, 1, 3)).toEqual([0xb1, 1, 127]);
    expect(noteOn(10, 36, 100)).toEqual([0x99, 36, 100]);
    expect(noteOn(1, 60, 0)).toEqual([0x90, 60, 1]); // hız 0 "nota kapa" sayılır: en az 1
    expect(noteOff(10, 36)).toEqual([0x89, 36, 0]);
  });

  it('saat vuruşu aralıklarından tempo', () => {
    const g = (bpm: number) => 60000 / (bpm * 24);
    expect(clockBpm(new Array<number>(24).fill(g(120)))).toBe(120);
    expect(clockBpm(new Array<number>(24).fill(g(87.5)))).toBe(87.5);
    expect(clockBpm([g(120), g(120)])).toBeNull(); // az veri
  });

  it('gelen saati sayar; başla sıfırlar, dur dondurur', () => {
    const step = 60000 / (128 * 24);
    let t = 1000;
    midiFeed([0xfa], t);
    for (let i = 0; i < 48; i++) midiFeed([0xf8], (t += step));
    let c = midiClock(t + 1);
    expect(c.bpm).toBeCloseTo(128, 0);
    expect(c.running).toBe(true);
    expect(c.beats).toBeGreaterThanOrEqual(2);
    expect(c.beats).toBeLessThan(2.05);
    midiFeed([0xfc], t + 2);
    for (let i = 0; i < 24; i++) midiFeed([0xf8], (t += step));
    c = midiClock(t + 1);
    expect(c.running).toBe(false);
    expect(c.beats).toBeCloseTo(2, 5);
    midiFeed([0xfa], t + 3);
    expect(midiClock(t + 4).beats).toBeCloseTo(0, 5);
    // saat kesilince akmıyor sayılır
    expect(midiClock(t + 5000).running).toBe(false);
  });

  it('saat vuruşlarını ileriye planlar, geride kalınca şimdiden başlar', () => {
    const step = 60000 / (120 * 24); // ≈ 20,8 ms
    const a = clockTicks(1000, 1000, 120, 100);
    expect(a.at.length).toBe(5);
    expect(a.at[1]).toBeCloseTo(1000 + step);
    expect(a.next).toBeCloseTo(1000 + 5 * step);
    // bir sonraki karede yalnız yeni pencereye düşenler
    const b = clockTicks(a.next, 1016, 120, 100);
    expect(b.at[0]).toBeCloseTo(a.next);
    expect(b.at.every((x) => x < 1116)).toBe(true);
    // sekme arkada kaldı (ör. 2 sn): eski vuruşlar yığılmaz
    const c = clockTicks(1000, 3000, 120, 100);
    expect(c.at[0]).toBe(3000);
    expect(c.at.length).toBe(5);
  });
});
