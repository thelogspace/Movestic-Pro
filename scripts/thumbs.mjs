/**
 * Örnek proje küçük görsellerini üretir → src/templates/thumbs.ts
 * Uygulamanın kendi çıktısıdır (her örnek birkaç saniye çalıştırılıp önizlemesi küçültülür).
 *
 * Kullanım (yalnızca geliştirme): npm run build:e2e && node scripts/thumbs.mjs
 * Yalnız bazıları: ILMEK_ONLY=anahtar1,anahtar2 node scripts/thumbs.mjs (diğer görseller korunur)
 * WebGPU örnekleri (Milyon Parçacık) için: ILMEK_GPU=1 ILMEK_ONLY=milyon node scripts/thumbs.mjs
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
const OUT = resolve('src/templates/thumbs.ts');
const W = 192;
const H = 108;
const SLOW = /parcacik|tepkime|geribesleme|gecikme/;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Ses modülü için 4 sn'lik vuruşlu sentetik WAV (sayfada çalışır). */
function feedAudio() {
  const A = window.__ilmek;
  const n = A.G.nodes.find((x) => x.type === 'ses');
  if (!n) return;
  const sr = 22050;
  const len = sr * 4;
  const buf = new ArrayBuffer(44 + len * 2);
  const v = new DataView(buf);
  const w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF');
  v.setUint32(4, 36 + len * 2, true);
  w(8, 'WAVEfmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, sr, true);
  v.setUint32(28, sr * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  w(36, 'data');
  v.setUint32(40, len * 2, true);
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const b = Math.exp(-((t % 0.5) * 10));
    const s =
      Math.sin(2 * Math.PI * 55 * t) * b * 0.7 +
      Math.sin(2 * Math.PI * 330 * t) * 0.2 +
      Math.sin(2 * Math.PI * 1500 * t) * 0.1 * b;
    v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 32767, true);
  }
  A.T.ses.onFile(n, A.RT.get(n.id), new File([buf], 'beat.wav', { type: 'audio/wav' }));
}

/** Görsel modülü için renkli bir deneme görseli (sayfada çizilir). */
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
  const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
  A.T.gorsel.onFile(n, A.RT.get(n.id), new File([blob], 'demo.png', { type: 'image/png' }));
}

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  // ILMEK_GPU=1: gerçek ekran kartı (WebGPU modülleri için); yoksa yazılımsal çizim (her makinede aynı sonuç)
  args: [
    '--ignore-gpu-blocklist',
    '--allow-file-access-from-files',
    '--autoplay-policy=no-user-gesture-required',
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
});
await page.goto(APP, { waitUntil: 'load' });
await page.addStyleTag({ content: '.vbar,#vmsg{display:none!important}' });
await sleep(800);
const list = await page.evaluate(() =>
  window.__ilmek.TEMPLATES.map((t) => ({ key: t.key, tags: t.tags ?? [] })).filter((t) => t.key !== 'empty'),
);
const ONLY = process.env.ILMEK_ONLY ? new Set(process.env.ILMEK_ONLY.split(',')) : null;
const out = {};
if (ONLY)
  for (const m of readFileSync(OUT, 'utf8').matchAll(/^\s+(\w+):\s*'(data:[^']+)'/gm))
    if (m[1] && m[2]) out[m[1]] = m[2];
for (const { key, tags } of list) {
  if (ONLY && !ONLY.has(key)) continue;
  if (tags.includes('kamera')) continue; // kamera yok: galeride kategori simgesi
  const types = await page.evaluate((k) => {
    const A = window.__ilmek;
    A.loadTemplate(A.TEMPLATES.findIndex((t) => t.key === k));
    return A.G.nodes.map((n) => n.type).join(' ');
  }, key);
  if (types.includes('ses')) await page.evaluate(feedAudio);
  if (types.includes('gorsel')) await page.evaluate(feedImage);
  await sleep(types.includes('parcacik') ? 14000 : SLOW.test(types) ? 6000 : 2600); // yazılımsal çizimde simülasyon yavaş
  const el = await page.$('#glc');
  const png = await el.screenshot({ encoding: 'base64' });
  const data = await page.evaluate(
    async (png, w, h) => {
      const img = new Image();
      img.src = 'data:image/png;base64,' + png;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const x = c.getContext('2d');
      x.imageSmoothingQuality = 'high';
      // ortadan kırpılır (geniş perde oranlarında da sıkışmaz)
      const sh = Math.min(img.height, (img.width * h) / w);
      const sw = Math.min(img.width, (img.height * w) / h);
      x.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, 0, 0, w, h);
      const d = x.getImageData(0, 0, w, h).data;
      let sum = 0;
      for (let i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] + d[i + 2];
      if (sum / (w * h * 3) < 1.5) return null; // neredeyse siyah: galeride kategori simgesi daha iyi
      return c.toDataURL('image/webp', 0.62);
    },
    png,
    W,
    H,
  );
  if (!data) {
    console.log(key, 'çok karanlık, atlandı');
    continue;
  }
  out[key] = data;
  console.log(key, Math.round((data.length * 3) / 4 / 1024) + ' KB');
}
await browser.close();
const body = Object.entries(out)
  .map(([k, v]) => `  ${k}:\n    '${v}',`)
  .join('\n');
writeFileSync(
  OUT,
  `/** Örnek proje küçük görselleri (scripts/thumbs.mjs üretir; elle düzenleme). Eksik olan kategori simgesiyle gösterilir. */\nexport const THUMBS: Record<string, string> = {\n${body}\n};\n`,
);
console.log('yazıldı:', OUT, Object.keys(out).length);
