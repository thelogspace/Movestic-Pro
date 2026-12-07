import { describe, expect, it } from 'vitest';
import { channelValue, parseArtDmx, parseSacn, sacnGroup } from '../src/live/dmx-in';
import { artDmx } from '../src/live/artnet';

/** E1.31 veri paketi (belirtimdeki alan düzeniyle, elle). */
function sacnPacket(universe: number, data: number[], opts: { prio?: number; start?: number; options?: number } = {}) {
  const n = data.length;
  const u = new Uint8Array(126 + n);
  const dv = new DataView(u.buffer);
  dv.setUint16(0, 0x0010);
  dv.setUint16(2, 0);
  u.set([0x41, 0x53, 0x43, 0x2d, 0x45, 0x31, 0x2e, 0x31, 0x37, 0, 0, 0], 4);
  dv.setUint16(16, 0x7000 | (110 + n));
  dv.setUint32(18, 4);
  dv.setUint16(38, 0x7000 | (88 + n));
  dv.setUint32(40, 2);
  u.set(
    [...'ilmek-test'].map((c) => c.charCodeAt(0)),
    44,
  );
  u[108] = opts.prio ?? 100;
  u[111] = 7;
  u[112] = opts.options ?? 0;
  dv.setUint16(113, universe);
  dv.setUint16(115, 0x7000 | (11 + n));
  u[117] = 0x02;
  u[118] = 0xa1;
  dv.setUint16(119, 0);
  dv.setUint16(121, 1);
  dv.setUint16(123, n + 1);
  u[125] = opts.start ?? 0;
  u.set(data, 126);
  return u;
}

describe('DMX in: Art-Net', () => {
  it('reads our own ArtDmx output back (universe, length, data)', () => {
    const px = new Uint8Array(512).map((_, i) => i & 0xff);
    const pk = artDmx(0x123, 3, px);
    const f = parseArtDmx(pk);
    expect(f?.universe).toBe(0x123);
    expect(f?.data.length).toBe(512);
    expect(f?.data[0]).toBe(0);
    expect(f?.data[300]).toBe(300 & 0xff);
  });
  it('rejects other packets', () => {
    const pk = artDmx(0, 0, new Uint8Array(4));
    pk[9] = 0x20; // OpPoll
    expect(parseArtDmx(pk)).toBeNull();
    expect(parseArtDmx(new Uint8Array(10))).toBeNull();
  });
});

describe('DMX in: sACN E1.31', () => {
  it('reads universe, priority and slots after the start code', () => {
    const f = parseSacn(sacnPacket(7, [255, 128, 0, 1], { prio: 150 }));
    expect(f).not.toBeNull();
    expect(f?.universe).toBe(7);
    expect(f?.priority).toBe(150);
    expect(Array.from(f?.data ?? [])).toEqual([255, 128, 0, 1]);
  });
  it('skips non-dimmer start codes, terminated streams and foreign packets', () => {
    expect(parseSacn(sacnPacket(1, [1, 2], { start: 0xcc }))).toBeNull();
    expect(parseSacn(sacnPacket(1, [1, 2], { options: 0x40 }))).toBeNull();
    const bad = sacnPacket(1, [1, 2]);
    bad[5] = 0;
    expect(parseSacn(bad)).toBeNull();
  });
  it('maps universes to their multicast group', () => {
    expect(sacnGroup(1)).toBe('239.255.0.1');
    expect(sacnGroup(256 + 5)).toBe('239.255.1.5');
  });
});

describe('DMX in: channel value', () => {
  const d = new Uint8Array([0, 255, 128, 0x12, 0x34]);
  it('is 0–1, channels count from 1', () => {
    expect(channelValue(d, 2)).toBe(1);
    expect(channelValue(d, 3)).toBeCloseTo(128 / 255);
    expect(channelValue(d, 0)).toBe(0);
    expect(channelValue(d, 99)).toBe(0);
  });
  it('fine mode reads the channel and the next one as 16 bits', () => {
    expect(channelValue(d, 4, true)).toBeCloseTo(0x1234 / 65535);
  });
});
