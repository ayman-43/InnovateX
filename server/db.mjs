// Storage abstraction: uses Supabase PostgreSQL when DATABASE_URL is configured,
// with optional local JSON fallback when INNOVATEX_USE_FILE_STORE=1 (for isolated tests).
import crypto from 'crypto';
import dns from 'dns';
import fs from 'fs';
import path from 'path';
import pg from 'pg';

const { Pool } = pg;

function makeCouponCode(teamId, memberIdx, kind) {
  const cleanTeam = String(teamId).replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  const rnd = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `${cleanTeam}-M${memberIdx + 1}-${kind}-${rnd}`;
}

function attachMissingCoupons(team) {
  let changed = false;
  (team.members || []).forEach((m, idx) => {
    if (!m.dinnerCode) { m.dinnerCode = makeCouponCode(team.id, idx, 'DIN'); changed = true; }
    if (!m.breakfastCode) { m.breakfastCode = makeCouponCode(team.id, idx, 'BRK'); changed = true; }
    if (m.dinnerRedeemed === undefined) m.dinnerRedeemed = false;
    if (m.breakfastRedeemed === undefined) m.breakfastRedeemed = false;
  });
  return changed;
}

export function createStore({ rootDir, dataDir, idPrefix = 'INN', defaultFee = 12500 }) {
  const useFile = process.env.INNOVATEX_USE_FILE_STORE === '1' || !process.env.DATABASE_URL;
  const regFile = path.join(dataDir, 'registrations.json');

  if (useFile) {
    let lock = Promise.resolve();
    const withLock = (fn) => {
      const run = lock.then(() => fn());
      lock = run.catch(() => {});
      return run;
    };
    const readAll = () => { try { return JSON.parse(fs.readFileSync(regFile, 'utf8')); } catch { return []; } };
    const writeAll = (list) => {
      fs.mkdirSync(dataDir, { recursive: true });
      const tmp = regFile + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(list, null, 2));
      fs.renameSync(tmp, regFile);
    };
    const usedUtrs = (list, excludeId) => {
      const set = new Set();
      for (const r of list) {
        if (excludeId && r.id === excludeId) continue;
        if (r.payment?.utr) set.add(String(r.payment.utr).trim());
        if (r.payment?.submittedUtr && r.payment.status === 'review') set.add(String(r.payment.submittedUtr).trim());
      }
      return set;
    };

    return {
      backend: 'json',
      async init() {},
      async close() {},
      async listTeams() {
        return withLock(() => readAll());
      },
      async getTeam(teamId) {
        return withLock(() => readAll().find((r) => r.id === teamId) || null);
      },
      async getScreenshot(teamId) {
        return withLock(() => {
          const t = readAll().find((r) => r.id === teamId);
          return t?.payment?.screenshotData || null;
        });
      },
      async findByOrder(orderId, clientOrderId) {
        return withLock(() => readAll().find((r) =>
          (orderId && r.payment?.orderId === orderId) ||
          (clientOrderId && (r.payment?.clientOrderId === clientOrderId || r.id === clientOrderId))
        ) || null);
      },
      async createTeam({ teamInput, feeAmount, buildOrder }) {
        return withLock(async () => {
          const list = readAll();
          const clash = checkTeamCollisions(list, teamInput, null);
          if (clash.length) return { errorStatus: 409, errors: clash };

          let max = 0;
          const re = new RegExp(`^${idPrefix}-(\\d+)$`);
          for (const r of list) { const m = String(r.id || '').match(re); if (m) max = Math.max(max, Number(m[1])); }
          const id = `${idPrefix}-${String(Math.max(max, list.length) + 1).padStart(3, '0')}`;
          const team = {
            id,
            ...teamInput,
            feeAmount: feeAmount || defaultFee,
            registeredAt: new Date().toISOString(),
            confirmationSentAt: null,
            confirmationSentCount: 0,
            couponsSentAt: null,
            couponsSentCount: 0,
          };
          attachMissingCoupons(team);
          team.payment = await buildOrder(team);
          list.push(team);
          writeAll(list);
          return { team };
        });
      },
      async mutatePayment(teamId, fn) {
        return withLock(async () => {
          const list = readAll();
          const team = list.find((r) => r.id === teamId);
          if (!team) return { errorStatus: 404, errors: ['Order not found.'] };
          const res = await fn(team, usedUtrs(list, team.id));
          if (res?.errorStatus) return res;
          if (res?.changed !== false) writeAll(list);
          return { team, result: res };
        });
      },
      async adminUpdateTeam(teamId, patch, validatePatch) {
        return withLock(async () => {
          const list = readAll();
          const idx = list.findIndex((r) => r.id === teamId);
          if (idx === -1) return { errorStatus: 404, errors: ['Team not found.'] };
          const current = structuredClone(list[idx]);
          const err = validatePatch(current, patch, list, usedUtrs(list, teamId));
          if (err) return err;
          attachMissingCoupons(current);
          list[idx] = current;
          writeAll(list);
          return { team: current };
        });
      },
      async prepareCoupons(teamId) {
        return withLock(() => {
          const list = readAll();
          const team = list.find((r) => r.id === teamId);
          if (!team) return null;
          if (attachMissingCoupons(team)) writeAll(list);
          return team;
        });
      },
      async recordEmailSent(teamId, kind) {
        return withLock(() => {
          const list = readAll();
          const team = list.find((r) => r.id === teamId);
          if (!team) return null;
          const now = new Date().toISOString();
          if (kind === 'confirmation') {
            team.confirmationSentAt = now;
            team.confirmationSentCount = (team.confirmationSentCount || 0) + 1;
          } else if (kind === 'coupons') {
            team.couponsSentAt = now;
            team.couponsSentCount = (team.couponsSentCount || 0) + 1;
          }
          writeAll(list);
          return team;
        });
      },
      async redeemCoupon(code) {
        return withLock(() => {
          let norm = String(code || '').trim().toUpperCase();
          if (norm.startsWith('INNOVATEX|')) norm = norm.split('|')[2] || '';
          const list = readAll();
          for (const team of list) {
            for (let i = 0; i < (team.members || []).length; i++) {
              const m = team.members[i];
              if (m.dinnerCode === norm || m.breakfastCode === norm) {
                const meal = m.dinnerCode === norm ? 'dinner' : 'breakfast';
                const already = meal === 'dinner' ? Boolean(m.dinnerRedeemed) : Boolean(m.breakfastRedeemed);
                if (!already) {
                  if (meal === 'dinner') m.dinnerRedeemed = true;
                  else m.breakfastRedeemed = true;
                  writeAll(list);
                }
                return { ok: true, alreadyRedeemed: already, meal, code: norm, teamId: team.id, teamName: team.teamName, memberName: m.name, collegeId: m.collegeId };
              }
            }
          }
          return { errorStatus: 404, errors: ['Coupon code not found.'] };
        });
      },
      async deleteTeam(teamId, force) {
        return withLock(() => {
          const list = readAll();
          const idx = list.findIndex((r) => r.id === teamId);
          if (idx === -1) return { errorStatus: 404, errors: ['Team not found.'] };
          if (list[idx].payment?.status === 'paid' && !force) {
            return { errorStatus: 409, errors: ['Paid registrations require force confirmation to remove.'] };
          }
          list.splice(idx, 1);
          writeAll(list);
          return { ok: true };
        });
      },
    };
  }

  // Supabase PostgreSQL Pool (with automatic IPv4 Supavisor pooler fallback for Render / Vercel)
  const connStr = process.env.DATABASE_URL;
  const isLocalPg = /localhost|127\.0\.0\.1/.test(connStr);
  function createPoolFromUrl(urlStr) {
    return new Pool({
      connectionString: urlStr,
      ssl: isLocalPg ? false : { rejectUnauthorized: false },
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 12_000,
    });
  }
  let pool = createPoolFromUrl(connStr);

  async function ensureReachablePool() {
    try {
      await pool.query('SELECT 1');
      return;
    } catch (err) {
      const codes = [err?.code, ...(Array.isArray(err?.errors) ? err.errors.map((e) => e?.code) : [])].filter(Boolean);
      const isNetUnreachable = codes.some((c) => ['ENETUNREACH', 'EHOSTUNREACH', 'ETIMEDOUT', 'EAI_AGAIN'].includes(c))
        || /ENETUNREACH|EHOSTUNREACH|ETIMEDOUT/i.test(String(err?.message || ''));
      if (!isNetUnreachable) throw err;

      let parsed;
      try { parsed = new URL(connStr); } catch { throw err; }
      const hostMatch = parsed.hostname.match(/^db\.([a-z0-9]+)\.supabase\.co$/i);
      if (!hostMatch) throw err;

      dns.setDefaultResultOrder('ipv4first');
      const ref = hostMatch[1];
      const baseUser = decodeURIComponent(parsed.username || 'postgres');
      const poolUser = baseUser.includes('.') ? baseUser : `${baseUser}.${ref}`;
      const password = decodeURIComponent(parsed.password || '');
      const database = (parsed.pathname || '/postgres').replace(/^\//, '') || 'postgres';

      const hosts = [
        process.env.SUPABASE_POOLER_HOST,
        'aws-1-ap-south-1.pooler.supabase.com',
        'aws-0-ap-south-1.pooler.supabase.com',
        'aws-1-ap-southeast-1.pooler.supabase.com',
        'aws-0-ap-southeast-1.pooler.supabase.com',
        'aws-1-us-east-1.pooler.supabase.com',
        'aws-0-us-east-1.pooler.supabase.com',
        'aws-1-eu-central-1.pooler.supabase.com',
        'aws-0-eu-central-1.pooler.supabase.com',
      ].filter(Boolean);

      for (const h of hosts) {
        const cand = new Pool({
          host: h,
          port: 5432,
          user: poolUser,
          password,
          database,
          ssl: { rejectUnauthorized: false },
          max: 10,
          idleTimeoutMillis: 30_000,
          connectionTimeoutMillis: 6_000,
        });
        try {
          await cand.query('SELECT 1');
          console.log(`Supabase IPv6 direct host unreachable (${codes.join(',') || 'net'}); connected via IPv4 pooler ${h}:5432`);
          await pool.end().catch(() => {});
          pool = cand;
          return;
        } catch {
          await cand.end().catch(() => {});
        }
      }
      throw err;
    }
  }

  async function init() {
    await ensureReachablePool();
    await pool.query(`
      CREATE SEQUENCE IF NOT EXISTS innovatex_team_seq START 1;

      CREATE TABLE IF NOT EXISTS teams (
        id TEXT PRIMARY KEY,
        team_name TEXT NOT NULL,
        institution TEXT NOT NULL,
        city TEXT NOT NULL,
        source TEXT NOT NULL DEFAULT '',
        fee_amount INTEGER NOT NULL DEFAULT 12500,
        registered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      ALTER TABLE teams ADD COLUMN IF NOT EXISTS confirmation_sent_at TIMESTAMPTZ;
      ALTER TABLE teams ADD COLUMN IF NOT EXISTS confirmation_sent_count INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE teams ADD COLUMN IF NOT EXISTS coupons_sent_at TIMESTAMPTZ;
      ALTER TABLE teams ADD COLUMN IF NOT EXISTS coupons_sent_count INTEGER NOT NULL DEFAULT 0;
      CREATE UNIQUE INDEX IF NOT EXISTS teams_name_lower_uidx ON teams (LOWER(team_name));

      CREATE TABLE IF NOT EXISTS team_members (
        id BIGSERIAL PRIMARY KEY,
        team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
        member_index INTEGER NOT NULL,
        is_leader BOOLEAN NOT NULL DEFAULT FALSE,
        name TEXT NOT NULL,
        email TEXT NOT NULL,
        phone TEXT NOT NULL,
        college_id TEXT NOT NULL,
        year TEXT NOT NULL,
        branch TEXT NOT NULL,
        github TEXT NOT NULL DEFAULT '',
        UNIQUE (team_id, member_index)
      );
      ALTER TABLE team_members ADD COLUMN IF NOT EXISTS dinner_code TEXT;
      ALTER TABLE team_members ADD COLUMN IF NOT EXISTS breakfast_code TEXT;
      ALTER TABLE team_members ADD COLUMN IF NOT EXISTS dinner_redeemed BOOLEAN NOT NULL DEFAULT FALSE;
      ALTER TABLE team_members ADD COLUMN IF NOT EXISTS breakfast_redeemed BOOLEAN NOT NULL DEFAULT FALSE;
      CREATE UNIQUE INDEX IF NOT EXISTS team_members_email_lower_uidx ON team_members (LOWER(email));
      CREATE UNIQUE INDEX IF NOT EXISTS team_members_phone_uidx ON team_members (phone);
      CREATE UNIQUE INDEX IF NOT EXISTS team_members_dinner_code_uidx ON team_members (dinner_code) WHERE dinner_code IS NOT NULL;
      CREATE UNIQUE INDEX IF NOT EXISTS team_members_breakfast_code_uidx ON team_members (breakfast_code) WHERE breakfast_code IS NOT NULL;

      CREATE TABLE IF NOT EXISTS payment_orders (
        team_id TEXT PRIMARY KEY REFERENCES teams(id) ON DELETE CASCADE,
        mode TEXT NOT NULL,
        order_id TEXT NOT NULL UNIQUE,
        client_order_id TEXT NOT NULL,
        order_token TEXT NOT NULL,
        amount NUMERIC(10, 2) NOT NULL,
        currency TEXT NOT NULL DEFAULT 'INR',
        status TEXT NOT NULL DEFAULT 'pending',
        environment TEXT NOT NULL DEFAULT 'live',
        is_test BOOLEAN NOT NULL DEFAULT FALSE,
        upi_id TEXT,
        payee_name TEXT,
        upi_intent TEXT,
        payment_url TEXT,
        force_manual_utr BOOLEAN NOT NULL DEFAULT FALSE,
        utr TEXT UNIQUE,
        submitted_utr TEXT,
        utr_submitted_at TIMESTAMPTZ,
        utr_attempts INTEGER NOT NULL DEFAULT 0,
        refresh_count INTEGER NOT NULL DEFAULT 0,
        payer_upi TEXT,
        review_note TEXT,
        verified_by TEXT,
        paid_at TIMESTAMPTZ,
        expires_at TIMESTAMPTZ,
        processed_event_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
        last_event_sequence INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      ALTER TABLE payment_orders ADD COLUMN IF NOT EXISTS screenshot_data TEXT;
      ALTER TABLE payment_orders ADD COLUMN IF NOT EXISTS screenshot_uploaded_at TIMESTAMPTZ;

      -- Lock public PostgREST access (server accesses Postgres directly).
      ALTER TABLE teams ENABLE ROW LEVEL SECURITY;
      ALTER TABLE team_members ENABLE ROW LEVEL SECURITY;
      ALTER TABLE payment_orders ENABLE ROW LEVEL SECURITY;
    `);
  }

  function hydrateTeams(teamRows, memberRows, orderRows) {
    const membersByTeam = new Map();
    for (const m of memberRows) {
      if (!membersByTeam.has(m.team_id)) membersByTeam.set(m.team_id, []);
      membersByTeam.get(m.team_id).push({
        name: m.name,
        email: m.email,
        phone: m.phone,
        collegeId: m.college_id,
        year: m.year,
        branch: m.branch,
        github: m.github || '',
        dinnerCode: m.dinner_code || null,
        breakfastCode: m.breakfast_code || null,
        dinnerRedeemed: Boolean(m.dinner_redeemed),
        breakfastRedeemed: Boolean(m.breakfast_redeemed),
      });
    }
    const orderByTeam = new Map();
    for (const o of orderRows) {
      orderByTeam.set(o.team_id, {
        mode: o.mode,
        orderId: o.order_id,
        clientOrderId: o.client_order_id,
        orderToken: o.order_token,
        amount: Number(o.amount),
        currency: o.currency,
        status: o.status,
        environment: o.environment,
        test: Boolean(o.is_test),
        upiId: o.upi_id,
        payeeName: o.payee_name,
        upiIntent: o.upi_intent,
        paymentUrl: o.payment_url,
        forceManualUtr: Boolean(o.force_manual_utr),
        utr: o.utr,
        submittedUtr: o.submitted_utr,
        utrSubmittedAt: o.utr_submitted_at ? new Date(o.utr_submitted_at).toISOString() : null,
        utrAttempts: o.utr_attempts || 0,
        refreshCount: o.refresh_count || 0,
        payerUpi: o.payer_upi,
        hasScreenshot: Boolean(o.has_screenshot),
        screenshotUploadedAt: o.screenshot_uploaded_at ? new Date(o.screenshot_uploaded_at).toISOString() : null,
        reviewNote: o.review_note,
        verifiedBy: o.verified_by,
        paidAt: o.paid_at ? new Date(o.paid_at).toISOString() : null,
        expiresAt: o.expires_at ? new Date(o.expires_at).toISOString() : null,
        createdAt: o.created_at ? new Date(o.created_at).toISOString() : null,
        processedEventIds: Array.isArray(o.processed_event_ids) ? o.processed_event_ids : [],
        lastEventSequence: o.last_event_sequence || 0,
      });
    }
    return teamRows.map((t) => ({
      id: t.id,
      teamName: t.team_name,
      institution: t.institution,
      city: t.city,
      source: t.source || '',
      feeAmount: Number(t.fee_amount || defaultFee),
      registeredAt: t.registered_at ? new Date(t.registered_at).toISOString() : null,
      updatedAt: t.updated_at ? new Date(t.updated_at).toISOString() : null,
      confirmationSentAt: t.confirmation_sent_at ? new Date(t.confirmation_sent_at).toISOString() : null,
      confirmationSentCount: t.confirmation_sent_count || 0,
      couponsSentAt: t.coupons_sent_at ? new Date(t.coupons_sent_at).toISOString() : null,
      couponsSentCount: t.coupons_sent_count || 0,
      members: membersByTeam.get(t.id) || [],
      payment: orderByTeam.get(t.id) || null,
    }));
  }

  async function queryTeams(client, whereClause = '', params = []) {
    const tRes = await client.query(`SELECT * FROM teams ${whereClause} ORDER BY registered_at ASC, id ASC`, params);
    if (!tRes.rows.length) return [];
    const ids = tRes.rows.map((r) => r.id);
    const mRes = await client.query(`SELECT * FROM team_members WHERE team_id = ANY($1::text[]) ORDER BY member_index ASC`, [ids]);
    const oRes = await client.query(
      `SELECT team_id, mode, order_id, client_order_id, order_token, amount, currency, status, environment, is_test,
              upi_id, payee_name, upi_intent, payment_url, force_manual_utr, utr, submitted_utr, utr_submitted_at,
              utr_attempts, refresh_count, payer_upi, (screenshot_data IS NOT NULL) AS has_screenshot, screenshot_uploaded_at,
              review_note, verified_by, paid_at, expires_at, processed_event_ids, last_event_sequence, created_at, updated_at
       FROM payment_orders WHERE team_id = ANY($1::text[])`,
      [ids]
    );
    return hydrateTeams(tRes.rows, mRes.rows, oRes.rows);
  }

  async function fetchUsedUtrs(client, excludeTeamId = null) {
    const res = await client.query(
      `SELECT utr, submitted_utr, status FROM payment_orders WHERE ($1::text IS NULL OR team_id <> $1)`,
      [excludeTeamId]
    );
    const set = new Set();
    for (const r of res.rows) {
      if (r.utr) set.add(String(r.utr).trim());
      if (r.submitted_utr && r.status === 'review') set.add(String(r.submitted_utr).trim());
    }
    return set;
  }

  async function upsertPaymentOrder(client, teamId, p) {
    const hasIncomingShot = p.screenshotData !== undefined;
    await client.query(
      `INSERT INTO payment_orders (
        team_id, mode, order_id, client_order_id, order_token, amount, currency, status, environment, is_test,
        upi_id, payee_name, upi_intent, payment_url, force_manual_utr, utr, submitted_utr, utr_submitted_at,
        utr_attempts, refresh_count, payer_upi, screenshot_data, screenshot_uploaded_at,
        review_note, verified_by, paid_at, expires_at,
        processed_event_ids, last_event_sequence, created_at, updated_at
      ) VALUES (
        $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,
        $11,$12,$13,$14,$15,$16,$17,$18,
        $19,$20,$21,$22,$23,
        $24,$25,$26,$27,
        $28::jsonb,$29,$30,NOW()
      )
      ON CONFLICT (team_id) DO UPDATE SET
        mode=EXCLUDED.mode, order_id=EXCLUDED.order_id, client_order_id=EXCLUDED.client_order_id,
        order_token=EXCLUDED.order_token, amount=EXCLUDED.amount, currency=EXCLUDED.currency,
        status=EXCLUDED.status, environment=EXCLUDED.environment, is_test=EXCLUDED.is_test,
        upi_id=EXCLUDED.upi_id, payee_name=EXCLUDED.payee_name, upi_intent=EXCLUDED.upi_intent,
        payment_url=EXCLUDED.payment_url, force_manual_utr=EXCLUDED.force_manual_utr, utr=EXCLUDED.utr,
        submitted_utr=EXCLUDED.submitted_utr, utr_submitted_at=EXCLUDED.utr_submitted_at,
        utr_attempts=EXCLUDED.utr_attempts, refresh_count=EXCLUDED.refresh_count, payer_upi=EXCLUDED.payer_upi,
        screenshot_data=CASE WHEN $31 THEN EXCLUDED.screenshot_data ELSE payment_orders.screenshot_data END,
        screenshot_uploaded_at=CASE WHEN $31 THEN EXCLUDED.screenshot_uploaded_at ELSE payment_orders.screenshot_uploaded_at END,
        review_note=EXCLUDED.review_note, verified_by=EXCLUDED.verified_by, paid_at=EXCLUDED.paid_at,
        expires_at=EXCLUDED.expires_at, processed_event_ids=EXCLUDED.processed_event_ids,
        last_event_sequence=EXCLUDED.last_event_sequence, updated_at=NOW()`,
      [
        teamId, p.mode, p.orderId, p.clientOrderId || teamId, p.orderToken, Number(p.amount), p.currency || 'INR',
        p.status, p.environment || 'live', Boolean(p.test),
        p.upiId || null, p.payeeName || null, p.upiIntent || null, p.paymentUrl || null, Boolean(p.forceManualUtr),
        p.utr || null, p.submittedUtr || null, p.utrSubmittedAt || null,
        p.utrAttempts || 0, p.refreshCount || 0, p.payerUpi || null,
        hasIncomingShot ? p.screenshotData : null,
        hasIncomingShot ? (p.screenshotUploadedAt || new Date().toISOString()) : null,
        p.reviewNote || null, p.verifiedBy || null,
        p.paidAt || null, p.expiresAt || null,
        JSON.stringify(Array.isArray(p.processedEventIds) ? p.processedEventIds : []),
        p.lastEventSequence || 0,
        p.createdAt || new Date().toISOString(),
        hasIncomingShot,
      ]
    );
  }

  return {
    backend: 'supabase_postgres',
    init,
    async close() { await pool.end(); },
    async listTeams() {
      return queryTeams(pool);
    },
    async getTeam(teamId) {
      const rows = await queryTeams(pool, 'WHERE id = $1', [teamId]);
      return rows[0] || null;
    },
    async getScreenshot(teamId) {
      const res = await pool.query(`SELECT screenshot_data FROM payment_orders WHERE team_id = $1`, [teamId]);
      return res.rows[0]?.screenshot_data || null;
    },
    async findByOrder(orderId, clientOrderId) {
      const res = await pool.query(
        `SELECT team_id FROM payment_orders WHERE ($1 <> '' AND order_id = $1) OR ($2 <> '' AND (client_order_id = $2 OR team_id = $2)) LIMIT 1`,
        [orderId || '', clientOrderId || '']
      );
      if (!res.rows.length) return null;
      const rows = await queryTeams(pool, 'WHERE id = $1', [res.rows[0].team_id]);
      return rows[0] || null;
    },
    async createTeam({ teamInput, feeAmount, buildOrder }) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const all = await queryTeams(client);
        const clash = checkTeamCollisions(all, teamInput, null);
        if (clash.length) {
          await client.query('ROLLBACK');
          return { errorStatus: 409, errors: clash };
        }

        const seqRes = await client.query(`SELECT nextval('innovatex_team_seq') AS n`);
        let seqNum = Number(seqRes.rows[0].n);
        const existingSet = new Set(all.map((r) => r.id));
        let id = `${idPrefix}-${String(seqNum).padStart(3, '0')}`;
        while (existingSet.has(id)) {
          const nxt = await client.query(`SELECT nextval('innovatex_team_seq') AS n`);
          seqNum = Number(nxt.rows[0].n);
          id = `${idPrefix}-${String(seqNum).padStart(3, '0')}`;
        }

        const team = {
          id,
          ...teamInput,
          feeAmount: feeAmount || defaultFee,
          registeredAt: new Date().toISOString(),
        };
        attachMissingCoupons(team);
        team.payment = await buildOrder(team);

        await client.query(
          `INSERT INTO teams (id, team_name, institution, city, source, fee_amount, registered_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())`,
          [team.id, team.teamName, team.institution, team.city, team.source || '', team.feeAmount, team.registeredAt]
        );
        for (let i = 0; i < team.members.length; i++) {
          const m = team.members[i];
          await client.query(
            `INSERT INTO team_members (team_id, member_index, is_leader, name, email, phone, college_id, year, branch, github, dinner_code, breakfast_code)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
            [team.id, i, i === 0, m.name, m.email, m.phone, m.collegeId, m.year, m.branch, m.github || '', m.dinnerCode, m.breakfastCode]
          );
        }
        await upsertPaymentOrder(client, team.id, team.payment);
        await client.query('COMMIT');
        return { team };
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        if (err?.code === '23505') {
          return { errorStatus: 409, errors: ['A team name, email, or phone number is already registered.'] };
        }
        throw err;
      } finally {
        client.release();
      }
    },
    async mutatePayment(teamId, fn) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query(`SELECT team_id FROM payment_orders WHERE team_id = $1 FOR UPDATE`, [teamId]);
        const rows = await queryTeams(client, 'WHERE id = $1', [teamId]);
        const team = rows[0];
        if (!team || !team.payment) {
          await client.query('ROLLBACK');
          return { errorStatus: 404, errors: ['Order not found.'] };
        }
        const used = await fetchUsedUtrs(client, team.id);
        const res = await fn(team, used);
        if (res?.errorStatus) {
          await client.query('ROLLBACK');
          return res;
        }
        if (res?.changed !== false) {
          await upsertPaymentOrder(client, team.id, team.payment);
        }
        await client.query('COMMIT');
        return { team, result: res };
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        if (err?.code === '23505') {
          return { errorStatus: 409, errors: ['This UTR is already linked to another registration.'] };
        }
        throw err;
      } finally {
        client.release();
      }
    },
    async adminUpdateTeam(teamId, patch, validatePatch) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const lockRes = await client.query(`SELECT id FROM teams WHERE id = $1 FOR UPDATE`, [teamId]);
        if (!lockRes.rows.length) {
          await client.query('ROLLBACK');
          return { errorStatus: 404, errors: ['Team not found.'] };
        }
        const all = await queryTeams(client);
        const target = all.find((r) => r.id === teamId);
        const current = structuredClone(target);
        const used = await fetchUsedUtrs(client, teamId);
        const err = validatePatch(current, patch, all, used);
        if (err) {
          await client.query('ROLLBACK');
          return err;
        }
        // Preserve existing member coupon codes & redemption status when updating member details
        current.members.forEach((m, i) => {
          const prev = target.members[i];
          if (prev) {
            m.dinnerCode = m.dinnerCode || prev.dinnerCode;
            m.breakfastCode = m.breakfastCode || prev.breakfastCode;
            m.dinnerRedeemed = prev.dinnerRedeemed || false;
            m.breakfastRedeemed = prev.breakfastRedeemed || false;
          }
        });
        attachMissingCoupons(current);

        await client.query(
          `UPDATE teams SET team_name = $2, institution = $3, city = $4, source = $5, fee_amount = $6, updated_at = NOW() WHERE id = $1`,
          [teamId, current.teamName, current.institution, current.city, current.source || '', Number(current.feeAmount || defaultFee)]
        );
        await client.query(`DELETE FROM team_members WHERE team_id = $1`, [teamId]);
        for (let i = 0; i < current.members.length; i++) {
          const m = current.members[i];
          await client.query(
            `INSERT INTO team_members (team_id, member_index, is_leader, name, email, phone, college_id, year, branch, github, dinner_code, breakfast_code, dinner_redeemed, breakfast_redeemed)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
            [teamId, i, i === 0, m.name, m.email, m.phone, m.collegeId, m.year, m.branch, m.github || '', m.dinnerCode, m.breakfastCode, Boolean(m.dinnerRedeemed), Boolean(m.breakfastRedeemed)]
          );
        }
        if (current.payment) {
          await upsertPaymentOrder(client, teamId, current.payment);
        }
        await client.query('COMMIT');
        return { team: current };
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        if (err?.code === '23505') {
          return { errorStatus: 409, errors: ['Duplicate team name, email, phone, or UTR conflicts with another team.'] };
        }
        throw err;
      } finally {
        client.release();
      }
    },
    async prepareCoupons(teamId) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const rows = await queryTeams(client, 'WHERE id = $1', [teamId]);
        const team = rows[0];
        if (!team) { await client.query('ROLLBACK'); return null; }
        if (attachMissingCoupons(team)) {
          for (let i = 0; i < team.members.length; i++) {
            const m = team.members[i];
            await client.query(
              `UPDATE team_members SET dinner_code = $3, breakfast_code = $4 WHERE team_id = $1 AND member_index = $2`,
              [teamId, i, m.dinnerCode, m.breakfastCode]
            );
          }
        }
        await client.query('COMMIT');
        return team;
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
      } finally {
        client.release();
      }
    },
    async recordEmailSent(teamId, kind) {
      const colAt = kind === 'confirmation' ? 'confirmation_sent_at' : 'coupons_sent_at';
      const colCnt = kind === 'confirmation' ? 'confirmation_sent_count' : 'coupons_sent_count';
      await pool.query(
        `UPDATE teams SET ${colAt} = NOW(), ${colCnt} = ${colCnt} + 1, updated_at = NOW() WHERE id = $1`,
        [teamId]
      );
      return this.getTeam(teamId);
    },
    async redeemCoupon(code) {
      let norm = String(code || '').trim().toUpperCase();
      if (norm.startsWith('INNOVATEX|')) norm = norm.split('|')[2] || '';
      if (!norm) return { errorStatus: 422, errors: ['Enter or scan a valid coupon code.'] };
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const res = await client.query(
          `SELECT m.*, t.team_name FROM team_members m JOIN teams t ON t.id = m.team_id
           WHERE m.dinner_code = $1 OR m.breakfast_code = $1 FOR UPDATE`,
          [norm]
        );
        if (!res.rows.length) {
          await client.query('ROLLBACK');
          return { errorStatus: 404, errors: ['Coupon code not found.'] };
        }
        const row = res.rows[0];
        const meal = row.dinner_code === norm ? 'dinner' : 'breakfast';
        const already = meal === 'dinner' ? Boolean(row.dinner_redeemed) : Boolean(row.breakfast_redeemed);
        if (!already) {
          const col = meal === 'dinner' ? 'dinner_redeemed' : 'breakfast_redeemed';
          await client.query(`UPDATE team_members SET ${col} = TRUE WHERE id = $1`, [row.id]);
        }
        await client.query('COMMIT');
        return {
          ok: true,
          alreadyRedeemed: already,
          meal,
          code: norm,
          teamId: row.team_id,
          teamName: row.team_name,
          memberName: row.name,
          collegeId: row.college_id,
        };
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
      } finally {
        client.release();
      }
    },
    async deleteTeam(teamId, force) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const rows = await queryTeams(client, 'WHERE id = $1', [teamId]);
        const team = rows[0];
        if (!team) {
          await client.query('ROLLBACK');
          return { errorStatus: 404, errors: ['Team not found.'] };
        }
        if (team.payment?.status === 'paid' && !force) {
          await client.query('ROLLBACK');
          return { errorStatus: 409, errors: ['Paid registrations require force confirmation to remove.'] };
        }
        await client.query(`DELETE FROM teams WHERE id = $1`, [teamId]);
        await client.query('COMMIT');
        return { ok: true };
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
      } finally {
        client.release();
      }
    },
  };
}

export function checkTeamCollisions(allTeams, candidate, excludeTeamId) {
  const clash = [];
  const others = excludeTeamId ? allTeams.filter((r) => r.id !== excludeTeamId) : allTeams;
  if (others.some((r) => r.teamName.toLowerCase() === candidate.teamName.toLowerCase())) {
    clash.push(`The team name "${candidate.teamName}" is already taken.`);
  }
  const taken = new Map();
  others.forEach((r) => r.members.forEach((m) => {
    taken.set('e' + m.email.toLowerCase(), r.teamName);
    taken.set('p' + m.phone, r.teamName);
    taken.set('c' + m.collegeId.toUpperCase() + '|' + r.institution.toLowerCase(), r.teamName);
  }));
  candidate.members.forEach((m, i) => {
    if (taken.has('e' + m.email.toLowerCase())) clash.push(`Member ${i + 1}: ${m.email} is already registered with another team.`);
    else if (taken.has('p' + m.phone)) clash.push(`Member ${i + 1}: this phone number is already registered with another team.`);
    else if (taken.has('c' + m.collegeId.toUpperCase() + '|' + candidate.institution.toLowerCase())) {
      clash.push(`Member ${i + 1}: this college ID / USN is already registered with another team.`);
    }
  });
  return clash;
}
