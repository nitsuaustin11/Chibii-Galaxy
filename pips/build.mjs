// Builds the site into dist/: bundles the page scripts (three.js and Firebase come from node_modules) and copies
// public/ as is. Netlify runs this on every deploy ("npm run build"); locally: npm run build.
import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

const root = path.dirname(new URL(import.meta.url).pathname);
const dist = path.join(root, 'dist');
fs.rmSync(dist, { recursive: true, force: true });
fs.cpSync(path.join(root, 'public'), dist, { recursive: true });

const pages = ['store', 'dashboard', 'overlay', 'studio'].map((p) => path.join(root, 'src/pages', `${p}.js`)).filter((f) => fs.existsSync(f));
await esbuild.build({
  entryPoints: pages,
  outdir: path.join(dist, 'js'),
  bundle: true,
  format: 'esm',
  splitting: true,
  minify: true,
  target: 'es2020',
  legalComments: 'none',
  logLevel: 'warning',
});
console.log(`built ${pages.length} page script(s) into dist/js`);
