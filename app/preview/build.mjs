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
const js = res.outputFiles[0].text.replace(/<\/script/g, '<\\/script');
// the font comes baked in too, so the page works with no server at all
const font = fs.readFileSync(path.join(dir, '../web/assets/fonts/fredoka-latin.woff2')).toString('base64');
const css = fs.readFileSync(path.join(dir, '../web/css/theme.css'), 'utf8')
  .replace("url('/assets/fonts/fredoka-latin.woff2')", `url(data:font/woff2;base64,${font})`);
const html = fs.readFileSync(path.join(dir, 'page.html'), 'utf8').replace('/*CSS*/', () => css).replace('/*JS*/', () => js);
fs.mkdirSync(path.join(dir, 'dist'), { recursive: true });
fs.writeFileSync(path.join(dir, 'dist/preview.html'), html);
console.log('wrote preview/dist/preview.html', (html.length / 1024).toFixed(0), 'KB');

// The public Character Studio as its own single page (same parts library, no server needed).
const studio = await build({ entryPoints: [path.join(dir, '../web/js/creator.js')], bundle: true, write: false, format: 'esm', target: 'es2022', minify: true });
const sjs = studio.outputFiles[0].text.replace(/<\/script/g, '<\\/script');
let page = fs.readFileSync(path.join(dir, '../web/creator.html'), 'utf8');
page = page
  .replace(/<script type="importmap">.*?<\/script>\n/, '')
  .replace('<link rel="stylesheet" href="/css/theme.css">', () => `<style>${css}</style>`)
  .replace('<script type="module" src="/js/creator.js"></script>', () => `<script type="module">${sjs}</script>`);
fs.writeFileSync(path.join(dir, 'dist/creator.html'), page);
console.log('wrote preview/dist/creator.html', (page.length / 1024).toFixed(0), 'KB');
