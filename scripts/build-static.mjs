// Prepares dist-public/ for Vercel static CDN so images, CSS, JS, and _next chunks
// are served directly at the edge while dynamic pages & APIs run in api/index.mjs.
import fs from 'fs';
import path from 'path';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT = path.join(ROOT, 'dist-public');

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

const copies = [
  ['public', '.'],
  ['css', 'css'],
  ['js', 'js'],
  ['images', 'images'],
  ['framework/_next', '_next'],
];

for (const [srcRel, destRel] of copies) {
  const src = path.join(ROOT, srcRel);
  const dest = path.join(OUT, destRel);
  if (fs.existsSync(src)) {
    fs.cpSync(src, dest, { recursive: true });
  }
}

console.log('Built Vercel static output in dist-public/');
