import { describe, expect, it } from 'vitest';
import { parseObj } from '../src/nodes/three-d/obj';

describe('OBJ okuyucu', () => {
  const quad = `# kare
v 0 0 0
v 2 0 0
v 2 2 0
v 0 2 0
f 1 2 3 4
`;
  it('çokgeni yelpaze üçgenlemeyle böler, ortalar ve 0,5 yarı boya ölçekler', () => {
    const { mesh, tris } = parseObj(quad);
    expect(tris).toBe(2);
    expect(mesh.I).toEqual([0, 1, 2, 0, 2, 3]);
    const xs = mesh.P.filter((_, i) => i % 3 === 0);
    expect(Math.min(...xs)).toBeCloseTo(-0.5);
    expect(Math.max(...xs)).toBeCloseTo(0.5);
  });
  it('normal yoksa yüzey normalini hesaplar', () => {
    const { mesh } = parseObj(quad);
    for (let i = 0; i < mesh.N.length; i += 3)
      expect(mesh.N.slice(i, i + 3).map((x) => Math.round(x))).toEqual([0, 0, 1]);
  });
  it('v/vt/vn biçimini ve negatif indisleri okur, aynı köşeyi tekrar kullanır', () => {
    const src = `v 0 0 0\nv 1 0 0\nv 0 1 0\nvt 0.25 0.75\nvn 0 0 -2\nf -3/1/1 -2/1/1 -1/1/1\nf 1/1/1 2/1/1 3/1/1\n`;
    const { mesh, tris } = parseObj(src);
    expect(tris).toBe(2);
    expect(mesh.P.length).toBe(9);
    expect(mesh.U.slice(0, 2)).toEqual([0.25, 0.75]);
    expect(mesh.N.slice(0, 3)).toEqual([0, 0, -1]);
  });
  it('v//vn biçimi ve CRLF satır sonları', () => {
    const { tris, mesh } = parseObj('v 0 0 0\r\nv 1 0 0\r\nv 0 1 0\r\nvn 0 0 1\r\nf 1//1 2//1 3//1\r\n');
    expect(tris).toBe(1);
    expect(mesh.N.slice(0, 3)).toEqual([0, 0, 1]);
  });
  it('boş ya da bozuk dosyada hata verir', () => {
    expect(() => parseObj('merhaba')).toThrow();
    expect(() => parseObj('v 0 0 0\nf 1 2 3\n')).toThrow();
  });
});

describe('proje kimliği ve adı', () => {
  it('geçerli kimliği ve kırpılmış adı korur, geçersizi atar', async () => {
    const { normalize } = await import('../src/graph/project');
    const a = normalize({ nodes: [], wires: [], sid: 'abc123xyz', name: '  Benim   sahnem ' });
    expect(a.sid).toBe('abc123xyz');
    expect(a.name).toBe('Benim   sahnem');
    const b = normalize({ nodes: [], wires: [], sid: '../kötü', name: 42 });
    expect(b.sid).toBeUndefined();
    expect(b.name).toBeUndefined();
    expect(normalize({ nodes: [], wires: [], name: 'x'.repeat(200) }).name?.length).toBe(80);
  });
});
