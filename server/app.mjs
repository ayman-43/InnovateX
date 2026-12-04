// Core HTTP application handler shared by local Node server (server/serve.mjs), Render, and Vercel (api/index.mjs).
import fs from 'fs';
import path from 'path';
import { checkTeamCollisions, createStore } from './db.mjs';
import { sendConfirmationEmails, sendFoodCouponEmails } from './email.mjs';
import {
  MAX_UTR_ATTEMPTS,
  acceptsCustomerUtr,
  applyWebhookEvent,
  buildUpiIntent,
  createOrderForTeam,
  getGatewayConfig,
  isTokenMatch,
  isValidUtr,
  loadEnvFile,
  normalizeUtr,
  publicPaymentView,
  syncOrderStatus,
  verifyWebhookSignature,
} from './gateway.mjs';

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.gif': 'image/gif', '.webp': 'image/webp', '.avif': 'image/avif', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf',
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.wasm': 'application/wasm', '.txt': 'text/plain',
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const YEARS = ['1st year', '2nd year', '3rd year', '4th year', 'Postgraduate'];
const PAYMENT_STATUSES = ['pending', 'review', 'paid', 'expired'];
const PAGES = {
  '/': 'pages/index.html',
  '/index.html': 'pages/index.html',
  '/register': 'pages/register.html',
  '/register.html': 'pages/register.html',
  '/admin': 'pages/admin.html',
  '/admin.html': 'pages/admin.html',
};
const PREFIX = [['/_next/', 'framework/_next/'], ['/art/', 'images/'], ['/images/', 'images/'], ['/css/', 'css/'], ['/js/', 'js/']];
const PUBLIC = new Set(['/favicon.ico', '/icon.png', '/apple-icon.png', '/robots.txt']);

const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const sendJson = (res, code, obj) => {
  res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  res.end(JSON.stringify(obj));
};
const isLocalDirect = (req) => !req.headers['x-forwarded-for'] && /^(::1|127\.|::ffff:127\.)/.test(req.socket?.remoteAddress || '');
const csvCell = (v) => {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

function readRawBody(req, limitBytes = 64 * 1024) {
  if (req.readableEnded && req.body !== undefined) {
    const raw = typeof req.body === 'string' ? req.body : Buffer.isBuffer(req.body) ? req.body.toString('utf8') : JSON.stringify(req.body);
    if (Buffer.byteLength(raw, 'utf8') > limitBytes) {
      return Promise.reject(Object.assign(new Error('Request too large.'), { status: 413 }));
    }
    return Promise.resolve(raw);
  }
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let aborted = false;
    req.on('data', (c) => {
      total += c.length;
      if (total > limitBytes) {
        aborted = true;
        req.destroy();
        reject(Object.assign(new Error('Request too large.'), { status: 413 }));
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => { if (!aborted) resolve(Buffer.concat(chunks).toString('utf8')); });
    req.on('error', (err) => { if (!aborted) reject(err); });
  });
}

async function readJsonBody(req, res, limitBytes = 64 * 1024) {
  if (req.readableEnded && req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return req.body;
  }
  let raw;
  try {
    raw = await readRawBody(req, limitBytes);
  } catch (err) {
    sendJson(res, err.status || 400, { ok: false, errors: [err.message || 'Invalid request.'] });
    return null;
  }
  try {
    return JSON.parse(raw || '{}');
  } catch {
    sendJson(res, 400, { ok: false, errors: ['Invalid JSON request.'] });
    return null;
  }
}

function parseScreenshotDataUrl(raw) {
  if (typeof raw !== 'string') return { error: 'Payment screenshot image is required.' };
  const m = raw.trim().match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!m) return { error: 'Screenshot must be a PNG, JPEG, or WebP image.' };
  const ext = m[1].toLowerCase() === 'jpg' ? 'jpeg' : m[1].toLowerCase();
  const b64 = m[2].replace(/\s+/g, '');
  const buf = Buffer.from(b64, 'base64');
  if (buf.length < 100 || buf.length > 3 * 1024 * 1024) return { error: 'Screenshot must be between 100 bytes and 3 MB.' };
  const isPng = ext === 'png' && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  const isJpeg = ext === 'jpeg' && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const isWebp = ext === 'webp' && buf.slice(0, 4).toString('ascii') === 'RIFF' && buf.slice(8, 12).toString('ascii') === 'WEBP';
  if (!isPng && !isJpeg && !isWebp) return { error: 'Invalid or corrupted image file.' };
  return { mime: `image/${ext}`, buf, dataUrl: `data:image/${ext};base64,${b64}` };
}

export function createApp(rootDir) {
  const ROOT = path.resolve(rootDir);
  loadEnvFile(ROOT);

  const DATA_DIR = path.resolve(process.env.INNOVATEX_DATA_DIR || path.join(ROOT, 'data'));
  const eventSrc = fs.existsSync(path.join(ROOT, 'js/event.js')) ? fs.readFileSync(path.join(ROOT, 'js/event.js'), 'utf8') : '';
  const EVENT_NAME = (eventSrc.match(/name:\s*'([^']+)'/) || [])[1] || 'Hackathon';
  const EVENT_DATES = (eventSrc.match(/dates:\s*'([^']+)'/) || [])[1] || '21–22 December 2026';
  const EVENT_VENUE = (eventSrc.match(/venue:\s*'([^']+)'/) || [])[1] || 'SG Balekundri Institute of Technology, Belagavi';
  const EVENT_CHECKIN = (eventSrc.match(/checkIn:\s*'([^']+)'/) || [])[1] || '1:00 PM, 21 December 2026';
  const TEAM_SIZE = +((eventSrc.match(/teamSize:\s*(\d+)/) || [])[1] || 4);
  const FEE_AMOUNT = +((eventSrc.match(/feeAmount:\s*(\d+)/) || [])[1] || 12500);
  const ID_PREFIX = EVENT_NAME.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() || 'HAK';
  const EVENT_META = { name: `${EVENT_NAME} 2026`, dates: EVENT_DATES, venue: EVENT_VENUE, checkIn: EVENT_CHECKIN };

  const store = createStore({ rootDir: ROOT, dataDir: DATA_DIR, idPrefix: ID_PREFIX, defaultFee: FEE_AMOUNT });
  let initPromise = null;
  function ensureInit() {
    if (!initPromise) {
      initPromise = store.init().catch((err) => {
        initPromise = null;
        throw err;
      });
    }
    return initPromise;
  }

  function validateTeam(b, { requireAgreements = true } = {}) {
    const errors = [];
    const t = {
      teamName: str(b.teamName, 40),
      institution: str(b.institution, 120),
      city: str(b.city, 60),
      source: str(b.source, 40),
      members: [],
    };
    if (t.teamName.length < 2) errors.push('Team name is required.');
    if (!t.institution) errors.push('College / institution is required.');
    if (!t.city) errors.push('City is required.');
    if (!Array.isArray(b.members) || b.members.length !== TEAM_SIZE) {
      errors.push(`A team needs exactly ${TEAM_SIZE} members.`);
    } else {
      b.members.forEach((m, i) => {
        const x = {
          name: str(m.name, 80),
          email: str(m.email, 120).toLowerCase(),
          phone: str(m.phone, 20).replace(/[\s-]/g, '').replace(/^(\+91|91|0)(?=\d{10}$)/, ''),
          collegeId: str(m.collegeId, 20).toUpperCase(),
          year: str(m.year, 20),
          branch: str(m.branch, 80),
          github: str(m.github, 39).replace(/^@/, ''),
        };
        const who = `Member ${i + 1}`;
        if (!x.name) errors.push(`${who}: name is required.`);
        if (!EMAIL.test(x.email)) errors.push(`${who}: email is not valid.`);
        if (!/^[6-9]\d{9}$/.test(x.phone)) errors.push(`${who}: phone must be a 10-digit Indian mobile number.`);
        if (!/^[A-Z0-9\-\/]{3,20}$/.test(x.collegeId)) errors.push(`${who}: college ID / USN is not valid.`);
        if (!YEARS.includes(x.year)) errors.push(`${who}: choose a year of study.`);
        if (!x.branch) errors.push(`${who}: branch / course is required.`);
        if (x.github && !/^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/.test(x.github)) {
          errors.push(`${who}: GitHub username is not valid.`);
        }
        t.members.push(x);
      });
    }
    if (requireAgreements && !(b.agreeStudents === true && b.agreeRules === true && b.agreeContact === true)) {
      errors.push('All three rule boxes must be ticked.');
    }
    for (const k of ['email', 'phone', 'collegeId']) {
      const v = t.members.map((m) => m[k]).filter(Boolean);
      if (new Set(v).size !== v.length) errors.push(`Two members share the same ${k === 'collegeId' ? 'college ID / USN' : k}.`);
    }
    return { t, errors };
  }

  function publicTeamSummary(team) {
    return {
      id: team.id,
      teamName: team.teamName,
      institution: team.institution,
      city: team.city,
      feeAmount: team.feeAmount || FEE_AMOUNT,
      members: team.members.map((m) => ({ name: m.name, email: m.email })),
    };
  }

  function adminTeamView(team, cfg) {
    return {
      id: team.id,
      teamName: team.teamName,
      institution: team.institution,
      city: team.city,
      source: team.source || '',
      feeAmount: team.feeAmount || FEE_AMOUNT,
      registeredAt: team.registeredAt,
      updatedAt: team.updatedAt || team.registeredAt,
      confirmationSentAt: team.confirmationSentAt || null,
      confirmationSentCount: team.confirmationSentCount || 0,
      couponsSentAt: team.couponsSentAt || null,
      couponsSentCount: team.couponsSentCount || 0,
      members: team.members,
      payment: publicPaymentView(team, cfg),
    };
  }

  function authorizeAdmin(req, res, cfg, u) {
    if (cfg.organizerKey) {
      const given = String(req.headers['x-admin-key'] || req.headers['x-organizer-key'] || (u && u.searchParams.get('key')) || '');
      if (!isTokenMatch(given, cfg.organizerKey)) {
        sendJson(res, 401, { ok: false, errors: ['Invalid or missing admin key.'] });
        return false;
      }
      return true;
    }
    if (!isLocalDirect(req)) {
      res.writeHead(403, { 'content-type': 'text/plain' });
      res.end('forbidden (set ADMIN_KEY in environment variables for remote access)');
      return false;
    }
    return true;
  }

  async function handleApi(req, res, u) {
    const cfg = getGatewayConfig(FEE_AMOUNT);
    const p = u.pathname;

    if (p === '/api/health' && req.method === 'GET') {
      return sendJson(res, 200, { ok: true, role: cfg.appRole, database: store.backend, feeAmount: cfg.feeAmount });
    }

    const isAdminApi = p.startsWith('/api/admin/') || p.startsWith('/api/organizer/') || p === '/api/registrations.csv';
    const isTeamApi = p === '/api/register' || p.startsWith('/api/orders/') || p === '/api/payment/webhook';
    if ((cfg.appRole === 'teams' && isAdminApi) || (cfg.appRole === 'admin' && isTeamApi)) {
      return sendJson(res, 404, { ok: false, errors: ['Not found.'] });
    }

    if (p === '/api/payment/config' && req.method === 'GET') {
      return sendJson(res, 200, {
        ok: true,
        database: store.backend,
        feeAmount: cfg.feeAmount,
        feeLabel: `₹${cfg.feeAmount.toLocaleString('en-IN')}`,
        mode: cfg.mode,
        merchantConfigured: cfg.merchantConfigured,
        upiId: cfg.mode === 'native_upi' ? (cfg.merchantUpiId || null) : null,
        payeeName: cfg.payeeName,
        supportsAutoPaytm: Boolean(cfg.paytmMid),
        orderExpiryMinutes: cfg.orderExpiryMinutes,
        maxUtrAttempts: MAX_UTR_ATTEMPTS,
      });
    }

    if (p === '/api/register' && req.method === 'POST') {
      const b = await readJsonBody(req, res);
      if (!b) return true;
      const { t, errors } = validateTeam(b, { requireAgreements: true });
      if (errors.length) return sendJson(res, 422, { ok: false, errors });
      try {
        const out = await store.createTeam({
          teamInput: t,
          feeAmount: cfg.feeAmount,
          buildOrder: (team) => createOrderForTeam(team, cfg),
        });
        if (out.errorStatus) return sendJson(res, out.errorStatus, { ok: false, errors: out.errors });
        const team = out.team;
        console.log(`registered ${team.id} ${team.teamName} (${team.payment.orderId}) [${store.backend}]`);
        return sendJson(res, 201, {
          ok: true,
          team: publicTeamSummary(team),
          orderToken: team.payment.orderToken,
          payment: publicPaymentView(team, cfg),
        });
      } catch (e) {
        console.error(e);
        return sendJson(res, 502, { ok: false, errors: [e.message || 'Could not start registration payment.'] });
      }
    }

    let m = p.match(/^\/api\/orders\/([A-Za-z0-9_-]+)\/status$/);
    if (m && req.method === 'GET') {
      const teamId = m[1];
      const token = String(req.headers['x-order-token'] || u.searchParams.get('token') || '');
      const out = await store.mutatePayment(teamId, async (team, usedUtrs) => {
        if (!isTokenMatch(token, team.payment.orderToken)) return { errorStatus: 404, errors: ['Order not found.'] };
        const changed = await syncOrderStatus(team, cfg, usedUtrs);
        return { changed };
      });
      if (out.errorStatus) return sendJson(res, out.errorStatus, { ok: false, errors: out.errors });
      return sendJson(res, 200, { ok: true, team: publicTeamSummary(out.team), payment: publicPaymentView(out.team, cfg) });
    }

    m = p.match(/^\/api\/orders\/([A-Za-z0-9_-]+)\/utr$/);
    if (m && req.method === 'POST') {
      const teamId = m[1];
      const b = await readJsonBody(req, res, 4 * 1024 * 1024);
      if (!b) return true;
      const token = String(req.headers['x-order-token'] || b.orderToken || '');
      const utr = normalizeUtr(b.utr);
      const payerUpi = str(b.payerUpi, 80);

      if (!isValidUtr(utr)) return sendJson(res, 422, { ok: false, errors: ['Enter the exact 12-digit UTR / UPI reference number.'] });
      const shot = parseScreenshotDataUrl(b.screenshotData);
      if (shot.error) return sendJson(res, 422, { ok: false, errors: [shot.error] });

      const out = await store.mutatePayment(teamId, async (team, usedUtrs) => {
        if (!isTokenMatch(token, team.payment.orderToken)) return { errorStatus: 404, errors: ['Order not found.'] };
        if (!acceptsCustomerUtr(team.payment)) return { errorStatus: 409, errors: ['UTR cannot be submitted for this order right now.'] };
        if (usedUtrs.has(utr)) return { errorStatus: 409, errors: ['This UTR is already linked to another registration.'] };
        team.payment.status = 'review';
        team.payment.submittedUtr = utr;
        team.payment.utrSubmittedAt = new Date().toISOString();
        team.payment.utrAttempts = (team.payment.utrAttempts || 0) + 1;
        team.payment.payerUpi = payerUpi || null;
        team.payment.screenshotData = shot.dataUrl;
        team.payment.hasScreenshot = true;
        team.payment.screenshotUploadedAt = new Date().toISOString();
        team.payment.reviewNote = null;
        return { changed: true };
      });
      if (out.errorStatus) return sendJson(res, out.errorStatus, { ok: false, errors: out.errors });
      console.log(`utr + screenshot submitted ${teamId} utr=${utr}`);
      return sendJson(res, 200, { ok: true, team: publicTeamSummary(out.team), payment: publicPaymentView(out.team, cfg) });
    }

    m = p.match(/^\/api\/orders\/([A-Za-z0-9_-]+)\/refresh$/);
    if (m && req.method === 'POST') {
      const teamId = m[1];
      const b = await readJsonBody(req, res);
      if (!b) return true;
      const token = String(req.headers['x-order-token'] || b.orderToken || '');
      try {
        const out = await store.mutatePayment(teamId, async (team) => {
          if (!isTokenMatch(token, team.payment.orderToken)) return { errorStatus: 404, errors: ['Order not found.'] };
          if (team.payment.status === 'paid' || team.payment.status === 'review') {
            return { errorStatus: 409, errors: ['Order is already paid or awaiting UTR confirmation.'] };
          }
          const retryNum = (team.payment.refreshCount || 0) + 1;
          const fresh = await createOrderForTeam(team, cfg, `R${retryNum}`);
          fresh.utrAttempts = team.payment.utrAttempts || 0;
          fresh.refreshCount = retryNum;
          team.payment = fresh;
          return { changed: true };
        });
        if (out.errorStatus) return sendJson(res, out.errorStatus, { ok: false, errors: out.errors });
        return sendJson(res, 200, { ok: true, team: publicTeamSummary(out.team), payment: publicPaymentView(out.team, cfg) });
      } catch (e) {
        return sendJson(res, 502, { ok: false, errors: [e.message || 'Could not refresh payment order.'] });
      }
    }

    if (p === '/api/payment/webhook' && req.method === 'POST') {
      if (!cfg.webhookSecret) return sendJson(res, 503, { ok: false, errors: ['Webhook secret is not configured.'] });
      let raw;
      try { raw = await readRawBody(req); } catch (err) {
        return sendJson(res, err.status || 400, { ok: false, errors: ['Invalid webhook payload.'] });
      }
      if (!verifyWebhookSignature(raw, req.headers['x-signature'], cfg.webhookSecret)) {
        return sendJson(res, 401, { ok: false, errors: ['Invalid webhook signature.'] });
      }
      let payload;
      try { payload = JSON.parse(raw); } catch { return sendJson(res, 400, { ok: false, errors: ['Invalid JSON.'] }); }
      const data = payload.data && typeof payload.data === 'object' ? payload.data : payload;
      const target = await store.findByOrder(String(data.order_id || ''), String(data.client_order_id || ''));
      if (!target) return sendJson(res, 404, { ok: false, errors: ['Matching order not found.'] });

      const out = await store.mutatePayment(target.id, async (team, usedUtrs) => {
        const resApply = applyWebhookEvent(team, payload, usedUtrs);
        if (resApply.error) return { errorStatus: 409, errors: [resApply.error] };
        return { changed: resApply.applied, duplicate: resApply.duplicate };
      });
      if (out.errorStatus) return sendJson(res, out.errorStatus, { ok: false, errors: out.errors });
      return sendJson(res, 200, { ok: true, duplicate: Boolean(out.result?.duplicate) });
    }

    if ((p === '/api/admin/registrations' || p === '/api/organizer/registrations') && req.method === 'GET') {
      if (!authorizeAdmin(req, res, cfg, u)) return true;
      const list = await store.listTeams();
      for (const r of list) {
        if (r.payment?.mode === 'native_upi' && r.payment.status === 'pending' && r.payment.expiresAt && Date.now() > Date.parse(r.payment.expiresAt)) {
          await store.mutatePayment(r.id, (team) => {
            if (team.payment.status === 'pending' && team.payment.expiresAt && Date.now() > Date.parse(team.payment.expiresAt)) {
              team.payment.status = 'expired';
              return { changed: true };
            }
            return { changed: false };
          });
          r.payment.status = 'expired';
        }
      }
      return sendJson(res, 200, {
        ok: true,
        database: store.backend,
        config: {
          appRole: cfg.appRole,
          publicSiteUrl: cfg.publicSiteUrl || null,
          merchantUpiId: cfg.merchantUpiId,
          payeeName: cfg.payeeName,
          feeAmount: cfg.feeAmount,
          mode: cfg.mode,
        },
        teams: list.map((r) => adminTeamView(r, cfg)),
      });
    }

    m = p.match(/^\/api\/admin\/teams\/([A-Za-z0-9_-]+)$/);
    if (m && (req.method === 'PUT' || req.method === 'PATCH')) {
      if (!authorizeAdmin(req, res, cfg, u)) return true;
      const teamId = m[1];
      const b = await readJsonBody(req, res, 128 * 1024);
      if (!b) return true;

      const { t, errors } = validateTeam(b, { requireAgreements: false });
      if (errors.length) return sendJson(res, 422, { ok: false, errors });

      const feeInput = b.feeAmount !== undefined ? Number(b.feeAmount) : null;
      if (feeInput !== null && (!Number.isFinite(feeInput) || feeInput < 0 || feeInput > 1_000_000)) {
        return sendJson(res, 422, { ok: false, errors: ['Fee amount must be between 0 and 1,000,000.'] });
      }

      const out = await store.adminUpdateTeam(teamId, { team: t, feeAmount: feeInput, payment: b.payment }, (current, patch, allTeams, usedUtrs) => {
        const clash = checkTeamCollisions(allTeams, patch.team, teamId);
        if (clash.length) return { errorStatus: 409, errors: clash };

        current.teamName = patch.team.teamName;
        current.institution = patch.team.institution;
        current.city = patch.team.city;
        current.source = patch.team.source;
        current.members = patch.team.members;
        if (patch.feeAmount !== null) current.feeAmount = Math.round(patch.feeAmount);

        if (patch.payment && current.payment) {
          const pp = patch.payment;
          if (pp.status !== undefined) {
            if (!PAYMENT_STATUSES.includes(pp.status)) return { errorStatus: 422, errors: ['Invalid payment status.'] };
            current.payment.status = pp.status;
          }
          if (pp.amount !== undefined) {
            const amt = Number(pp.amount);
            if (!Number.isFinite(amt) || amt < 0 || amt > 1_000_000) return { errorStatus: 422, errors: ['Invalid payment amount.'] };
            current.payment.amount = amt;
          } else if (patch.feeAmount !== null && current.payment.status !== 'paid') {
            current.payment.amount = current.feeAmount;
          }
          if (pp.utr !== undefined) {
            const nextUtr = normalizeUtr(pp.utr);
            if (nextUtr && !/^[A-Za-z0-9\-]{6,32}$/.test(nextUtr)) return { errorStatus: 422, errors: ['UTR / reference must be 6–32 letters/digits.'] };
            if (nextUtr && usedUtrs.has(nextUtr)) return { errorStatus: 409, errors: ['This UTR is already assigned to another team.'] };
            current.payment.utr = nextUtr || null;
          }
          if (pp.submittedUtr !== undefined) {
            const sub = normalizeUtr(pp.submittedUtr);
            if (sub && !/^[A-Za-z0-9\-]{6,32}$/.test(sub)) return { errorStatus: 422, errors: ['Submitted UTR format is invalid.'] };
            current.payment.submittedUtr = sub || null;
          }
          if (pp.payerUpi !== undefined) current.payment.payerUpi = str(pp.payerUpi, 80) || null;
          if (pp.reviewNote !== undefined) current.payment.reviewNote = str(pp.reviewNote, 200) || null;
          if (pp.verifiedBy !== undefined) current.payment.verifiedBy = str(pp.verifiedBy, 40) || null;

          if (current.payment.status === 'paid') {
            if (!current.payment.paidAt) current.payment.paidAt = new Date().toISOString();
            if (!current.payment.verifiedBy) current.payment.verifiedBy = 'admin_edit';
            if (!current.payment.utr && current.payment.submittedUtr) {
              if (usedUtrs.has(current.payment.submittedUtr)) return { errorStatus: 409, errors: ['Submitted UTR is already assigned to another team.'] };
              current.payment.utr = current.payment.submittedUtr;
            }
          } else {
            current.payment.paidAt = null;
            if (current.payment.mode === 'native_upi' && current.payment.upiId) {
              current.payment.upiIntent = buildUpiIntent({
                upiId: current.payment.upiId,
                payeeName: current.payment.payeeName || cfg.payeeName,
                amount: current.payment.amount,
                orderId: current.payment.orderId,
                note: `${current.id} ${current.teamName}`,
                includeTr: Boolean(cfg.paytmMid),
              });
            }
          }
        }
        return null;
      });
      if (out.errorStatus) return sendJson(res, out.errorStatus, { ok: false, errors: out.errors });
      return sendJson(res, 200, { ok: true, team: adminTeamView(out.team, cfg) });
    }

    m = p.match(/^\/api\/(?:admin|organizer)\/orders\/([A-Za-z0-9_-]+)\/approve$/);
    if (m && req.method === 'POST') {
      if (!authorizeAdmin(req, res, cfg, u)) return true;
      const teamId = m[1];
      const b = await readJsonBody(req, res);
      if (!b) return true;
      const bankUtr = normalizeUtr(b.bankUtr);
      const receivedAmount = Number(b.receivedAmount);
      if (!isValidUtr(bankUtr)) return sendJson(res, 422, { ok: false, errors: ['Enter the 12-digit UTR from your bank/merchant statement.'] });

      const out = await store.mutatePayment(teamId, async (team, usedUtrs) => {
        if (team.payment.status === 'paid') return { errorStatus: 409, errors: ['Team is already marked paid.'] };
        if (!Number.isFinite(receivedAmount) || Math.round(receivedAmount * 100) !== Math.round(Number(team.payment.amount) * 100)) {
          return { errorStatus: 422, errors: [`Confirmed amount must equal ₹${team.payment.amount}.`] };
        }
        if (team.payment.status === 'review' && team.payment.submittedUtr && team.payment.submittedUtr !== bankUtr) {
          return { errorStatus: 422, errors: ["Bank UTR doesn't match the UTR submitted by the team. Reject instead so they can resubmit."] };
        }
        if (usedUtrs.has(bankUtr)) return { errorStatus: 409, errors: ['This UTR is already confirmed for another team.'] };
        team.payment.status = 'paid';
        team.payment.utr = bankUtr;
        team.payment.verifiedBy = 'utr_review';
        team.payment.paidAt = new Date().toISOString();
        team.payment.reviewNote = null;
        return { changed: true };
      });
      if (out.errorStatus) return sendJson(res, out.errorStatus, { ok: false, errors: out.errors });
      return sendJson(res, 200, { ok: true, payment: publicPaymentView(out.team, cfg) });
    }

    m = p.match(/^\/api\/(?:admin|organizer)\/orders\/([A-Za-z0-9_-]+)\/reject$/);
    if (m && req.method === 'POST') {
      if (!authorizeAdmin(req, res, cfg, u)) return true;
      const teamId = m[1];
      const b = await readJsonBody(req, res);
      if (!b) return true;
      const reason = str(b.reason, 200);
      const out = await store.mutatePayment(teamId, async (team) => {
        if (team.payment.status !== 'review') return { errorStatus: 409, errors: ['Only orders awaiting UTR review can be rejected.'] };
        const canRetry = (team.payment.utrAttempts || 0) < MAX_UTR_ATTEMPTS;
        team.payment.status = canRetry ? 'pending' : 'expired';
        team.payment.reviewNote = reason || `UTR ${team.payment.submittedUtr} was not found in the merchant account.`;
        if (canRetry) team.payment.expiresAt = new Date(Date.now() + cfg.orderExpiryMinutes * 60_000).toISOString();
        return { changed: true };
      });
      if (out.errorStatus) return sendJson(res, out.errorStatus, { ok: false, errors: out.errors });
      return sendJson(res, 200, { ok: true, payment: publicPaymentView(out.team, cfg) });
    }

    m = p.match(/^\/api\/(?:admin|organizer)\/teams\/([A-Za-z0-9_-]+)$/);
    if (m && req.method === 'DELETE') {
      if (!authorizeAdmin(req, res, cfg, u)) return true;
      const out = await store.deleteTeam(m[1], u.searchParams.get('force') === '1');
      if (out.errorStatus) return sendJson(res, out.errorStatus, { ok: false, errors: out.errors });
      return sendJson(res, 200, { ok: true });
    }

    m = p.match(/^\/api\/(?:admin|organizer)\/orders\/([A-Za-z0-9_-]+)\/screenshot$/);
    if (m && req.method === 'GET') {
      if (!authorizeAdmin(req, res, cfg, u)) return true;
      const raw = await store.getScreenshot(m[1]);
      if (!raw) return sendJson(res, 404, { ok: false, errors: ['No screenshot uploaded for this order.'] });
      const parsed = parseScreenshotDataUrl(raw);
      if (parsed.error) return sendJson(res, 500, { ok: false, errors: ['Stored screenshot is invalid.'] });
      res.writeHead(200, { 'content-type': parsed.mime, 'cache-control': 'no-store' });
      res.end(parsed.buf);
      return true;
    }

    m = p.match(/^\/api\/admin\/teams\/([A-Za-z0-9_-]+)\/send-confirmation$/);
    if (m && req.method === 'POST') {
      if (!authorizeAdmin(req, res, cfg, u)) return true;
      const team = await store.getTeam(m[1]);
      if (!team) return sendJson(res, 404, { ok: false, errors: ['Team not found.'] });
      try {
        const results = await sendConfirmationEmails(team, EVENT_META);
        const updated = await store.recordEmailSent(team.id, 'confirmation');
        return sendJson(res, 200, { ok: true, results, team: adminTeamView(updated || team, cfg) });
      } catch (e) {
        return sendJson(res, 502, { ok: false, errors: [e.message || 'Could not send confirmation emails.'] });
      }
    }

    m = p.match(/^\/api\/admin\/teams\/([A-Za-z0-9_-]+)\/send-coupons$/);
    if (m && req.method === 'POST') {
      if (!authorizeAdmin(req, res, cfg, u)) return true;
      const team = await store.prepareCoupons(m[1]);
      if (!team) return sendJson(res, 404, { ok: false, errors: ['Team not found.'] });
      try {
        const results = await sendFoodCouponEmails(team, EVENT_META);
        const updated = await store.recordEmailSent(team.id, 'coupons');
        return sendJson(res, 200, { ok: true, results, team: adminTeamView(updated || team, cfg) });
      } catch (e) {
        return sendJson(res, 502, { ok: false, errors: [e.message || 'Could not send food coupon emails.'] });
      }
    }

    if (p === '/api/admin/coupons/redeem' && req.method === 'POST') {
      if (!authorizeAdmin(req, res, cfg, u)) return true;
      const b = await readJsonBody(req, res);
      if (!b) return true;
      const resRedeem = await store.redeemCoupon(b.code);
      if (resRedeem.errorStatus) return sendJson(res, resRedeem.errorStatus, { ok: false, errors: resRedeem.errors });
      return sendJson(res, 200, resRedeem);
    }

    if (p === '/api/registrations.csv' && req.method === 'GET') {
      if (!authorizeAdmin(req, res, cfg, u)) return true;
      const head = [
        'team_id', 'team_name', 'institution', 'city', 'source', 'registered_at',
        'order_id', 'fee_amount', 'payment_status', 'utr', 'submitted_utr', 'payer_upi', 'has_screenshot', 'verified_by', 'paid_at',
        'confirmation_sent_at', 'coupons_sent_at',
        'member', 'name', 'email', 'phone', 'college_id', 'year', 'branch', 'github',
        'dinner_code', 'dinner_redeemed', 'breakfast_code', 'breakfast_redeemed',
      ];
      const rows = [head.join(',')];
      const list = await store.listTeams();
      list.forEach((r) => {
        const py = r.payment || {};
        r.members.forEach((mem, i) => rows.push([
          r.id, r.teamName, r.institution, r.city, r.source, r.registeredAt,
          py.orderId || '', r.feeAmount || FEE_AMOUNT, py.status || '', py.utr || '',
          py.submittedUtr || '', py.payerUpi || '', py.hasScreenshot ? 'yes' : 'no', py.verifiedBy || '', py.paidAt || '',
          r.confirmationSentAt || '', r.couponsSentAt || '',
          i === 0 ? 'leader' : i + 1, mem.name, mem.email, mem.phone, mem.collegeId, mem.year, mem.branch, mem.github,
          mem.dinnerCode || '', mem.dinnerRedeemed ? 'yes' : 'no', mem.breakfastCode || '', mem.breakfastRedeemed ? 'yes' : 'no',
        ].map(csvCell).join(',')));
      });
      res.writeHead(200, {
        'content-type': 'text/csv; charset=utf-8',
        'content-disposition': 'attachment; filename="registrations.csv"',
        'cache-control': 'no-store',
      });
      res.end('\uFEFF' + rows.join('\r\n'));
      return true;
    }

    if (p.startsWith('/api/')) {
      sendJson(res, 404, { ok: false, errors: ['Not found.'] });
      return true;
    }
    return false;
  }

  function mapPath(p, appRole) {
    if (p.includes('..') || p.includes('\\')) return null;
    if (appRole === 'admin' && (p === '/' || p === '/index.html')) {
      return path.join(ROOT, 'pages/admin.html');
    }
    if (PAGES[p]) return path.join(ROOT, PAGES[p]);
    if (PUBLIC.has(p)) return path.join(ROOT, 'public', p);
    for (const [from, to] of PREFIX) if (p.startsWith(from)) return path.join(ROOT, to, p.slice(from.length));
    return null;
  }

  async function handler(req, res) {
    await ensureInit();
    const u = new URL(req.url, 'http://x');
    if (u.pathname.startsWith('/api/')) {
      await handleApi(req, res, u);
      return;
    }
    const cfg = getGatewayConfig(FEE_AMOUNT);
    const p = u.pathname;
    const isAdminPage = p === '/admin' || p === '/admin.html' || p === '/organizer'
      || (cfg.appRole === 'admin' && (p === '/' || p === '/index.html'));
    const isAdminAsset = p === '/css/admin.css' || p === '/js/admin.js' || p === '/js/jsQR.js';
    const isTeamPage = p === '/register' || p === '/register.html' || p === '/auth' || p === '/pass';

    if (cfg.appRole === 'teams' && (isAdminPage || isAdminAsset)) {
      res.writeHead(404, { 'content-type': 'text/plain' });
      return res.end('not found');
    }
    if (cfg.appRole === 'admin' && isTeamPage) {
      res.writeHead(404, { 'content-type': 'text/plain' });
      return res.end('not found');
    }
    if (isAdminPage && !cfg.organizerKey && !isLocalDirect(req)) {
      res.writeHead(403, { 'content-type': 'text/plain' });
      return res.end('forbidden (set ADMIN_KEY in environment variables for remote access)');
    }
    if (p === '/organizer') {
      res.writeHead(302, { location: cfg.appRole === 'admin' ? '/' : '/admin' });
      return res.end();
    }
    if (p === '/auth' || p === '/pass') {
      res.writeHead(302, { location: '/register' });
      return res.end();
    }
    if (p.startsWith('/yg/')) {
      res.writeHead(p.endsWith('.js') ? 200 : 204, { 'content-type': 'text/javascript' });
      return res.end('');
    }
    if (u.searchParams.has('_rsc') || req.headers['rsc']) {
      res.writeHead(204, { 'content-type': 'text/plain' });
      return res.end();
    }
    let f = mapPath(decodeURIComponent(p), cfg.appRole);
    if (!f) { res.writeHead(404, { 'content-type': 'text/plain' }); return res.end('not found'); }
    if (!f.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
    if (path.resolve(f).toLowerCase().startsWith(DATA_DIR.toLowerCase())) {
      res.writeHead(404, { 'content-type': 'text/plain' });
      return res.end('not found');
    }
    if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
    if (!fs.existsSync(f) && fs.existsSync(f + '.html')) f += '.html';
    if (!fs.existsSync(f)) { res.writeHead(404, { 'content-type': 'text/plain' }); return res.end('not found'); }
    res.writeHead(200, { 'content-type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-cache' });
    fs.createReadStream(f).pipe(res);
  }

  return { handler, store, ensureInit };
}
