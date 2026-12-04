// Static server for Next.js mirror clones: MIME types, stubs for analytics (/yg/), RSC prefetch, API.
import http from 'http'; import fs from 'fs'; import path from 'path';
const ROOT = path.resolve(process.argv[2] || path.join(import.meta.dirname, '..')); const PORT = +(process.argv[3] || 4173);
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.avif': 'image/avif', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.mp4': 'video/mp4', '.webm': 'video/webm', '.wasm': 'application/wasm', '.txt': 'text/plain' };
// ---- Hackathon registration API -------------------------------------------------------------
// Registrations are appended to data/registrations.json (never served statically).
// Organisers can export a CSV from http://localhost:<port>/api/registrations.csv (loopback only).
const DATA_DIR = path.join(ROOT, 'data'); const REG_FILE = path.join(DATA_DIR, 'registrations.json');
const eventSrc = fs.existsSync(path.join(ROOT, 'js/event.js')) ? fs.readFileSync(path.join(ROOT, 'js/event.js'), 'utf8') : '';
const EVENT_NAME = (eventSrc.match(/name:\s*'([^']+)'/) || [])[1] || 'Hackathon';
const TEAM_SIZE = +((eventSrc.match(/teamSize:\s*(\d+)/) || [])[1] || 4);
const ID_PREFIX = EVENT_NAME.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() || 'HAK';
const readRegs = () => { try { return JSON.parse(fs.readFileSync(REG_FILE, 'utf8')); } catch { return []; } };
const writeRegs = (list) => { fs.mkdirSync(DATA_DIR, { recursive: true }); const tmp = REG_FILE + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(list, null, 2)); fs.renameSync(tmp, REG_FILE); };
const sendJson = (res, code, obj) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); };
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/; const YEARS = ['1st year', '2nd year', '3rd year', '4th year', 'Postgraduate'];
function validate(b) {
  const errors = [];
  const t = { teamName: str(b.teamName, 40), institution: str(b.institution, 120), city: str(b.city, 60), source: str(b.source, 40), members: [] };
  if (t.teamName.length < 2) errors.push('Team name is required.');
  if (!t.institution) errors.push('College / institution is required.');
  if (!t.city) errors.push('City is required.');
  if (!Array.isArray(b.members) || b.members.length !== TEAM_SIZE) errors.push(`A team needs exactly ${TEAM_SIZE} members.`);
  else b.members.forEach((m, i) => {
    const x = { name: str(m.name, 80), email: str(m.email, 120).toLowerCase(), phone: str(m.phone, 20).replace(/[\s-]/g, '').replace(/^(\+91|91|0)(?=\d{10}$)/, ''),
      collegeId: str(m.collegeId, 20).toUpperCase(), year: str(m.year, 20), branch: str(m.branch, 80), github: str(m.github, 39).replace(/^@/, '') };
    const who = `Member ${i + 1}`;
    if (!x.name) errors.push(`${who}: name is required.`);
    if (!EMAIL.test(x.email)) errors.push(`${who}: email is not valid.`);
    if (!/^[6-9]\d{9}$/.test(x.phone)) errors.push(`${who}: phone must be a 10-digit Indian mobile number.`);
    if (!/^[A-Z0-9\-\/]{3,20}$/.test(x.collegeId)) errors.push(`${who}: college ID is not valid.`);
    if (!YEARS.includes(x.year)) errors.push(`${who}: choose a year of study.`);
    if (!x.branch) errors.push(`${who}: branch / course is required.`);
    if (x.github && !/^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/.test(x.github)) errors.push(`${who}: GitHub username is not valid.`);
    t.members.push(x);
  });
  if (!(b.agreeStudents === true && b.agreeRules === true && b.agreeContact === true)) errors.push('All three rule boxes must be ticked.');
  for (const k of ['email', 'phone', 'collegeId']) { const v = t.members.map(m => m[k]).filter(Boolean); if (new Set(v).size !== v.length) errors.push(`Two members share the same ${k === 'collegeId' ? 'college ID' : k}.`); }
  return { t, errors };
}
const csvCell = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
let queue = Promise.resolve();
function handleApi(req, res, u) {
  if (u.pathname === '/api/register' && req.method === 'POST') {
    let body = ''; let tooBig = false;
    req.on('data', c => { body += c; if (body.length > 64 * 1024) { tooBig = true; req.destroy(); } });
    req.on('end', () => {
      if (tooBig) return sendJson(res, 413, { ok: false, errors: ['Request too large.'] });
      let b; try { b = JSON.parse(body); } catch { return sendJson(res, 400, { ok: false, errors: ['Invalid request.'] }); }
      const { t, errors } = validate(b || {});
      if (errors.length) return sendJson(res, 422, { ok: false, errors });
      queue = queue.then(() => {
        const list = readRegs();
        const clash = [];
        if (list.some(r => r.teamName.toLowerCase() === t.teamName.toLowerCase())) clash.push(`The team name "${t.teamName}" is already taken.`);
        const taken = new Map(); list.forEach(r => r.members.forEach(m => { taken.set('e' + m.email, r.teamName); taken.set('p' + m.phone, r.teamName); taken.set('c' + m.collegeId + '|' + r.institution.toLowerCase(), r.teamName); }));
        t.members.forEach((m, i) => {
          if (taken.has('e' + m.email)) clash.push(`Member ${i + 1}: ${m.email} is already registered with another team.`);
          else if (taken.has('p' + m.phone)) clash.push(`Member ${i + 1}: this phone number is already registered with another team.`);
          else if (taken.has('c' + m.collegeId + '|' + t.institution.toLowerCase())) clash.push(`Member ${i + 1}: this college ID is already registered with another team.`);
        });
        if (clash.length) return sendJson(res, 409, { ok: false, errors: clash });
        const team = { id: `${ID_PREFIX}-${String(list.length + 1).padStart(3, '0')}`, ...t, registeredAt: new Date().toISOString() };
        list.push(team); writeRegs(list);
        console.log(`registered ${team.id} ${team.teamName}`);
        sendJson(res, 201, { ok: true, team: { id: team.id, teamName: team.teamName, institution: team.institution, city: team.city, members: team.members.map(m => ({ name: m.name, email: m.email })) } });
      }).catch(e => { console.error(e); sendJson(res, 500, { ok: false, errors: ['Could not save the registration. Please try again.'] }); });
    });
    return true;
  }
  if (u.pathname === '/api/registrations.csv' && req.method === 'GET') {
    const ip = req.socket.remoteAddress || '';
    if (!/^(::1|127\.|::ffff:127\.)/.test(ip)) { res.writeHead(403); res.end('forbidden'); return true; }
    const head = ['team_id', 'team_name', 'institution', 'city', 'source', 'registered_at', 'member', 'name', 'email', 'phone', 'college_id', 'year', 'branch', 'github'];
    const rows = [head.join(',')];
    readRegs().forEach(r => r.members.forEach((m, i) => rows.push([r.id, r.teamName, r.institution, r.city, r.source, r.registeredAt, i === 0 ? 'leader' : i + 1, m.name, m.email, m.phone, m.collegeId, m.year, m.branch, m.github].map(csvCell).join(','))));
    res.writeHead(200, { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="registrations.csv"', 'cache-control': 'no-store' });
    res.end('﻿' + rows.join('\r\n'));
    return true;
  }
  if (u.pathname.startsWith('/api/')) { sendJson(res, 404, { ok: false, errors: ['Not found.'] }); return true; }
  return false;
}

// URL -> folder map. Browser URLs stay the same as the original site (the built code in framework/
// asks for /_next/... and /art/...), but every file lives in a folder for its type.
const PAGES = { '/': 'pages/index.html', '/index.html': 'pages/index.html', '/register': 'pages/register.html', '/register.html': 'pages/register.html' };
const PREFIX = [['/_next/', 'framework/_next/'], ['/art/', 'images/'], ['/images/', 'images/'], ['/css/', 'css/'], ['/js/', 'js/']];
const PUBLIC = new Set(['/favicon.ico', '/icon.png', '/apple-icon.png', '/robots.txt']);
function mapPath(p) {
  if (p.includes('..') || p.includes('\\')) return null; // no escaping the public folders
  if (PAGES[p]) return path.join(ROOT, PAGES[p]);
  if (PUBLIC.has(p)) return path.join(ROOT, 'public', p);
  for (const [from, to] of PREFIX) if (p.startsWith(from)) return path.join(ROOT, to, p.slice(from.length));
  return null;
}

http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (handleApi(req, res, u)) return;
  if (u.pathname === '/auth' || u.pathname === '/pass') { res.writeHead(302, { location: '/register' }); return res.end(); }
  if (u.pathname.startsWith('/yg/')) { res.writeHead(u.pathname.endsWith('.js') ? 200 : 204, { 'content-type': 'text/javascript' }); return res.end(''); }
  if (u.searchParams.has('_rsc') || req.headers['rsc']) { res.writeHead(204, { 'content-type': 'text/plain' }); return res.end(); }
  let f = mapPath(decodeURIComponent(u.pathname));
  if (!f) { res.writeHead(404, { 'content-type': 'text/plain' }); return res.end('not found'); }
  if (!f.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  if (path.resolve(f).toLowerCase().startsWith(DATA_DIR.toLowerCase())) { res.writeHead(404, { 'content-type': 'text/plain' }); return res.end('not found'); }
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f) && fs.existsSync(f + '.html')) f += '.html';
  if (!fs.existsSync(f)) { res.writeHead(404, { 'content-type': 'text/plain' }); return res.end('not found'); }
  res.writeHead(200, { 'content-type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-cache' });
  fs.createReadStream(f).pipe(res);
}).listen(PORT, () => console.log(`serving ${ROOT} on http://localhost:${PORT}`));
