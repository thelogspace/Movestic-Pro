// Uygulamadaki yasal metinlerden (src/about/legal.ts) public/privacy.html ve public/terms.html üretir;
// böylece sitedeki sayfalar uygulamayla hep aynı kalır. legal.ts değişince çalıştır:
//   node scripts/legal-html.mjs
// TypeScript yalnız geliştirme aracı olarak (metni JS'ye çevirmek için) kullanılır; çıktıya girmez.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ts from 'typescript';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = fs.readFileSync(path.join(root, 'src/about/legal.ts'), 'utf8');
const js = ts.transpileModule(src, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 },
}).outputText;
const tmp = path.join(root, 'node_modules/.legal-tmp.mjs');
fs.writeFileSync(tmp, js);
const { LEGAL, LEGAL_CONTACT, LEGAL_UPDATED } = await import(pathToFileURL(tmp).href + '?t=' + Date.now());
fs.unlinkSync(tmp);

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const LOGO = `<svg viewBox="0 0 40 24" width="52" height="32" aria-hidden="true"><path d="M5 12c6 0 7-8 13-8s5 16 11 16 5-8 6-8" fill="none" stroke="#ece2cf" stroke-width="3" stroke-linecap="round"/><circle cx="5" cy="12" r="4" fill="#ff7a59"/><circle cx="35" cy="12" r="4" fill="#4fc1c9"/></svg>`;

const doc = (d, lang) => `<section id="${d.id}-${lang}" lang="${lang}">
  <h2>${esc(d.title)}</h2><p class="sub">${esc(d.sub)}</p>
  ${d.sections.map((s) => `<h3>${esc(s.h)}</h3>\n  ${s.p.map((p) => `<p>${esc(p)}</p>`).join('\n  ')}`).join('\n  ')}
</section>`;

function page(file, title, parts) {
  const nav = parts.map(([d, lang, label]) => `<a href="#${d.id}-${lang}">${esc(label)}</a>`).join('');
  const html = `<!DOCTYPE html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} · ilmek</title>
<link rel="icon" href="./icon.svg" type="image/svg+xml">
<style>
  :root { color-scheme: dark; }
  body { margin: 0; background: #14121a; color: #cfc6b6; font: 15px/1.6 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
  main { max-width: 760px; margin: 0 auto; padding: 32px 20px 64px; }
  header { display: flex; align-items: center; gap: 10px; }
  header b { color: #ece2cf; font-size: 24px; }
  h1 { margin: 18px 0 4px; color: #ece2cf; font-size: 24px; }
  nav { display: flex; flex-wrap: wrap; gap: 8px; margin: 14px 0 6px; }
  nav a { padding: 6px 12px; border-radius: 999px; border: 1px solid #ffffff24; color: #ece2cf; text-decoration: none; font-size: 13px; }
  section { margin-top: 34px; padding-top: 18px; border-top: 1px solid #ffffff1a; }
  h2 { margin: 0; color: #ece2cf; font-size: 20px; }
  h3 { margin: 18px 0 4px; color: #ece2cf; font-size: 15px; }
  .sub, .meta { color: #958c7e; font-size: 13px; margin: 2px 0 0; }
  p { margin: 0 0 8px; }
  a { color: #ffb38a; }
</style>
</head>
<body>
<main>
<header><a href="./" aria-label="ilmek">${LOGO}</a><b>ilmek</b></header>
<h1>${esc(title)}</h1>
<p class="meta">LogSpace · <a href="mailto:${LEGAL_CONTACT}">${LEGAL_CONTACT}</a> · Son güncelleme / Last updated: ${LEGAL_UPDATED}</p>
<nav>${nav}</nav>
${parts.map(([d, lang]) => doc(d, lang)).join('\n')}
</main>
</body>
</html>
`;
  fs.writeFileSync(path.join(root, 'public', file), html);
}

const pick = (lang, id) => LEGAL[lang].find((d) => d.id === id);
page('privacy.html', 'Gizlilik Politikası / Privacy Policy', [
  [pick('TR', 'privacy'), 'tr', 'Gizlilik Politikası (Türkçe)'],
  [pick('TR', 'kvkk'), 'tr', 'KVKK Aydınlatma Metni'],
  [pick('EN', 'privacy'), 'en', 'Privacy Policy (English)'],
  [pick('EN', 'kvkk'), 'en', 'KVKK notice (English)'],
]);
page('terms.html', 'Kullanım Koşulları / Terms of Use', [
  [pick('TR', 'terms'), 'tr', 'Kullanım Koşulları (Türkçe)'],
  [pick('EN', 'terms'), 'en', 'Terms of Use (English)'],
]);
console.log('yazıldı: public/privacy.html, public/terms.html');
