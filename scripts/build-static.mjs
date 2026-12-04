// Prepares dist-public/ for Vercel static CDN.
// Respects APP_ROLE=teams | admin | all so separate Vercel projects stay minimal.
import fs from 'fs';
import path from 'path';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT = path.join(ROOT, 'dist-public');
const role = (process.env.APP_ROLE || 'all').trim().toLowerCase();

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

function copyItem(srcRel, destRel) {
  const src = path.join(ROOT, srcRel);
  const dest = path.join(OUT, destRel);
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.cpSync(src, dest, { recursive: true });
}

copyItem('public', '.');

if (role === 'admin') {
  copyItem('css/admin.css', 'css/admin.css');
  copyItem('js/admin.js', 'js/admin.js');
  copyItem('js/jsQR.js', 'js/jsQR.js');
  copyItem('js/event.js', 'js/event.js');
} else {
  const skipAdminCss = (src) => role !== 'teams' || !src.endsWith(`${path.sep}admin.css`);
  const skipAdminJs = (src) => role !== 'teams' || (!src.endsWith(`${path.sep}admin.js`) && !src.endsWith(`${path.sep}jsQR.js`));
  fs.cpSync(path.join(ROOT, 'css'), path.join(OUT, 'css'), { recursive: true, filter: skipAdminCss });
  fs.cpSync(path.join(ROOT, 'js'), path.join(OUT, 'js'), { recursive: true, filter: skipAdminJs });
  copyItem('images', 'images');
  copyItem('framework/_next', '_next');
}

console.log(`Built Vercel static output in dist-public/ (APP_ROLE=${role})`);
