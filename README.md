# InnovateX 2026 website

24-hour hackathon at SG Balekundri Institute of Technology, Belagavi, co-partnered with AWS.

## Run it

You need Node.js (version 20 or newer). From this folder:

    node server/serve.mjs

Then open http://localhost:4173/. For another port: `node server/serve.mjs "" 8080`.

Don't open the HTML files straight from the folder; they need the server.

## Folders

| Folder | What's in it | Edit it? |
|---|---|---|
| `pages/` | `index.html` (home page) and `register.html` (team registration) | Rarely |
| `css/` | InnovateX styles: `pacific.css` (rebrand, header, footer), `timeline.css` (schedule), `details.css` (details and contacts), `register.css` (registration page) | Yes |
| `js/` | InnovateX code: `pacific.js` (name, text, header, footer), `timeline.js` (schedule times), `details.js` (contacts), `register.js` (registration form), `event.js` (event name and team size), `sgbit-campus.js` (campus picture) | Yes |
| `images/` | All artwork, including the bag with the AWS and SGBIT logos (`hero-boy-*.webp` / `.avif`) and `sgbit-campus.svg` | Swap pictures here |
| `framework/_next/` | The original site's built Next.js code, fonts and styles | No, leave as is |
| `public/` | Favicon, app icons, `robots.txt` | Rarely |
| `server/` | `serve.mjs`: the local web server and the registration API | Only for back-end changes |
| `docs/` | Notes from the original clone | No |

## Common edits

- **Schedule times:** `js/timeline.js`, the `DAY1`, `NIGHT` and `DAY2` lists at the top.
- **Contacts:** `js/details.js`, the `CONTACTS` line.
- **Hackathon name:** `js/event.js` (`name`), used by `js/pacific.js`.
- **Yellow name colour:** `css/pacific.css`, search for `#ffd23f`.

## Registrations

Team sign-ups from `/register` are saved to `data/registrations.json`. The folder is created on the first sign-up, and the server never sends it to visitors. To download them as a spreadsheet, open http://localhost:4173/api/registrations.csv on the same computer the server runs on.

## How the URLs map to folders

The browser still asks for the original addresses, and `server/serve.mjs` maps them:

| URL | Folder |
|---|---|
| `/`, `/register` | `pages/` |
| `/css/…`, `/js/…`, `/images/…` | `css/`, `js/`, `images/` |
| `/art/…` | `images/` (the built code asks for `/art/`) |
| `/_next/…` | `framework/_next/` |
| `/favicon.ico`, `/robots.txt`, icons | `public/` |

If you host this somewhere else, that host needs the same mapping.

## Note

The `framework/` code and most of the artwork come from the Yugaantar (Scaler School of Technology) website. Get their permission before putting this online publicly, or rebuild it as your own site.
