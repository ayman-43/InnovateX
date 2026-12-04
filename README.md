# InnovateX 2026 Website & Registration Platform

24-hour hackathon at SG Balekundri Institute of Technology, Belagavi, co-partnered with AWS.

## Two Independent Frontends (Shared Backend & Supabase DB)

This repository runs as **both** a unified local server (`APP_ROLE=all`) **or two separately deployed frontends** (`APP_ROLE=teams` and `APP_ROLE=admin`) sharing the exact same backend (`server/app.mjs`) and Supabase PostgreSQL database:

- **Teams Frontend (`APP_ROLE=teams`):** Home (`/`), registration & UPI QR checkout with mandatory payment screenshot + 12-digit UTR (`/register`). All `/admin` and CSV endpoints return `404`.
- **Admin Frontend (`APP_ROLE=admin`):** Serves the Admin Portal directly at `/` (and `/admin`), letting admins view/edit all team, USN, email, and payment screenshot records, approve/reject UTRs, send Brevo confirmation emails & Dinner/Breakfast QR food coupons, and scan/redeem coupons with the camera QR scanner.

## Local Development

Requires Node.js 20+.

```bash
npm install
cp .env.example .env   # fill in DATABASE_URL, MERCHANT_UPI_ID, BREVO_API_KEY_*, ADMIN_KEY
npm start
```

- Home: http://localhost:4173/
- Registration: http://localhost:4173/register
- Admin Portal: http://localhost:4173/admin

## Deploying Two Separate Frontends on Vercel

Import this same GitHub repository into **two separate Vercel projects**:

### 1. Public Teams Project (`innovatex-teams`)
- **Framework Preset:** `Other` (uses [vercel.json](vercel.json))
- **Environment Variables:**
  - `APP_ROLE=teams`
  - `DATABASE_URL=postgresql://postgres.<ref>:[URL-ENCODED-PASSWORD]@aws-1-ap-south-1.pooler.supabase.com:6543/postgres` *(use Supabase IPv4 Transaction Pooler port `6543`)*
  - `MERCHANT_UPI_ID=...`
  - `MERCHANT_PAYEE_NAME=...`

### 2. Private Admin Project (`innovatex-admin`)
- **Framework Preset:** `Other` (uses [vercel.json](vercel.json); `build-static.mjs` builds only admin assets)
- **Environment Variables:**
  - `APP_ROLE=admin`
  - `PUBLIC_SITE_URL=https://innovatex-teams.vercel.app`
  - `ADMIN_KEY=<strong-secret-passcode>` *(required for remote access)*
  - `DATABASE_URL=postgresql://postgres.<ref>:[URL-ENCODED-PASSWORD]@aws-1-ap-south-1.pooler.supabase.com:6543/postgres`
  - `MERCHANT_UPI_ID=...`, `MERCHANT_PAYEE_NAME=...`
  - `BREVO_SENDER_NAME=InnovateX SGBIT`, `BREVO_API_KEY_1`, `BREVO_SENDER_EMAIL_1`, `BREVO_API_KEY_2`, `BREVO_SENDER_EMAIL_2`

*(If you prefer deploying both on one Vercel domain instead, leave `APP_ROLE` unset/`all` and set `ADMIN_KEY`.)*

## Deploying on Render

Use [render.yaml](render.yaml) (creates `innovatex-teams` and `innovatex-admin` Web Services) or create Web Services manually with:
- **Build Command:** `npm install` (or `yarn`)
- **Start Command:** `npm start` (or `node server.js` / `yarn start`)
- **Health Check Path:** `/api/health`
- **Database:** IPv4 Supavisor Pooler URI (`aws-1-ap-south-1.pooler.supabase.com:5432` or `:6543`); direct `db.<ref>.supabase.co` falls back automatically if IPv6 is unreachable.
