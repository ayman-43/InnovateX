# yugaantar.org — local clone (homepage)

Source: https://yugaantar.org/ (Next.js App Router), captured 2026-12-03.
Method: direct reuse. The original server HTML, every `/_next/static` chunk (JS/CSS/fonts) and all `/art/*` images are mirrored at their original paths, so the site's own React code hydrates and runs its canvas animations locally.

## Run
    node serve.mjs . 4173
    # open http://localhost:4173/

Use the bundled server, not `file://` and not a generic static server: it stubs PostHog (`/yg/*`) and Next RSC prefetches (`?_rsc=`).

## Verified (Playwright, 1440px + 390px)
- 0 console errors, 0 failed local requests, 0 external requests
- 7 canvases rendering, 5 fonts loaded, page height identical to source (8673px desktop)
- Nav "More" dropdown, events carousel, FAQ accordion work (client JS hydrated)

## Not cloned (server-bound)
- Other routes (/events, /schedule, /pass, /merch, /auth, /map, ...) — links lead to 404 locally
- Convex backend (auth, dashboard, XP/leaderboard data), Razorpay checkout, PostHog analytics

This mirror contains the site owner's branding and artwork; keep it for local study only and don't host it publicly without permission.

## Hackathon registration (added)
- Every "Register" button (and the old /auth and /pass links) opens `/register`: a team-of-four form, validated in the browser and again on the server.
- `serve.mjs` saves each team to `data/registrations.json` with an ID like `INN-001`, and rejects a reused team name, email, phone or college ID.
- Export for organisers: open http://localhost:4173/api/registrations.csv on the same machine (localhost only). `data/` is never served.
- Event name, dates, prize pool and team size live in `hackathon/event.js`. Restart `serve.mjs` after changing the name, since team IDs use its first three letters.
