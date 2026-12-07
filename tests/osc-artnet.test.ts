import { describe, expect, it } from 'vitest';
import { decodeOsc, encodeOsc, oscMatch } from '../src/live/osc';
import { ARTNET_PORT, artDmx, dmxFromPixels, pixelOrder } from '../src/live/artnet';
import { parseHost, parseKopru } from '../src/live/bridge';
import { spread } from '../src/nodes/numbers/osc-node';

const bytes = (...a: number[]) => new Uint8Array(a);
const str = (u: Uint8Array) => Array.from(u, (c) => (c >= 32 && c < 127 ? String.fromCharCode(c) : '.')).join('');

describe('OSC', () => {
  it('belirtimdeki örnekle bayt bayt aynı kodlar', () => {
    // OSC 1.0 belirtimindeki örnek: "/oscillator/4/frequency" ,f 440.0
    const b = encodeOsc('/oscillator/4/frequency', [440]);
    expect(b.length).toBe(32);
    expect(str(b)).toBe('/oscillator/4/frequency.,f..C...');
    expect(Array.from(b.subarray(28))).toEqual([0x43, 0xdc, 0x00, 0x00]);
  });

  it('dört bayta tamamlar; sayı, tam sayı ve yazı gider gelir', () => {
    const b = encodeOsc('/a', [1.5, 7, 'merhaba', -3], true);
    expect(b.length % 4).toBe(0);
    expect(str(b.subarray(0, 4))).toBe('/a..');
    expect(str(b.subarray(4, 12))).toBe(',fisi...');
    const [m] = decodeOsc(b);
    expect(m).toEqual({ addr: '/a', args: [1.5, 7, 'merhaba', -3] });
    // ints=false: tam sayılar da float gider
    expect(str(encodeOsc('/a', [7]).subarray(4, 8))).toBe(',f..');
  });

  it('bundle içindeki mesajları (iç içe de) düzleştirir', () => {
    const m1 = encodeOsc('/x', [0.25]);
    const m2 = encodeOsc('/y', [2], true);
    const inner = bundle([m2]);
    const b = bundle([m1, inner]);
    expect(decodeOsc(b)).toEqual([
      { addr: '/x', args: [0.25] },
      { addr: '/y', args: [2] },
    ]);
  });

  it('başka türleri okur, bozuk paketi yutar', () => {
    // ,dTFs : double, true, false, string
    const parts = [
      ...pad('/t'),
      ...pad(',dTFs'),
      ...Array.from(new Uint8Array(new Float64Array([0]).buffer)), // 0 her uçta aynı
      ...pad('ok'),
    ];
    expect(decodeOsc(new Uint8Array(parts))).toEqual([{ addr: '/t', args: [0, 1, 0, 'ok'] }]);
    expect(decodeOsc(bytes(1, 2, 3))).toEqual([]);
    expect(decodeOsc(bytes(47, 97, 98, 99))).toEqual([]); // sonlanmamış adres
    expect(decodeOsc(new TextEncoder().encode('xyz\0'))).toEqual([]);
    // tür etiketi var ama sayı eksik
    expect(decodeOsc(new Uint8Array([...pad('/a'), ...pad(',f')]))).toEqual([]);
  });

  it('adres eşler: tam ya da sonda * ile önek', () => {
    expect(oscMatch('/a/1', '/a/1')).toBe(true);
    expect(oscMatch('/a/1', '/a/10')).toBe(false);
    expect(oscMatch('/fader/*', '/fader/3')).toBe(true);
    expect(oscMatch('/fader/*', '/knob/3')).toBe(false);
    expect(oscMatch('*', '/her/sey')).toBe(true);
  });

  it('gönderirken 0–1 değeri aralığa yayar', () => {
    expect(spread(0.5, 0, 127)).toBe(63.5);
    expect(spread(2, 10, 20)).toBe(20);
    expect(spread(0, 1, -1)).toBe(1);
  });
});

describe('Art-Net', () => {
  it('ArtDmx başlığı belirtime uyar', () => {
    const p = artDmx(0x123, 9, bytes(10, 20, 30));
    expect(str(p.subarray(0, 8))).toBe('Art-Net.');
    expect(p[8]).toBe(0x00); // OpCode 0x5000, küçük uçlu
    expect(p[9]).toBe(0x50);
    expect([p[10], p[11]]).toEqual([0, 14]); // sürüm
    expect(p[12]).toBe(9);
    expect([p[14], p[15]]).toEqual([0x23, 0x01]); // SubUni, Net
    expect([p[16], p[17]]).toEqual([0, 4]); // uzunluk çift sayıya yuvarlanır
    expect(Array.from(p.subarray(18))).toEqual([10, 20, 30, 0]);
    expect(artDmx(0, 1, new Uint8Array(600)).length).toBe(18 + 512);
    expect(ARTNET_PORT).toBe(6454);
  });

  it('piksel sırası: satır, yılan, alttan', () => {
    expect(pixelOrder(3, 2, false, false)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(pixelOrder(3, 2, true, false)).toEqual([0, 1, 2, 5, 4, 3]);
    expect(pixelOrder(3, 2, true, true)).toEqual([3, 4, 5, 2, 1, 0]);
  });

  it('GL okumasını (alt satır önce) üstten sıraya, renk sırasına çevirir', () => {
    // 2×2: GL alt satır [kırmızı, yeşil], üst satır [mavi, beyaz]
    const gl = bytes(255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 200, 200, 200, 255);
    const order = pixelOrder(2, 2, false, false);
    const [rgb] = dmxFromPixels(gl, 2, 2, order, 0, 1);
    expect(Array.from(rgb ?? [])).toEqual([0, 0, 255, 200, 200, 200, 255, 0, 0, 0, 255, 0]);
    const [grb] = dmxFromPixels(gl, 2, 2, order, 1, 1);
    expect(Array.from(grb ?? []).slice(0, 3)).toEqual([0, 0, 255]);
    expect(Array.from(grb ?? []).slice(6, 9)).toEqual([0, 255, 0]);
    const [w] = dmxFromPixels(gl, 2, 2, order, 3, 0.5);
    expect(Array.from(w ?? []).slice(4, 8)).toEqual([0, 0, 0, 100]); // beyaz → W kanalı, yarım parlaklık
    const [off] = dmxFromPixels(gl, 2, 2, order, 0, 1, 10);
    expect(Array.from(off ?? []).slice(0, 12)).toEqual(new Array(9).fill(0).concat([0, 0, 255]));
  });

  it('evrenlere böler; piksel iki evrene bölünmez', () => {
    const n = 200;
    const px = new Uint8Array(n * 4).fill(255);
    const unis = dmxFromPixels(px, n, 1, pixelOrder(n, 1, false, false), 0, 1);
    expect(unis.length).toBe(2);
    expect(unis[0]?.length).toBe(512);
    expect(unis[0]?.[509]).toBe(255); // 170. LED'in mavisi
    expect(unis[0]?.[510]).toBe(0); // kalan iki kanal boş
    expect(unis[1]?.length).toBe(30 * 3);
    const rgbw = dmxFromPixels(px, n, 1, pixelOrder(n, 1, false, false), 3, 1);
    expect(rgbw.length).toBe(2);
    expect(rgbw[1]?.length).toBe((200 - 128) * 4);
  });
});

describe('Köprü', () => {
  it('ip:kapı okur', () => {
    expect(parseHost('192.168.1.20:7000', 9000)).toEqual({ host: '192.168.1.20', port: 7000 });
    expect(parseHost(' 10.0.0.5 ', 6454)).toEqual({ host: '10.0.0.5', port: 6454 });
    expect(parseHost('localhost:8000', 1)).toEqual({ host: 'localhost', port: 8000 });
    expect(parseHost('1.2.3.4:70000', 1)).toBeNull();
    expect(parseHost('a b', 1)).toBeNull();
    expect(parseHost('', 1)).toBeNull();
  });
});

function pad(s: string): number[] {
  const b = Array.from(new TextEncoder().encode(s));
  b.push(0);
  while (b.length % 4) b.push(0);
  return b;
}
function bundle(msgs: Uint8Array[]): Uint8Array {
  const out = [...pad('#bundle'), 0, 0, 0, 0, 0, 0, 0, 1];
  for (const m of msgs) {
    out.push((m.length >> 24) & 255, (m.length >> 16) & 255, (m.length >> 8) & 255, m.length & 255);
    out.push(...m);
  }
  return new Uint8Array(out);
}

describe('network bridge pairing link', () => {
  const k = '0123456789abcdef0123456789abcdef';
  it('accepts ip:port~key and host names', () => {
    expect(parseKopru(`192.168.1.20:8091~${k}`)).toEqual({ h: '192.168.1.20:8091', k });
    expect(parseKopru(`studio-pc.local:8091~${k}`)).toEqual({ h: 'studio-pc.local:8091', k });
  });
  it('rejects a missing port, a bad key or extra text', () => {
    expect(parseKopru(`192.168.1.20~${k}`)).toBeNull();
    expect(parseKopru(`192.168.1.20:8091~${k.slice(1)}`)).toBeNull();
    expect(parseKopru(`192.168.1.20:8091~${k.toUpperCase()}`)).toBeNull();
    expect(parseKopru(`192.168.1.20:70000~${k}`)).toBeNull();
    expect(parseKopru(`evil.com/x:8091~${k}`)).toBeNull();
    expect(parseKopru(`a:1~${k}<script>`)).toBeNull();
  });
});
