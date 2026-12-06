import { defineConfig, type Plugin } from 'vite';

/**
 * Derlemeyi tek bir index.html'e gömer (JS + CSS satır içi).
 * Böylece dist/index.html çift tıklayarak (file://) da açılır.
 */
function inlineBundle(): Plugin {
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return {
    name: 'ilmek-inline-bundle',
    apply: 'build',
    enforce: 'post',
    generateBundle(_opts, bundle) {
      const html = Object.values(bundle).find((f) => f.type === 'asset' && f.fileName.endsWith('.html'));
      if (!html || html.type !== 'asset') return;
      let src = String(html.source);
      for (const [name, f] of Object.entries(bundle)) {
        if (f.type === 'chunk' && f.isEntry) {
          const re = new RegExp(`<script type="module" crossorigin src="[^"]*${esc(f.fileName)}"></script>`);
          const code = f.code.replace(/<\/script/gi, '<\\/script');
          src = src.replace(re, () => `<script type="module">${code}</script>`);
          Reflect.deleteProperty(bundle, name);
        } else if (f.type === 'asset' && f.fileName.endsWith('.css')) {
          const re = new RegExp(`<link rel="stylesheet" crossorigin href="[^"]*${esc(f.fileName)}">`);
          src = src.replace(re, () => `<style>${String(f.source)}</style>`);
          Reflect.deleteProperty(bundle, name);
        }
      }
      html.source = src;
    },
  };
}

export default defineConfig({
  base: './',
  server: { host: true, port: 5180 },
  build: {
    target: 'es2022',
    outDir: 'dist',
    assetsInlineLimit: 100_000_000,
    cssCodeSplit: false,
    modulePreload: false,
  },
  plugins: [inlineBundle()],
});
