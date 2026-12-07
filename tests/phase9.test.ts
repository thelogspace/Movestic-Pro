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

describe('MP4 paketleyici', () => {
  type Box = { type: string; start: number; size: number; kids: Box[] };
  const CONTAINERS = new Set(['moov', 'trak', 'mdia', 'minf', 'stbl', 'edts', 'dinf']);
  const join = (parts: Uint8Array[]) => {
    const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
    let o = 0;
    for (const p of parts) {
      out.set(p, o);
      o += p.length;
    }
    return out;
  };
  function parse(b: Uint8Array, from: number, to: number): Box[] {
    const dv = new DataView(b.buffer, b.byteOffset);
    const out: Box[] = [];
    for (let o = from; o < to;) {
      const size = dv.getUint32(o);
      const type = String.fromCharCode(...b.subarray(o + 4, o + 8));
      out.push({ type, start: o, size, kids: CONTAINERS.has(type) ? parse(b, o + 8, o + size) : [] });
      if (size < 8) throw new Error('bad box');
      o += size;
    }
    return out;
  }
  const find = (bs: Box[], path: string[]): Box | undefined => {
    let cur: Box | undefined;
    let list = bs;
    for (const p of path) {
      cur = list.find((x) => x.type === p);
      if (!cur) return undefined;
      list = cur.kids;
    }
    return cur;
  };
  const frame = (n: number, fill: number) => new Uint8Array(n).fill(fill);

  it('kutu ağacı doğru, moov başta, kaymalar örnek verisini gösteriyor', async () => {
    const { muxMp4 } = await import('../src/export/mp4-mux');
    const file = join(
      muxMp4({
        video: {
          width: 64,
          height: 36,
          fps: 30,
          avcC: Uint8Array.from([1, 0x64, 0, 0x28, 0xff, 0xe0, 0]),
          samples: [0, 1, 2, 3].map((i) => ({ data: frame(10 + i, 0xa0 + i), pts: (i * 1e6) / 30, key: i === 0 })),
        },
        audio: {
          codec: 'aac',
          sampleRate: 48000,
          channels: 2,
          config: Uint8Array.from([0x11, 0x90]),
          bitrate: 192000,
          samples: [0, 1, 2].map((i) => ({ data: frame(5, 0xc0 + i), frames: 1024 })),
        },
      }),
    );
    const top = parse(file, 0, file.length);
    expect(top.map((b) => b.type)).toEqual(['ftyp', 'moov', 'mdat']);
    const traks = find(top, ['moov'])?.kids.filter((k) => k.type === 'trak') ?? [];
    expect(traks.length).toBe(2);
    const dv = new DataView(file.buffer);
    for (const [ti, base, n] of [
      [0, 0xa0, 4],
      [1, 0xc0, 3],
    ] as const) {
      const stbl = find(traks[ti]?.kids ?? [], ['mdia', 'minf', 'stbl']);
      const stco = stbl?.kids.find((k) => k.type === 'stco');
      expect(stco).toBeTruthy();
      const cnt = dv.getUint32((stco?.start ?? 0) + 12);
      expect(cnt).toBe(n);
      for (let i = 0; i < n; i++) expect(file[dv.getUint32((stco?.start ?? 0) + 16 + i * 4)]).toBe(base + i);
    }
    // anahtar kare tablosu: yalnız 1. kare
    const stss = find(traks[0]?.kids ?? [], ['mdia', 'minf', 'stbl'])?.kids.find((k) => k.type === 'stss');
    expect(stss && dv.getUint32(stss.start + 12)).toBe(1);
    expect(stss && dv.getUint32(stss.start + 16)).toBe(1);
  });

  it('B kareleri: ctts ve düzenleme listesi yazılır, farklar negatif olmaz', async () => {
    const { muxMp4 } = await import('../src/export/mp4-mux');
    const pts = [0, 3, 1, 2].map((k) => (k * 1e6) / 30); // I P B B
    const file = join(
      muxMp4({
        video: {
          width: 64,
          height: 36,
          fps: 30,
          avcC: Uint8Array.from([1, 0x64, 0, 0x28, 0xff, 0xe0, 0]),
          samples: pts.map((p, i) => ({ data: frame(4, i), pts: p, key: i === 0 })),
        },
      }),
    );
    const top = parse(file, 0, file.length);
    const trak = find(top, ['moov', 'trak']);
    const stbl = find(trak?.kids ?? [], ['mdia', 'minf', 'stbl']);
    const ctts = stbl?.kids.find((k) => k.type === 'ctts');
    expect(ctts).toBeTruthy();
    expect(find(trak?.kids ?? [], ['edts'])).toBeTruthy();
  });

  it('runs ve AAC yapılandırması', async () => {
    const { aacConfig, runs } = await import('../src/export/mp4-mux');
    expect(runs([5, 5, 5, 2, 2, 5])).toEqual([
      [3, 5],
      [2, 2],
      [1, 5],
    ]);
    expect([...aacConfig(48000, 2)]).toEqual([0x11, 0x90]);
    expect([...aacConfig(44100, 2)]).toEqual([0x12, 0x10]);
  });
});

describe('H.264 düzeyi ve bit hızı ayarları', () => {
  it('çözünürlük ve kare hızına yeten en düşük düzey', async () => {
    const { avcCodecs, clampSettings, chosenVideoBitrate } = await import('../src/export/export-plan');
    expect(avcCodecs(1280, 720, 30)[0]).toBe('avc1.64001F');
    expect(avcCodecs(1920, 1080, 30)[0]).toBe('avc1.640028');
    expect(avcCodecs(1920, 1080, 60)[0]).toBe('avc1.64002A');
    expect(avcCodecs(3840, 2160, 30)[0]).toBe('avc1.640033');
    expect(avcCodecs(3840, 2160, 60)[0]).toBe('avc1.640034');
    const s = clampSettings({ mode: 2, vbr: 12, abr: 320, fps: 25 });
    expect([s.mode, s.vbr, s.abr, s.fps]).toEqual([2, 12, 320, 25]);
    const bad = clampSettings({ mode: 7 as never, vbr: 13, abr: 999 });
    expect([bad.mode, bad.vbr, bad.abr]).toEqual([0, 0, 192]);
    expect(chosenVideoBitrate({ vbr: 8, hq: true, fps: 30 }, 1920, 1080)).toBe(8e6);
  });
});
