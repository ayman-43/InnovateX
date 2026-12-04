// UPI Payment Gateway integration supporting both:
// 1. External UPI-Gateway-saas server (https://github.com/mynkdev-21/UPI-Gateway-saas) via /api/v1/orders + HMAC webhooks.
// 2. Built-in native Node.js UPI QR + UTR (+ optional Paytm Business polling) when external gateway env vars are unset.
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export const MAX_UTR_ATTEMPTS = 3;
export const UTR_GRACE_MS = 60 * 60 * 1000;
const WEBHOOK_TOLERANCE_SEC = 300;
const DEFAULT_PAYTM_STATUS_URL = 'https://securegw.paytm.in/merchant-status/getTxnStatus';

export function loadEnvFile(rootDir) {
  const envPath = path.join(rootDir, '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = val;
  }
}

export function getGatewayConfig(defaultFeeAmount = 12500, defaultPayeeName = 'InnovateX SGBIT') {
  const gatewayUrl = (process.env.UPI_GATEWAY_URL || '').trim().replace(/\/+$/, '');
  const apiKey = (process.env.UPI_GATEWAY_API_KEY || '').trim();
  const apiSecret = (process.env.UPI_GATEWAY_API_SECRET || '').trim();
  const webhookSecret = (process.env.UPI_GATEWAY_WEBHOOK_SECRET || '').trim();
  const accountIdRaw = (process.env.UPI_GATEWAY_ACCOUNT_ID || '').trim();
  const paymentAccountId = /^\d+$/.test(accountIdRaw) ? Number(accountIdRaw) : null;
  const forceManualUtr = /^(1|true|yes)$/i.test((process.env.UPI_GATEWAY_FORCE_MANUAL_UTR || '').trim());

  const merchantUpiId = (process.env.MERCHANT_UPI_ID || '').trim();
  const payeeName = (process.env.MERCHANT_PAYEE_NAME || defaultPayeeName).trim().slice(0, 50);
  const expiryRaw = Number(process.env.ORDER_EXPIRY_MINUTES || 15);
  const orderExpiryMinutes = Number.isFinite(expiryRaw) && expiryRaw >= 5 && expiryRaw <= 120 ? Math.floor(expiryRaw) : 15;
  const paytmMid = (process.env.PAYTM_BUSINESS_MID || '').trim();
  const paytmStatusUrl = (process.env.PAYTM_STATUS_URL || DEFAULT_PAYTM_STATUS_URL).trim();
  const organizerKey = (process.env.ADMIN_KEY || process.env.ORGANIZER_KEY || '').trim();
  const rawRole = (process.env.APP_ROLE || 'all').trim().toLowerCase();
  const appRole = ['teams', 'admin', 'all'].includes(rawRole) ? rawRole : 'all';
  const publicSiteUrl = (process.env.PUBLIC_SITE_URL || '').trim().replace(/\/+$/, '');

  const useExternal = Boolean(gatewayUrl && apiKey && apiSecret);
  return {
    appRole,
    publicSiteUrl,
    mode: useExternal ? 'upi_gateway_saas' : 'native_upi',
    feeAmount: defaultFeeAmount,
    gatewayUrl,
    apiKey,
    apiSecret,
    webhookSecret,
    paymentAccountId,
    forceManualUtr,
    merchantUpiId,
    payeeName,
    orderExpiryMinutes,
    paytmMid,
    paytmStatusUrl,
    organizerKey,
    merchantConfigured: useExternal || Boolean(merchantUpiId),
  };
}

export function buildUpiIntent({ scheme = 'upi://pay', upiId, payeeName, amount, orderId, note, includeTr = false }) {
  if (!upiId) return null;
  const params = new URLSearchParams();
  params.set('pa', upiId);
  if (payeeName) params.set('pn', payeeName);
  params.set('am', Number(amount).toFixed(2));
  params.set('cu', 'INR');
  // Omit `tr` for manual/plain UPI IDs per NPCI P2P/manual guidelines (same rule as UPI-Gateway-saas Order::upiIntentUrl).
  if (includeTr && orderId) params.set('tr', orderId);
  if (note || orderId) params.set('tn', (note || orderId).slice(0, 50));
  return `${scheme}?${params.toString().replace(/\+/g, '%20')}`;
}

export function extractUpiIdFromIntent(intentUrl) {
  if (!intentUrl) return null;
  try {
    const q = intentUrl.indexOf('?');
    if (q === -1) return null;
    return new URLSearchParams(intentUrl.slice(q + 1)).get('pa') || null;
  } catch {
    return null;
  }
}

export function buildUpiAppLinks(upiIntent) {
  if (!upiIntent || !upiIntent.startsWith('upi://pay?')) return [];
  const query = upiIntent.slice('upi://pay?'.length);
  return [
    { name: 'GPay', href: `tez://upi/pay?${query}`, icon: '/images/upi/gpay.svg' },
    { name: 'PhonePe', href: `phonepe://pay?${query}`, icon: '/images/upi/phonepe.svg' },
    { name: 'Paytm', href: `paytmmp://pay?${query}`, icon: '/images/upi/paytm.svg' },
    { name: 'BHIM', href: upiIntent, icon: '/images/upi/bhim.svg' },
  ];
}

export function isValidUtr(utr) {
  return /^\d{12}$/.test(String(utr || '').trim());
}

export function normalizeUtr(utr) {
  return String(utr || '').trim();
}

export function acceptsCustomerUtr(payment) {
  if (!payment || payment.status === 'paid' || payment.status === 'review') return false;
  if ((payment.utrAttempts || 0) >= MAX_UTR_ATTEMPTS) return false;
  if (payment.mode === 'upi_gateway_saas' && payment.paymentUrl && !payment.upiIntent && !payment.forceManualUtr) return false;
  if (payment.status === 'pending') return true;
  if (payment.status === 'expired' && payment.expiresAt) {
    const exp = Date.parse(payment.expiresAt);
    return Number.isFinite(exp) && Date.now() <= exp + UTR_GRACE_MS;
  }
  return false;
}

export function isTokenMatch(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

async function callGatewayApi(config, method, pathname, body) {
  const url = `${config.gatewayUrl}${pathname}`;
  const res = await fetch(url, {
    method,
    headers: {
      'X-Api-Key': config.apiKey,
      'X-Api-Secret': config.apiSecret,
      'Accept': 'application/json',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(12_000),
  });
  let data = null;
  try { data = await res.json(); } catch {}
  if (!res.ok || !data || data.success === false) {
    const msg = data?.message || (data?.errors && Object.values(data.errors).flat()[0]) || `Gateway error (${res.status})`;
    const err = new Error(msg);
    err.status = res.status;
    throw err;
  }
  return data.data;
}

export async function createOrderForTeam(team, config, attemptSuffix = '') {
  const leader = team.members[0] || {};
  const feeAmount = Number(config.feeAmount || 12500);
  const orderToken = team.payment?.orderToken || crypto.randomBytes(16).toString('hex');

  if (config.mode === 'upi_gateway_saas') {
    const payload = {
      amount: feeAmount,
      client_order_id: attemptSuffix ? `${team.id}-${attemptSuffix}` : team.id,
      customer_name: leader.name,
      customer_email: leader.email,
      customer_mobile: leader.phone,
      note: `InnovateX ${team.id} ${team.teamName}`.slice(0, 50),
      ...(config.paymentAccountId ? { payment_account_id: config.paymentAccountId } : {}),
    };
    const d = await callGatewayApi(config, 'POST', '/api/v1/orders', payload);
    const upiIntent = d.upi_intent || null;
    return {
      mode: 'upi_gateway_saas',
      orderId: d.order_id,
      clientOrderId: d.client_order_id || payload.client_order_id,
      orderToken,
      amount: Number(d.amount || feeAmount),
      currency: d.currency || 'INR',
      status: d.status || 'pending',
      environment: d.environment || (d.test ? 'sandbox' : 'live'),
      test: Boolean(d.test),
      upiId: extractUpiIdFromIntent(upiIntent),
      payeeName: config.payeeName,
      upiIntent,
      paymentUrl: d.payment_url || null,
      forceManualUtr: config.forceManualUtr,
      utr: d.utr || null,
      submittedUtr: d.submitted_utr || null,
      utrSubmittedAt: null,
      utrAttempts: 0,
      payerUpi: null,
      reviewNote: null,
      verifiedBy: d.verified_by || null,
      paidAt: d.paid_at || null,
      expiresAt: d.expires_at || new Date(Date.now() + config.orderExpiryMinutes * 60_000).toISOString(),
      createdAt: d.created_at || new Date().toISOString(),
      processedEventIds: [],
      lastEventSequence: 0,
    };
  }

  const orderId = 'ORD' + crypto.randomBytes(8).toString('hex').toUpperCase();
  const upiIntent = buildUpiIntent({
    upiId: config.merchantUpiId,
    payeeName: config.payeeName,
    amount: feeAmount,
    orderId,
    note: `${team.id} ${team.teamName}`,
    includeTr: Boolean(config.paytmMid),
  });
  return {
    mode: 'native_upi',
    orderId,
    clientOrderId: team.id,
    orderToken,
    amount: feeAmount,
    currency: 'INR',
    status: 'pending',
    environment: 'live',
    test: false,
    upiId: config.merchantUpiId || null,
    payeeName: config.payeeName,
    upiIntent,
    paymentUrl: null,
    forceManualUtr: false,
    utr: null,
    submittedUtr: null,
    utrSubmittedAt: null,
    utrAttempts: 0,
    payerUpi: null,
    reviewNote: null,
    verifiedBy: null,
    paidAt: null,
    expiresAt: new Date(Date.now() + config.orderExpiryMinutes * 60_000).toISOString(),
    createdAt: new Date().toISOString(),
    processedEventIds: [],
    lastEventSequence: 0,
  };
}

async function checkPaytmBusinessOrder(payment, config) {
  if (!config.paytmMid || !payment.orderId) return null;
  const query = encodeURIComponent(JSON.stringify({ MID: config.paytmMid, ORDERID: payment.orderId }));
  const sep = config.paytmStatusUrl.includes('?') ? '&' : '?';
  const res = await fetch(`${config.paytmStatusUrl}${sep}JsonData=${query}`, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(8_000),
  });
  if (!res.ok) return null;
  const data = await res.json();
  if (!data || data.STATUS !== 'TXN_SUCCESS') return null;
  if (data.ORDERID !== payment.orderId) return null;
  if ((data.CURRENCY || 'INR') !== 'INR') return null;
  const txnAmt = Number(data.TXNAMOUNT);
  if (!Number.isFinite(txnAmt) || Math.round(txnAmt * 100) !== Math.round(Number(payment.amount) * 100)) return null;
  const utr = String(data.BANKTXNID || data.TXNID || '').trim();
  if (!utr) return null;
  return { utr, paidAt: new Date().toISOString() };
}

export async function syncOrderStatus(team, config, existingUtrSet) {
  const p = team.payment;
  if (!p || p.status === 'paid') return false;

  let changed = false;
  if (config.mode === 'upi_gateway_saas' && p.orderId) {
    try {
      const d = await callGatewayApi(config, 'GET', `/api/v1/orders/${encodeURIComponent(p.orderId)}`);
      if (d.status && d.status !== p.status) { p.status = d.status; changed = true; }
      if (d.utr && d.utr !== p.utr && (!existingUtrSet || !existingUtrSet.has(d.utr))) {
        p.utr = d.utr; changed = true;
      }
      if (d.paid_at && d.paid_at !== p.paidAt) { p.paidAt = d.paid_at; changed = true; }
      if (d.verified_by && d.verified_by !== p.verifiedBy) { p.verifiedBy = d.verified_by; changed = true; }
      if (d.upi_intent && d.upi_intent !== p.upiIntent) {
        p.upiIntent = d.upi_intent;
        p.upiId = extractUpiIdFromIntent(d.upi_intent);
        changed = true;
      }
      if (d.payment_url && d.payment_url !== p.paymentUrl) { p.paymentUrl = d.payment_url; changed = true; }
    } catch {
      // Keep local state if remote gateway temporarily unreachable during poll
    }
  } else if (p.mode === 'native_upi') {
    const exp = p.expiresAt ? Date.parse(p.expiresAt) : Infinity;
    const withinLateGrace = Number.isFinite(exp) && Date.now() <= exp + 24 * 60 * 60 * 1000;
    if (config.paytmMid && (p.status === 'pending' || (p.status === 'expired' && withinLateGrace))) {
      try {
        const hit = await checkPaytmBusinessOrder(p, config);
        if (hit && (!existingUtrSet || !existingUtrSet.has(hit.utr))) {
          p.status = 'paid';
          p.utr = hit.utr;
          p.verifiedBy = 'paytm_business';
          p.paidAt = hit.paidAt;
          p.reviewNote = null;
          changed = true;
        }
      } catch {}
    }
    if (p.status === 'pending' && Number.isFinite(exp) && Date.now() > exp) {
      p.status = 'expired';
      changed = true;
    }
  }
  return changed;
}

export function verifyWebhookSignature(rawBody, signatureHeader, secret, nowSec = Math.floor(Date.now() / 1000)) {
  if (!secret || typeof signatureHeader !== 'string') return false;
  const m = signatureHeader.match(/^t=(\d+),v1=([a-f0-9]{64})$/i);
  if (!m) return false;
  const ts = Number(m[1]);
  if (!Number.isFinite(ts) || Math.abs(nowSec - ts) > WEBHOOK_TOLERANCE_SEC) return false;
  const expected = crypto.createHmac('sha256', secret).update(`${m[1]}.${rawBody}`).digest('hex');
  return crypto.timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(m[2].toLowerCase(), 'hex'));
}

export function applyWebhookEvent(team, eventPayload, existingUtrSet) {
  const p = team.payment;
  if (!p) return { applied: false, duplicate: false };
  const eventId = String(eventPayload.event_id || '');
  const seq = Number(eventPayload.event_sequence || 0);
  p.processedEventIds = Array.isArray(p.processedEventIds) ? p.processedEventIds : [];

  if (eventId && p.processedEventIds.includes(eventId)) return { applied: false, duplicate: true };
  if (seq > 0 && seq <= (p.lastEventSequence || 0)) {
    if (eventId) p.processedEventIds.push(eventId);
    return { applied: false, duplicate: true };
  }

  const data = eventPayload.data && typeof eventPayload.data === 'object' ? eventPayload.data : eventPayload;
  const eventName = String(eventPayload.event || '');
  if (eventName === 'order.paid' || data.status === 'paid') {
    const incomingUtr = data.utr ? normalizeUtr(data.utr) : null;
    if (incomingUtr && existingUtrSet && existingUtrSet.has(incomingUtr)) {
      return { applied: false, duplicate: false, error: 'UTR already belongs to another team.' };
    }
    p.status = 'paid';
    if (incomingUtr) p.utr = incomingUtr;
    p.verifiedBy = data.verified_by || 'gateway_webhook';
    p.paidAt = data.paid_at || new Date().toISOString();
    p.reviewNote = null;
  } else if (eventName === 'order.expired' || data.status === 'expired') {
    if (p.status !== 'paid') p.status = 'expired';
  } else if (eventName === 'order.under_review' || data.status === 'review') {
    if (p.status !== 'paid') {
      p.status = 'review';
      if (data.submitted_utr) p.submittedUtr = normalizeUtr(data.submitted_utr);
    }
  }

  if (eventId) p.processedEventIds = [...p.processedEventIds.slice(-19), eventId];
  if (seq > 0) p.lastEventSequence = seq;
  return { applied: true, duplicate: false };
}

export function publicPaymentView(team, config) {
  const p = team.payment || {};
  return {
    mode: p.mode || config.mode,
    orderId: p.orderId || null,
    amount: Number(p.amount || config.feeAmount),
    currency: p.currency || 'INR',
    status: p.status || 'pending',
    test: Boolean(p.test),
    merchantConfigured: p.mode === 'upi_gateway_saas' ? true : Boolean(p.upiId || config.merchantUpiId),
    upiId: p.upiId || null,
    payeeName: p.payeeName || config.payeeName,
    upiIntent: p.upiIntent || null,
    upiApps: buildUpiAppLinks(p.upiIntent),
    paymentUrl: p.paymentUrl || null,
    utr: p.utr || null,
    submittedUtr: p.submittedUtr || null,
    utrSubmittedAt: p.utrSubmittedAt || null,
    utrAttempts: p.utrAttempts || 0,
    utrAttemptsLeft: Math.max(0, MAX_UTR_ATTEMPTS - (p.utrAttempts || 0)),
    acceptsUtr: acceptsCustomerUtr(p),
    canRefresh: p.status === 'expired' || (p.status === 'pending' && !p.submittedUtr),
    payerUpi: p.payerUpi || null,
    hasScreenshot: Boolean(p.hasScreenshot || p.screenshotData),
    screenshotUploadedAt: p.screenshotUploadedAt || null,
    reviewNote: p.reviewNote || null,
    verifiedBy: p.verifiedBy || null,
    paidAt: p.paidAt || null,
    expiresAt: p.expiresAt || null,
  };
}
