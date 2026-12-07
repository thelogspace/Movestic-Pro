import { build, type Template, type TNode, type TWire } from './build';
import type { ProjectFile } from '../graph/project';

/**
 * 3B mapping ve takip örnekleri. Mapping sahnelerinde Render kamerası "Projektör (kalibre)": örnek, yörünge
 * kamerasının görüntüsüyle açılır; gerçek nesneye uydurmak için "Kalibre et" ile noktalar sürüklenir.
 * Geometri dönmez (dhiz 0): gerçek nesne de durur.
 */
const MAP_CAM = { kam: 1, aci: 32, yuk: 24, mes: 4.6, arka: '#000000', ort: 0.08, kenar: 0 };
const geo = (k: string, sek: number, extra: Record<string, number | string> = {}): TNode => [
  k,
  'geometri',
  0,
  40,
  { sek, dhiz: 0, ry: 0, renk: '#ffffff', boy: 1.5, ...extra },
];
const rnd = (k: string, x: number, p: Record<string, number | string>): TNode => [
  k,
  'render',
  x,
  40,
  { ...MAP_CAM, ...p },
];

export const MAPPING: Template[] = [
  {
    key: 'map_cube_edges',
    cat: 'mapping',
    g: () =>
      build(
        [
          geo('g', 0),
          rnd('r', 220, { mfx: 7, mkal: 0.12, mkar: 1, mrenk: '#bfe9ff' }),
          ['pr', 'parlama', 440, 40, { esik: 0.2, rad: 10, guc: 1.6 }],
          ['o', 'cikis', 660, 40, {}],
        ],
        [
          ['g', 'r', 0],
          ['r', 'pr', 0],
          ['pr', 'o', 0],
        ],
      ),
  },
  {
    key: 'map_cube_scan',
    cat: 'mapping',
    g: () =>
      build(
        [
          geo('g', 0),
          rnd('r', 220, { mfx: 1, mhiz: 0.8, mkal: 0.08, mkar: 0.9, mrenk: '#57d7ff', meksen: 0 }),
          ['pr', 'parlama', 440, 40, { esik: 0.3, rad: 14, guc: 1.4 }],
          ['o', 'cikis', 660, 40, {}],
        ],
        [
          ['g', 'r', 0],
          ['r', 'pr', 0],
          ['pr', 'o', 0],
        ],
      ),
  },
  {
    key: 'map_face_flash',
    cat: 'mapping',
    g: () =>
      build(
        [
          geo('g', 0),
          rnd('r', 220, { mfx: 4, mhiz: 1.4, mkal: 0.05, mkar: 1, mrenk: '#ff4fd8' }),
          ['o', 'cikis', 440, 40, {}],
        ],
        [
          ['g', 'r', 0],
          ['r', 'o', 0],
        ],
      ),
  },
  {
    key: 'map_audio_fill',
    cat: 'mapping',
    tags: ['ses'],
    g: () =>
      build(
        [
          geo('g', 3, { boy: 1.3 }),
          ['s', 'ses', 0, 220, { bant: 1, kaz: 2.5, yum: 0.6 }],
          rnd('r', 220, { mfx: 2, mkal: 0.06, mkar: 0.85, mrenk: '#ffb347', meksen: 0 }),
          ['pr', 'parlama', 440, 40, { esik: 0.35, rad: 12, guc: 1.2 }],
          ['o', 'cikis', 660, 40, {}],
        ],
        [
          ['g', 'r', 0],
          ['s', 'r', 'mdol', 0, 1],
          ['r', 'pr', 0],
          ['pr', 'o', 0],
        ],
      ),
  },
  {
    key: 'map_sphere_grid',
    cat: 'mapping',
    g: () =>
      build(
        [
          geo('g', 1, { boy: 1.4 }),
          rnd('r', 220, { mfx: 3, mbol: 0.35, mkal: 0.12, mkar: 1, mhiz: 0.6, mrenk: '#7dffb0' }),
          ['o', 'cikis', 440, 40, {}],
        ],
        [
          ['g', 'r', 0],
          ['r', 'o', 0],
        ],
      ),
  },
  {
    key: 'map_column_rings',
    cat: 'mapping',
    g: () =>
      build(
        [
          geo('g', 3, { boy: 1.6 }),
          rnd('r', 220, { mfx: 5, mhiz: 0.9, mkal: 0.1, mkar: 1, mrenk: '#ffe66d' }),
          ['pr', 'parlama', 440, 40, { esik: 0.25, rad: 18, guc: 1.5 }],
          ['o', 'cikis', 660, 40, {}],
        ],
        [
          ['g', 'r', 0],
          ['r', 'pr', 0],
          ['pr', 'o', 0],
        ],
      ),
  },
  {
    key: 'map_noise_flow',
    cat: 'mapping',
    g: () =>
      build(
        [
          geo('g', 0),
          rnd('r', 220, { mfx: 6, mbol: 0.6, mkal: 0.1, mhiz: 0.5, mkar: 0.95, mrenk: '#9d7bff' }),
          ['pr', 'parlama', 440, 40, { esik: 0.3, rad: 16, guc: 1.1 }],
          ['o', 'cikis', 660, 40, {}],
        ],
        [
          ['g', 'r', 0],
          ['r', 'pr', 0],
          ['pr', 'o', 0],
        ],
      ),
  },
  {
    key: 'map_project_content',
    cat: 'mapping',
    g: () =>
      build(
        [
          geo('g', 0),
          ['fr', 'hucre', 0, 220, { mod: 2, olc: 5, hiz: 0.6 }],
          rnd('r', 220, { gol: 4, kap: 2, mfx: 0 }),
          ['o', 'cikis', 440, 40, {}],
        ],
        [
          ['g', 'r', 0],
          ['fr', 'r', 3],
          ['r', 'o', 0],
        ],
      ),
  },
  {
    key: 'map_torus_triplanar',
    cat: 'mapping',
    g: () =>
      build(
        [
          geo('g', 2, { boy: 1.4, rx: 60 }),
          ['hc', 'hucre', 0, 220, { mod: 2, olc: 4, hiz: 0.4 }],
          rnd('r', 220, { gol: 0, kap: 1, ort: 0.25, mfx: 8, mhiz: 0.7, mkal: 0.2, mkar: 0.4, mrenk: '#ffd39a' }),
          ['o', 'cikis', 440, 40, {}],
        ],
        [
          ['g', 'r', 0],
          ['hc', 'r', 3],
          ['r', 'o', 0],
        ],
      ),
  },
  {
    key: 'map_depth_contours',
    cat: 'mapping',
    g: () =>
      build(
        [
          geo('g', 1, { boy: 1.4 }),
          rnd('r', 220, { gol: 7 }),
          ['ds', 'desen', 220, 220, { tip: 0, sik: 30, kal: 0.2, spd: 0.4, ang: 90, c1: '#ffffff', c2: '#000000' }],
          ['k', 'kaydir', 440, 40, { mod: 2, mik: 0.5 }],
          ['m', 'karistir', 660, 40, { mod: 2, mik: 1 }],
          ['o', 'cikis', 880, 40, {}],
        ],
        [
          ['g', 'r', 0],
          ['ds', 'k', 0],
          ['r', 'k', 1],
          ['k', 'm', 0],
          ['r', 'm', 1],
          ['m', 'o', 0],
        ],
      ),
  },
  {
    key: 'map_curved_wall',
    cat: 'mapping',
    g: () =>
      build(
        [
          ['gr', 'gradyan', 0, 40, {}],
          ['gu', 'gurultu', 0, 220, { tip: 1, olc: 3, spd: 0.4, renk: 1 }],
          ['m', 'karistir', 220, 40, { mod: 3, mik: 0.8 }],
          [
            'w',
            'izgarab',
            440,
            40,
            {
              nok: 0,
              pts: '0.0600,0.1000;0.5000,0.0200;0.9400,0.1000;0.0300,0.5000;0.5000,0.4600;0.9700,0.5000;0.0600,0.9000;0.5000,0.9800;0.9400,0.9000',
            },
          ],
          ['o', 'cikis', 660, 40, {}],
        ],
        [
          ['gr', 'm', 0],
          ['gu', 'm', 1],
          ['m', 'w', 0],
          ['w', 'o', 0],
        ],
      ),
  },
  {
    key: 'map_windows_mask',
    cat: 'mapping',
    g: () =>
      build(
        [
          ['hc', 'hucre', 0, 40, { mod: 2, olc: 5, hiz: 0.5 }],
          ['m1', 'cokmaske', 220, 40, { yum: 0.004, pts: '0.1000,0.1500;0.4200,0.1500;0.4200,0.8500;0.1000,0.8500' }],
          [
            'm2',
            'cokmaske',
            220,
            220,
            { yum: 0.004, pts: '0.5800,0.1500;0.9000,0.1500;0.9000,0.6000;0.7400,0.8500;0.5800,0.6000' },
          ],
          ['k', 'karistir', 440, 40, { mod: 1, mik: 1 }],
          ['o', 'cikis', 660, 40, {}],
        ],
        [
          ['hc', 'm1', 0],
          ['hc', 'm2', 0],
          ['m1', 'k', 0],
          ['m2', 'k', 1],
          ['k', 'o', 0],
        ],
      ),
  },
  {
    key: 'map_align_blend',
    cat: 'mapping',
    g: () =>
      build(
        [
          ['td', 'testdesen', 0, 40, { tip: 0, hucre: 12 }],
          ['w', 'izgarab', 220, 40, { nok: 1, hsag: 0.18, hgam: 2.2 }],
          ['o', 'cikis', 440, 40, {}],
        ],
        [
          ['td', 'w', 0],
          ['w', 'o', 0],
        ],
      ),
  },
];

/** Geniş perde oranıyla kurulan örnek (4: 32:9, 5: 48:9). */
const wide = (a: number, nodes: TNode[], wires: TWire[]): ProjectFile => {
  const g = build(nodes, wires);
  g.res.a = a;
  return g;
};

/** Bölme modülleri: aynı kaynağı n parçaya ayırıp her parçayı ayrı Çıkış'a (projektöre) gönderir. */
const splitTo = (
  src: string,
  x: number,
  pieces: number,
  p: Record<string, number | string>,
): { nodes: TNode[]; wires: [string, string, number][] } => {
  const nodes: TNode[] = [];
  const wires: [string, string, number][] = [];
  for (let i = 0; i < pieces; i++) {
    nodes.push([`b${i}`, 'bolme', x, 40 + i * 180, { ...p, sira: i + 1 }]);
    nodes.push([`o${i}`, 'cikis', x + 220, 40 + i * 180, {}]);
    wires.push([src, `b${i}`, 0], [`b${i}`, `o${i}`, 0]);
  }
  return { nodes, wires };
};

/** Çoklu çıkış (çoklu projektör): her Çıkış ayrı ekrana gönderilir ("Ekrana gönder" → "Her çıkışı ayrı ekrana"). */
export const MULTI: Template[] = [
  {
    key: 'multi_wide_two',
    cat: 'mapping',
    g: () => {
      const s = splitTo('pr', 440, 2, { kip: 0, sut: 2, ortus: 0.15, harman: 1, hgam: 2.2 });
      return wide(
        4,
        [
          ['fr', 'fraktal', 0, 40, { tip: 0, jre: -0.8, jim: 0.156, hiz: 0.3, iter: 128, tek: 2.5, ton: 0.55 }],
          ['pr', 'parlama', 220, 40, { esik: 0.4, rad: 10, guc: 1.1 }],
          ...s.nodes,
        ],
        [['fr', 'pr', 0], ...s.wires],
      );
    },
  },
  {
    key: 'multi_three_setup',
    cat: 'mapping',
    g: () => {
      const s = splitTo('td', 220, 3, { kip: 0, sut: 3, ortus: 0.12, harman: 1, bolgeler: 1 });
      return wide(5, [['td', 'testdesen', 0, 40, { tip: 2, hucre: 6 }], ...s.nodes], s.wires);
    },
  },
  {
    key: 'multi_grid_four',
    cat: 'mapping',
    g: () => {
      const s = splitTo('rh', 440, 4, { kip: 2, sut: 2, sat: 2, ortus: 0.1, harman: 1 });
      return build(
        [
          ['gu', 'gurultu', 0, 40, { tip: 1, olc: 3, spd: 0.4, renk: 1 }],
          ['rh', 'renkharita', 220, 40, { pal: 3, karis: 0.6 }],
          ...s.nodes,
        ],
        [['gu', 'rh', 0], ...s.wires],
      );
    },
  },
  {
    key: 'multi_two_surfaces',
    cat: 'mapping',
    g: () =>
      build(
        [
          geo('g', 0),
          rnd('r', 220, { mfx: 7, mkal: 0.12, mkar: 1, mrenk: '#bfe9ff' }),
          ['pr', 'parlama', 440, 40, { esik: 0.2, rad: 10, guc: 1.6 }],
          ['o', 'cikis', 660, 40, {}],
          ['pc', 'parcacik', 220, 260, {}],
          ['m', 'cokmaske', 440, 260, { yum: 0.03 }],
          ['o2', 'cikis', 660, 260, {}],
        ],
        [
          ['g', 'r', 0],
          ['r', 'pr', 0],
          ['pr', 'o', 0],
          ['pc', 'm', 0],
          ['m', 'o2', 0],
        ],
      ),
  },
];

/** Kamera ile takip örnekleri. */
export const TRACKING: Template[] = [
  {
    key: 'track_hand_particles',
    cat: 'takip',
    tags: ['kamera'],
    g: () =>
      build(
        [
          ['k', 'kamera', 0, 40, {}],
          ['t', 'takip', 220, 40, { tip: 2, gor: 2, yum: 0.6 }],
          ['vx', 'takipv', 220, 220, { veri: 0 }],
          ['vy', 'takipv', 220, 340, { veri: 1 }],
          ['p', 'parcacik', 440, 220, { oran: 2500, eboy: 0.08 }],
          ['m', 'karistir', 660, 40, { mod: 1, mik: 1 }],
          ['o', 'cikis', 880, 40, {}],
        ],
        [
          ['k', 't', 0],
          ['t', 'vx', 0],
          ['t', 'vy', 0],
          ['vx', 'p', 'ex', -1.6, 1.6],
          ['vy', 'p', 'ey', -0.9, 0.9],
          ['t', 'm', 0],
          ['p', 'm', 1],
          ['m', 'o', 0],
        ],
      ),
  },
  {
    key: 'track_motion_glow',
    cat: 'takip',
    tags: ['kamera'],
    g: () =>
      build(
        [
          ['k', 'kamera', 0, 40, {}],
          ['t', 'takip', 220, 40, { tip: 0, gor: 1, adet: 4 }],
          ['gb', 'geribesleme', 440, 40, { son: 0.92, zoom: 1.008, don: 0.3, ton: 2 }],
          ['pr', 'parlama', 660, 40, { esik: 0.3, rad: 16, guc: 1.4 }],
          ['o', 'cikis', 880, 40, {}],
        ],
        [
          ['k', 't', 0],
          ['t', 'gb', 0],
          ['gb', 'pr', 0],
          ['pr', 'o', 0],
        ],
      ),
  },
  {
    key: 'track_color_follow',
    cat: 'takip',
    tags: ['kamera'],
    g: () =>
      build(
        [
          ['k', 'kamera', 0, 40, {}],
          ['t', 'takip', 220, 40, { tip: 3, hedef: '#e8322e', tol: 0.25 }],
          ['vx', 'takipv', 220, 220, { veri: 0 }],
          ['vy', 'takipv', 220, 340, { veri: 1 }],
          ['vb', 'takipv', 220, 460, { veri: 2, carp: 3 }],
          ['s', 'sekil', 440, 220, { sek: 1, cizgi: 1, kal: 0.02 }],
          ['m', 'karistir', 660, 40, { mod: 1, mik: 1 }],
          ['o', 'cikis', 880, 40, {}],
        ],
        [
          ['k', 't', 0],
          ['t', 'vx', 0],
          ['t', 'vy', 0],
          ['t', 'vb', 0],
          ['vx', 's', 'px', -1, 1],
          ['vy', 's', 'py', -1, 1],
          ['vb', 's', 'boy', 0.1, 1.2],
          ['k', 'm', 0],
          ['s', 'm', 1],
          ['m', 'o', 0],
        ],
      ),
  },
  {
    key: 'track_person_head',
    cat: 'takip',
    tags: ['kamera'],
    g: () =>
      build(
        [
          ['k', 'kamera', 0, 40, {}],
          ['t', 'takip', 220, 40, { tip: 1, gor: 0 }],
          ['hx', 'takipv', 220, 220, { veri: 6 }],
          ['hy', 'takipv', 220, 340, { veri: 7 }],
          ['y', 'yazi', 440, 220, { metin: 'ilmek', boy: 0.18 }],
          ['d', 'donustur', 660, 220, {}],
          ['m', 'karistir', 880, 40, { mod: 1, mik: 1 }],
          ['o', 'cikis', 1100, 40, {}],
        ],
        [
          ['k', 't', 0],
          ['t', 'hx', 0],
          ['t', 'hy', 0],
          ['y', 'd', 0],
          ['hx', 'd', 'px', -1, 1],
          ['hy', 'd', 'py', -0.85, 1.15],
          ['t', 'm', 0],
          ['d', 'm', 1],
          ['m', 'o', 0],
        ],
      ),
  },
  {
    key: 'track_object_zoom',
    cat: 'takip',
    tags: ['kamera'],
    g: () =>
      build(
        [
          ['k', 'kamera', 0, 40, {}],
          ['t', 'takip', 220, 40, { tip: 4, gor: 2 }],
          ['v', 'takipv', 220, 220, { veri: 3 }],
          ['ka', 'kaleydo', 440, 40, {}],
          ['m', 'karistir', 660, 40, { mod: 0 }],
          ['o', 'cikis', 880, 40, {}],
        ],
        [
          ['k', 't', 0],
          ['t', 'v', 0],
          ['t', 'ka', 0],
          ['t', 'm', 0],
          ['ka', 'm', 1],
          ['v', 'm', 'mik', 0, 1],
          ['m', 'o', 0],
        ],
      ),
  },
];
