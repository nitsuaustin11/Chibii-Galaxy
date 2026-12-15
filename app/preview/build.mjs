// Builds preview/dist/preview.html: one self-contained page with every window and pretend viewers.
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const dir = path.dirname(fileURLToPath(import.meta.url));
const res = await build({
  entryPoints: [path.join(dir, 'entry.js')],
  bundle: true, write: false, format: 'esm', target: 'es2022', minify: true,
  plugins: [{
    name: 'swap',
    setup(b) {
      b.onResolve({ filter: /^node:events$/ }, () => ({ path: path.join(dir, 'events-shim.js') }));
      b.onResolve({ filter: /\/client\.js$/ }, () => ({ path: path.join(dir, 'mock-client.js') }));
    },
  }],
});
// bake austin's art into the page as data: URLs
const assetDir = path.join(dir, '../web/assets');
const MIME = { png: 'image/png', webp: 'image/webp', gif: 'image/gif', jpg: 'image/jpeg', jpeg: 'image/jpeg', svg: 'image/svg+xml' };
const assets = {};
const walk = (d) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const full = path.join(d, e.name);
    if (e.isDirectory()) walk(full);
    else {
      const ext = e.name.split('.').pop().toLowerCase();
      if (MIME[ext]) assets[path.relative(assetDir, full).split(path.sep).join('/')] = `data:${MIME[ext]};base64,${fs.readFileSync(full).toString('base64')}`;
    }
  }
};
walk(assetDir);
const js = `window.__CG_ASSETS=${JSON.stringify(assets)};` + res.outputFiles[0].text.replace(/<\/script/g, '<\\/script');
const css = fs.readFileSync(path.join(dir, '../web/css/theme.css'), 'utf8');
const html = fs.readFileSync(path.join(dir, 'page.html'), 'utf8').replace('/*CSS*/', () => css).replace('/*JS*/', () => js);
fs.mkdirSync(path.join(dir, 'dist'), { recursive: true });
fs.writeFileSync(path.join(dir, 'dist/preview.html'), html);
console.log('wrote preview/dist/preview.html', (html.length / 1024).toFixed(0), 'KB');
