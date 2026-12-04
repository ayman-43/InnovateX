// Brevo transactional email service with dual-key failover (BREVO_API_KEY_1 -> BREVO_API_KEY_2)
// and pure-Node PNG QR generator for Dinner & Morning Breakfast food coupons.
import { createRequire } from 'module';
import zlib from 'zlib';

const require = createRequire(import.meta.url);
const QR = require('../js/qr.js');

const BREVO_ENDPOINT = 'https://api.brevo.com/v3/smtp/email';

// ---- Pure-Node 8-bit grayscale PNG generator for QR attachments --------------------------------
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

export function qrPngBuffer(text, scale = 8) {
  const qr = QR.encodeMatrix(String(text));
  const quiet = 4;
  const mods = qr.size + quiet * 2;
  const px = mods * scale;
  const stride = px + 1;
  const raw = Buffer.alloc(px * stride, 255);

  for (let y = 0; y < px; y++) {
    const rowOff = y * stride;
    raw[rowOff] = 0; // filter type 0
    const my = Math.floor(y / scale) - quiet;
    if (my < 0 || my >= qr.size) continue;
    for (let x = 0; x < px; x++) {
      const mx = Math.floor(x / scale) - quiet;
      if (mx >= 0 && mx < qr.size && qr.matrix[my][mx]) raw[rowOff + 1 + x] = 15;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(px, 0);
  ihdr.writeUInt32BE(px, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 0; // grayscale
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function qrHtmlTable(text, cellPx = 4) {
  const qr = QR.encodeMatrix(String(text));
  const rows = [];
  for (let y = 0; y < qr.size; y++) {
    let cells = '';
    for (let x = 0; x < qr.size; x++) {
      cells += `<td style="width:${cellPx}px;height:${cellPx}px;padding:0;margin:0;background:${qr.matrix[y][x] ? '#0b1f4b' : '#ffffff'};font-size:0;line-height:0"></td>`;
    }
    rows.push(`<tr>${cells}</tr>`);
  }
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;background:#ffffff;border:8px solid #ffffff;margin:0 auto">${rows.join('')}</table>`;
}

// ---- Brevo Dual-Key Failover Client ------------------------------------------------------------
const keyCooldowns = new Map();

export function getBrevoSlots() {
  const senderName = (process.env.BREVO_SENDER_NAME || 'InnovateX SGBIT').trim();
  const slots = [];
  const k1 = (process.env.BREVO_API_KEY_1 || '').trim();
  const e1 = (process.env.BREVO_SENDER_EMAIL_1 || 'asamol918@gmail.com').trim();
  if (k1 && e1) slots.push({ id: 'brevo_1', key: k1, senderEmail: e1, senderName });

  const k2 = (process.env.BREVO_API_KEY_2 || '').trim();
  const e2 = (process.env.BREVO_SENDER_EMAIL_2 || 'amolkumbhar371@gmail.com').trim();
  if (k2 && e2) slots.push({ id: 'brevo_2', key: k2, senderEmail: e2, senderName });
  return slots;
}

export async function sendBrevoEmail({ to, subject, htmlContent, textContent, attachments = [] }) {
  const slots = getBrevoSlots();
  if (!slots.length) {
    throw new Error('No Brevo API keys configured in .env (BREVO_API_KEY_1 / BREVO_API_KEY_2).');
  }

  const now = Date.now();
  const ordered = [
    ...slots.filter((s) => (keyCooldowns.get(s.id) || 0) <= now),
    ...slots.filter((s) => (keyCooldowns.get(s.id) || 0) > now),
  ];

  const errors = [];
  for (const slot of ordered) {
    try {
      const payload = {
        sender: { name: slot.senderName, email: slot.senderEmail },
        to,
        subject,
        htmlContent,
        textContent,
        ...(attachments.length ? { attachment: attachments } : {}),
      };
      const res = await fetch(BREVO_ENDPOINT, {
        method: 'POST',
        headers: {
          'api-key': slot.key,
          'content-type': 'application/json',
          'accept': 'application/json',
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(15_000),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.messageId) {
        return { ok: true, provider: slot.id, sender: slot.senderEmail, messageId: data.messageId };
      }
      const msg = data.message || `HTTP ${res.status}`;
      if (res.status === 429 || res.status === 402 || /credit|limit|quota/i.test(msg)) {
        keyCooldowns.set(slot.id, Date.now() + 15 * 60_000);
      }
      errors.push(`${slot.id}: ${msg}`);
    } catch (err) {
      errors.push(`${slot.id}: ${err.message || 'request failed'}`);
    }
  }
  throw new Error(`Brevo delivery failed (${errors.join(' | ')})`);
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export async function sendConfirmationEmails(team, eventMeta = {}) {
  const eventName = eventMeta.name || 'InnovateX 2026';
  const venue = eventMeta.venue || 'SG Balekundri Institute of Technology, Belagavi';
  const dates = eventMeta.dates || '21–22 December 2026';
  const checkIn = eventMeta.checkIn || '1:00 PM, 21 December 2026';
  const p = team.payment || {};
  const feeStr = `₹${Number(p.amount || team.feeAmount || 0).toLocaleString('en-IN')}`;
  const utrStr = p.utr || p.submittedUtr || 'Verified';

  const rosterRows = (team.members || []).map((m, idx) => `
    <tr>
      <td style="padding:8px 10px;border-bottom:1px solid #1f335c;color:#f3f0e2">${esc(m.name)}${idx === 0 ? ' <span style="color:#6ad5e7;font-size:11px">(Leader)</span>' : ''}</td>
      <td style="padding:8px 10px;border-bottom:1px solid #1f335c;font-family:monospace;color:#ffd84d">${esc(m.collegeId)}</td>
      <td style="padding:8px 10px;border-bottom:1px solid #1f335c;color:#b8c4e6">${esc(m.email)}</td>
    </tr>
  `).join('');

  const results = [];
  for (let i = 0; i < (team.members || []).length; i++) {
    const m = team.members[i];
    const htmlContent = `
<!DOCTYPE html><html><body style="margin:0;padding:24px;background:#061431;font-family:Arial,sans-serif;color:#f3f0e2">
  <table role="presentation" width="100%" style="max-width:620px;margin:0 auto;background:#0f2753;border:2px solid #2b4b8c;border-collapse:collapse">
    <tr><td style="padding:22px 24px;border-bottom:2px solid #2b4b8c;background:#0b1f4b">
      <div style="font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#6ad5e7;font-weight:bold">${esc(dates)} · Co-partnered with AWS</div>
      <h1 style="margin:6px 0 0;font-size:26px;color:#ffd84d">${esc(eventName)} · Registration Confirmed</h1>
    </td></tr>
    <tr><td style="padding:22px 24px">
      <p style="margin:0 0 14px;font-size:15px;line-height:1.5;color:#f3f0e2">Hi <b>${esc(m.name)}</b>, your team <b>${esc(team.teamName)}</b> (${esc(team.id)}) is officially confirmed for <b>${esc(eventName)}</b>!</p>
      <table role="presentation" width="100%" style="background:#061431;border:1px solid #2b4b8c;border-collapse:collapse;margin:16px 0;font-size:14px">
        <tr><td style="padding:8px 12px;color:#b8c4e6">Team ID</td><td style="padding:8px 12px;font-family:monospace;font-weight:bold;color:#a8e27c">${esc(team.id)}</td></tr>
        <tr><td style="padding:8px 12px;color:#b8c4e6">Team Name</td><td style="padding:8px 12px;color:#f3f0e2">${esc(team.teamName)}</td></tr>
        <tr><td style="padding:8px 12px;color:#b8c4e6">Institution</td><td style="padding:8px 12px;color:#f3f0e2">${esc(team.institution)}, ${esc(team.city)}</td></tr>
        <tr><td style="padding:8px 12px;color:#b8c4e6">Fee Paid</td><td style="padding:8px 12px;color:#a8e27c;font-weight:bold">${esc(feeStr)} (UTR: ${esc(utrStr)})</td></tr>
        <tr><td style="padding:8px 12px;color:#b8c4e6">Check-in</td><td style="padding:8px 12px;color:#f3f0e2">${esc(checkIn)}</td></tr>
        <tr><td style="padding:8px 12px;color:#b8c4e6">Venue</td><td style="padding:8px 12px;color:#f3f0e2">${esc(venue)}</td></tr>
      </table>
      <h3 style="margin:18px 0 8px;font-size:14px;text-transform:uppercase;letter-spacing:1px;color:#6ad5e7">Confirmed Team Roster</h3>
      <table role="presentation" width="100%" style="background:#061431;border:1px solid #2b4b8c;border-collapse:collapse;font-size:13px">
        <tr style="background:#0b1f4b"><th align="left" style="padding:8px 10px;color:#b8c4e6">Name</th><th align="left" style="padding:8px 10px;color:#b8c4e6">USN / ID</th><th align="left" style="padding:8px 10px;color:#b8c4e6">Email</th></tr>
        ${rosterRows}
      </table>
      <p style="margin:18px 0 0;font-size:13px;line-height:1.5;color:#b8c4e6">Please carry your <b>physical college ID card</b>, laptop, charger, and offline docs/SDKs for Phase 01.</p>
    </td></tr>
  </table>
</body></html>`;

    const textContent = `${eventName} Registration Confirmed!\nHi ${m.name},\nTeam: ${team.teamName} (${team.id})\nFee Paid: ${feeStr} | UTR: ${utrStr}\nCheck-in: ${checkIn}\nVenue: ${venue}\nBring your physical college ID card and laptop.`;

    const sent = await sendBrevoEmail({
      to: [{ email: m.email, name: m.name }],
      subject: `[Confirmed] ${eventName} Registration — ${team.teamName} (${team.id})`,
      htmlContent,
      textContent,
    });
    results.push({ member: m.name, email: m.email, ...sent });
  }
  return results;
}

export async function sendFoodCouponEmails(team, eventMeta = {}) {
  const eventName = eventMeta.name || 'InnovateX 2026';
  const venue = eventMeta.venue || 'SG Balekundri Institute of Technology, Belagavi';
  const results = [];

  for (let i = 0; i < (team.members || []).length; i++) {
    const m = team.members[i];
    const dinnerQrData = `INNOVATEX|DINNER|${m.dinnerCode}|${team.id}|${m.collegeId}`;
    const breakfastQrData = `INNOVATEX|BREAKFAST|${m.breakfastCode}|${team.id}|${m.collegeId}`;

    const dinnerTable = qrHtmlTable(dinnerQrData, 3);
    const breakfastTable = qrHtmlTable(breakfastQrData, 3);

    const safeUsn = String(m.collegeId || `member-${i + 1}`).replace(/[^A-Za-z0-9_-]/g, '');
    const dinnerPng = qrPngBuffer(dinnerQrData, 8).toString('base64');
    const breakfastPng = qrPngBuffer(breakfastQrData, 8).toString('base64');

    const htmlContent = `
<!DOCTYPE html><html><body style="margin:0;padding:24px;background:#061431;font-family:Arial,sans-serif;color:#f3f0e2">
  <table role="presentation" width="100%" style="max-width:620px;margin:0 auto;background:#0f2753;border:2px solid #2b4b8c;border-collapse:collapse">
    <tr><td style="padding:20px 24px;border-bottom:2px solid #2b4b8c;background:#0b1f4b">
      <div style="font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#6ad5e7;font-weight:bold">${esc(eventName)} · Meal Passes</div>
      <h1 style="margin:6px 0 0;font-size:24px;color:#ffd84d">Your Official Food Coupons</h1>
      <p style="margin:6px 0 0;font-size:13px;color:#b8c4e6">${esc(m.name)} (${esc(m.collegeId)}) · Team <b>${esc(team.teamName)}</b> (${esc(team.id)})</p>
    </td></tr>
    <tr><td style="padding:20px 24px">
      <p style="margin:0 0 16px;font-size:14px;color:#b8c4e6">Show these QR passes (or the attached PNGs) at the food counter at <b>${esc(venue)}</b>. Each coupon is valid for a single scan.</p>

      <table role="presentation" width="100%" style="background:#061431;border:2px solid #6ad5e7;border-collapse:collapse;margin-bottom:18px">
        <tr><td style="padding:16px;text-align:center">
          <div style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#6ad5e7;font-weight:bold">Coupon 01 · Day 1 Night</div>
          <h2 style="margin:4px 0 6px;font-size:20px;color:#f3f0e2">Dinner Food Coupon</h2>
          <div style="font-size:13px;color:#b8c4e6;margin-bottom:14px">21 December 2026 · 08:30 PM – 09:30 PM</div>
          ${dinnerTable}
          <div style="margin-top:12px;font-family:monospace;font-size:15px;font-weight:bold;color:#a8e27c">${esc(m.dinnerCode)}</div>
          <div style="margin-top:4px;font-size:12px;color:#b8c4e6">${esc(m.name)} · ${esc(m.collegeId)}</div>
        </td></tr>
      </table>

      <table role="presentation" width="100%" style="background:#061431;border:2px solid #a8e27c;border-collapse:collapse">
        <tr><td style="padding:16px;text-align:center">
          <div style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#a8e27c;font-weight:bold">Coupon 02 · Day 2 Morning</div>
          <h2 style="margin:4px 0 6px;font-size:20px;color:#f3f0e2">Morning Breakfast Food Coupon</h2>
          <div style="font-size:13px;color:#b8c4e6;margin-bottom:14px">22 December 2026 · 07:00 AM</div>
          ${breakfastTable}
          <div style="margin-top:12px;font-family:monospace;font-size:15px;font-weight:bold;color:#ffd84d">${esc(m.breakfastCode)}</div>
          <div style="margin-top:4px;font-size:12px;color:#b8c4e6">${esc(m.name)} · ${esc(m.collegeId)}</div>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;

    const textContent = `${eventName} Food Coupons for ${m.name} (${m.collegeId})\nTeam: ${team.teamName} (${team.id})\n\n1) Dinner Coupon (21 Dec, 08:30 PM - 09:30 PM): ${m.dinnerCode}\n2) Morning Breakfast Coupon (22 Dec, 07:00 AM): ${m.breakfastCode}\n\nShow the attached QR PNGs or coupon codes at the food counter.`;

    const sent = await sendBrevoEmail({
      to: [{ email: m.email, name: m.name }],
      subject: `[Food Coupons] ${eventName} Dinner & Breakfast Passes — ${m.name} (${team.id})`,
      htmlContent,
      textContent,
      attachments: [
        { name: `dinner-coupon-${safeUsn}.png`, content: dinnerPng },
        { name: `breakfast-coupon-${safeUsn}.png`, content: breakfastPng },
      ],
    });
    results.push({ member: m.name, email: m.email, dinnerCode: m.dinnerCode, breakfastCode: m.breakfastCode, ...sent });
  }
  return results;
}
