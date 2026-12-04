# InnovateX 2026 Website & Registration Platform

24-hour hackathon at SG Balekundri Institute of Technology, Belagavi, co-partnered with AWS.

## Features

- **Landing page (`/`)**: Event overview, schedule (`#timeline`), format/rules/contacts (`#rules`), and SGBIT campus map.
- **Team registration & UPI checkout (`/register`)**: 4-member registration, dynamic UPI QR code (`js/qr.js`), 12-digit UTR + mandatory payment screenshot upload, and duplicate prevention.
- **Admin portal (`/admin`)**: View/search/filter all teams, USNs, emails, UTRs, and payment screenshots; edit any team/member/payment record; approve/reject UTRs; send registration confirmation emails & personalized QR Dinner/Breakfast food coupons via dual-key Brevo failover; live camera + image QR coupon scanner.
- **Database**: Supabase PostgreSQL (`teams`, `team_members`, `payment_orders` with Row Level Security enabled).

## Local Development

Requires Node.js 20+.

```bash
npm install
cp .env.example .env   # fill in DATABASE_URL, MERCHANT_UPI_ID, BREVO_API_KEY_*, ADMIN_KEY
npm start
```

Open:
- Home: http://localhost:4173/
- Registration: http://localhost:4173/register
- Admin Portal: http://localhost:4173/admin

## Deployment

### Render (Node Web Service)
1. Push repository and create a Web Service from [render.yaml](render.yaml).
2. Set environment variables (`DATABASE_URL` using the Supabase Session/Transaction Pooler IPv4 URI, `MERCHANT_UPI_ID`, `MERCHANT_PAYEE_NAME`, `ADMIN_KEY`, `BREVO_API_KEY_1`, `BREVO_SENDER_EMAIL_1`, `BREVO_API_KEY_2`, `BREVO_SENDER_EMAIL_2`).
3. Health check runs on `/api/health`.

### Vercel (Serverless + Edge CDN)
1. Import repository in Vercel ([vercel.json](vercel.json) runs `node scripts/build-static.mjs` into `dist-public/` and routes pages & `/api/*` to [api/index.mjs](api/index.mjs)).
2. Add the same environment variables in Vercel Project Settings (**use Supabase IPv4 Transaction Pooler port `6543` for `DATABASE_URL`**).
3. Always set a strong `ADMIN_KEY` in production so `/admin` and `/api/registrations.csv` require authentication.

## Folders

| Folder | Contents |
|---|---|
| `pages/` | `index.html`, `register.html`, `admin.html` |
| `css/` | `pacific.css`, `timeline.css`, `details.css`, `register.css`, `admin.css` |
| `js/` | `event.js`, `pacific.js`, `timeline.js`, `details.js`, `sgbit-campus.js`, `register.js`, `qr.js`, `admin.js`, `jsQR.js` |
| `server/` | `app.mjs` (shared HTTP router/APIs), `serve.mjs` (Node/Render server), `db.mjs` (Supabase PostgreSQL), `gateway.mjs`, `email.mjs` |
| `api/` | `index.mjs` (Vercel Serverless entrypoint) |
| `scripts/` | `build-static.mjs` (Vercel static asset builder) |
| `images/` & `framework/_next/` | Artwork, UPI badges, pre-built Next.js frontend bundles & fonts |
| `public/` | Favicon, icons, `robots.txt` |
