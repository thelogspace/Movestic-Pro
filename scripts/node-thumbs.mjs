/**
 * Modül seçicideki küçük görselleri üretir → src/editor/node-thumbs.ts
 * Uygulamanın kendi çıktısıdır: her görüntü modülü bir deneme görseliyle (ya da 3B şekil / görüntüleyiciyle)
 * birkaç saniye çalıştırılır, çıkışı küçültülür. Sayı modülleri ve kameraya bağlı olanlar görselsiz kalır.
 *
 * Kullanım (yalnızca geliştirme): npm run build:e2e && node scripts/node-thumbs.mjs
 * Yalnız bazıları: ILMEK_ONLY=tur1,tur2 node scripts/node-thumbs.mjs (diğer görseller korunur)
 * Gerekenler: Chrome ve puppeteer-core (projenin bağımlılığı değildir; ILMEK_PUPPETEER ile yolu verilebilir).
 */
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const require = createRequire(
  process.env.ILMEK_PUPPETEER ? resolve(process.env.ILMEK_PUPPETEER, 'x.js') : import.meta.url,
);
const puppeteer = require('puppeteer-core');
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const APP = pathToFileURL(resolve('dist-e2e/index.html')).href;
const OUT = resolve('src/editor/node-thumbs.ts');
const W = 128;
const H = 72;
/** kameraya ya da dış cihaza bağlı: görselsiz */
const SKIP = new Set(['cikis', 'kamera', 'takip', 'optik', 'uzak', 'takipv', 'hizbul']);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** Varsayılan ayarla etkisi küçük görselde seçilmeyen modüller için gösterme ayarları. */
const DEMO = {
  gpuparca: { bicim: 1, iz: 0.5, uzak: 3.6 },
  bulanik: { rad: 40 },
  dalga: { mik: 1, sik: 4 },
  donustur: { olc: 1.6, don: 25 },
  kaydir: { mik: 0.8, olc: 4 },
  kose: { k1x: 0.15, k1y: 0.1, k2x: 0.9, k2y: 0.2, k3x: 0.8, k3y: 0.95, k4x: 0.05, k4y: 0.8 },
  lut: { gorunum: 3 },
  parlama: { esik: 0.2, rad: 40, guc: 3 },
  pozlama: { sic: 0.8, poz: 1 },
  prizma: { mik: 0.06 },
  renkayar: { ton: 120, doy: 2 },
  renkteker: { golgeg: 1, parlakg: 1 },
  rgb: { mik: 0.04, gli: 0.6 },
  secicirenk: { kay: 150, gen: 120 },
  seviye: { egri: 0.8, gam: 2.5 },
  geribesleme: { son: 0.85, ton: 3 },
  mercek: { boz: 0.9, vin: 0.7 },
  cam: { kir: 0.25, buz: 8 },
};

/** Deneme görseli (sayfada çizilir) ve Görsel modülüne verilir. */
async function feedImage() {
  const A = window.__ilmek;
  const n = A.G.nodes.find((x) => x.type === 'gorsel');
  if (!n) return;
  const c = document.createElement('canvas');
  c.width = 640;
  c.height = 360;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 640, 360);
  g.addColorStop(0, '#1b1446');
  g.addColorStop(1, '#ff7a59');
  x.fillStyle = g;
  x.fillRect(0, 0, 640, 360);
  for (let i = 0; i < 14; i++) {
    x.fillStyle = `hsl(${i * 27} 80% 60%)`;
    x.beginPath();
    x.arc(60 + ((i * 97) % 540), 60 + ((i * 53) % 240), 20 + ((i * 13) % 50), 0, Math.PI * 2);
    x.fill();
  }
  x.fillStyle = '#fff';
  x.font = 'bold 96px sans-serif';
  x.fillText('ilmek', 190, 220);
  const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
  A.T.gorsel.onFile(n, A.RT.get(n.id), new File([blob], 'demo.png', { type: 'image/png' }));
}

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  // ILMEK_GPU=1: gerçek ekran kartı (WebGPU modülleri için); yoksa yazılımsal çizim
  args: [
    '--ignore-gpu-blocklist',
    '--allow-file-access-from-files',
    ...(process.env.ILMEK_GPU
      ? ['--enable-gpu', '--use-angle=d3d11', '--enable-unsafe-webgpu']
      : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']),
  ],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 860 });
await page.evaluateOnNewDocument(() => {
  localStorage.setItem('ilmek.tips', '1');
  localStorage.setItem('ilmek.lang', 'tr');
  localStorage.setItem('ilmek.ver', '99');
});
await page.goto(APP, { waitUntil: 'load' });
await page.addStyleTag({ content: '.vbar,#vmsg,#starter{display:none!important}' });
await sleep(800);
const types = await page.evaluate(() =>
  Object.entries(window.__ilmek.T)
    .filter(([, d]) => d.out === 'img' || d.out === 'geo')
    .map(([k]) => k),
);
const ONLY = process.env.ILMEK_ONLY ? new Set(process.env.ILMEK_ONLY.split(',')) : null;
const out = {};
if (ONLY || process.env.ILMEK_KEEP)
  for (const m of readFileSync(OUT, 'utf8').matchAll(/^\s+(\w+):\s*'(data:[^']+)'/gm))
    if (m[1] && m[2]) out[m[1]] = m[2];
// karşılaştırma için deneme görselinin kendisi (Görsel → Çıkış)
await page.evaluate(() =>
  window.__ilmek.loadProject({
    app: 'ilmek',
    v: 2,
    res: { q: 1, a: 0 },
    nodes: [
      { id: 'gg1', type: 'gorsel', x: 0, y: 0, p: {} },
      { id: 'oo1', type: 'cikis', x: 300, y: 0, p: {} },
    ],
    wires: [{ a: 'gg1', b: 'oo1', i: 0 }],
  }),
);
await page.evaluate(feedImage);
await sleep(1500);
const REF = await page.evaluate(
  async (png, w, h) => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + png;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const x = c.getContext('2d');
    x.imageSmoothingQuality = 'high';
    const sh = Math.min(img.height, (img.width * h) / w);
    const sw = Math.min(img.width, (img.height * w) / h);
    x.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, 0, 0, w, h);
    return [...x.getImageData(0, 0, w, h).data];
  },
  await (await page.$('#glc')).screenshot({ encoding: 'base64' }),
  W,
  H,
);
for (const type of types) {
  if (SKIP.has(type) || (ONLY && !ONLY.has(type))) continue;
  const used = await page.evaluate(
    (type, demo) => {
      const A = window.__ilmek;
      const d = A.T[type];
      const nodes = [];
      const wires = [];
      const imgIn = d.ins.findIndex((i) => i.t === 'img');
      const geoIn = d.ins.findIndex((i) => i.t === 'geo');
      if (imgIn >= 0 && type !== 'gorsel') {
        nodes.push({ id: 'gg1', type: 'gorsel', x: 0, y: 0, p: {} });
        wires.push({ a: 'gg1', b: 'nn1', i: imgIn });
      }
      if (geoIn >= 0) {
        nodes.push({ id: 'ss1', type: 'geometri', x: 0, y: 200, p: {} });
        wires.push({ a: 'ss1', b: 'nn1', i: geoIn });
      }
      nodes.push({ id: 'nn1', type, x: 260, y: 0, p: demo });
      if (d.out === 'geo') {
        nodes.push({ id: 'rr1', type: 'render', x: 520, y: 0, p: {} });
        wires.push({ a: 'nn1', b: 'rr1', i: A.T.render.ins.findIndex((i) => i.t === 'geo') });
        wires.push({ a: 'rr1', b: 'oo1', i: 0 });
      } else wires.push({ a: 'nn1', b: 'oo1', i: 0 });
      nodes.push({ id: 'oo1', type: 'cikis', x: 780, y: 0, p: {} });
      A.loadProject({ app: 'ilmek', v: 2, res: { q: 1, a: 0 }, nodes, wires });
      return A.G.nodes.map((n) => n.type).join(' ');
    },
    type,
    DEMO[type] ?? {},
  );
  if (used.includes('gorsel')) await page.evaluate(feedImage);
  await sleep(
    type === 'parcacik' || type === 'gpuparca' ? 9000 : /tepkime|geribesleme|gecikme|bulut/.test(type) ? 5000 : 2200,
  );
  const el = await page.$('#glc');
  const png = await el.screenshot({ encoding: 'base64' });
  const useRef = used.includes('gorsel') && type !== 'gorsel';
  const data = await page.evaluate(
    async (png, w, h, ref, save) => {
      const img = new Image();
      img.src = 'data:image/png;base64,' + png;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const x = c.getContext('2d');
      x.imageSmoothingQuality = 'high';
      const sh = Math.min(img.height, (img.width * h) / w);
      const sw = Math.min(img.width, (img.height * w) / h);
      x.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, 0, 0, w, h);
      const d = x.getImageData(0, 0, w, h).data;
      let sum = 0;
      let diff = 0;
      for (let i = 0; i < d.length; i += 4) {
        sum += d[i] + d[i + 1] + d[i + 2];
        if (ref) diff += Math.abs(d[i] - ref[i]) + Math.abs(d[i + 1] - ref[i + 1]) + Math.abs(d[i + 2] - ref[i + 2]);
      }
      const n = w * h * 3;
      if (sum / n < 1.5 || sum / n > 245) return null; // siyah ya da bembeyaz: kısaltma daha iyi
      if (ref && diff / n < 7) return null; // deneme görselinden ayırt edilmiyor
      return save ? [...d] : c.toDataURL('image/webp', 0.6);
    },
    png,
    W,
    H,
    useRef ? REF : null,
    false,
  );
  if (!data) {
    console.log(type, 'karanlık, atlandı');
    continue;
  }
  out[type] = data;
  console.log(type, Math.round((data.length * 3) / 4 / 1024) + ' KB');
}
await browser.close();
const body = Object.entries(out)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([k, v]) => `  ${k}:\n    '${v}',`)
  .join('\n');
writeFileSync(
  OUT,
  `/** Modül seçici küçük görselleri (scripts/node-thumbs.mjs üretir; elle düzenleme). Olmayan modül kısaltmasıyla gösterilir. */\nexport const NODE_THUMBS: Record<string, string> = {\n${body}\n};\n`,
);
console.log('yazıldı:', OUT, Object.keys(out).length);
