import { describe, expect, it } from 'vitest';
import { LineSplitter, parseLine, serialFeed, serialValue } from '../src/core/serial';
import { mapRange } from '../src/nodes/numbers/serial-node';

describe('Seri kapı', () => {
  it('satırdaki sayıları sırayla okur', () => {
    expect(parseLine('512')).toEqual([512]);
    expect(parseLine('512,300,1')).toEqual([512, 300, 1]);
    expect(parseLine(' 12.5 ; -3\t7 ')).toEqual([12.5, -3, 7]);
    expect(parseLine('a0:512 a1:300')).toEqual([512, 300]);
    expect(parseLine('pot:1023,isik:-4.5')).toEqual([1023, -4.5]);
    expect(parseLine('merhaba')).toEqual([]);
    expect(parseLine('1e3')).toEqual([1000]);
  });

  it('akan metni satırlara böler, yarım satırı bekletir', () => {
    const s = new LineSplitter();
    expect(s.push('51')).toEqual([]);
    expect(s.push('2,30')).toEqual([]);
    expect(s.push('0\r\n7')).toEqual(['512,300']);
    expect(s.push('\n\n8\r')).toEqual(['7', '8']);
    // satır sonu hiç gelmezse tampon şişmez
    s.push('x'.repeat(5000));
    expect(s.push('\n')).toEqual([]);
  });

  it('son satırın sütunları okunur; sayısız satır eskiyi silmez', () => {
    serialFeed('10,20,30');
    expect(serialValue(1)).toBe(10);
    expect(serialValue(3)).toBe(30);
    expect(serialValue(4)).toBeNaN();
    serialFeed('hazir');
    expect(serialValue(2)).toBe(20);
  });

  it('aralığı 0–1e çevirir (ters aralık da)', () => {
    expect(mapRange(512, 0, 1023)).toBeCloseTo(0.5, 2);
    expect(mapRange(-5, 0, 1023)).toBe(0);
    expect(mapRange(2000, 0, 1023)).toBe(1);
    expect(mapRange(0, 1023, 0)).toBe(1);
    expect(mapRange(5, 3, 3)).toBe(0);
    expect(mapRange(NaN, 0, 1)).toBe(0);
  });
});
