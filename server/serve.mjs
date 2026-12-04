// Node HTTP launcher for local dev and Render Web Service.
import http from 'http';
import path from 'path';
import { createApp } from './app.mjs';

const ROOT = path.resolve(process.argv[2] || path.join(import.meta.dirname, '..'));
const PORT = +(process.argv[3] || process.env.PORT || 4173);

const { handler, store, ensureInit } = createApp(ROOT);
await ensureInit();

http.createServer((req, res) => {
  handler(req, res).catch((err) => {
    console.error(err);
    if (!res.headersSent) {
      res.writeHead(500, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: false, errors: ['Internal server error.'] }));
    }
  });
}).listen(PORT, () => console.log(`serving ${ROOT} on http://localhost:${PORT} (db=${store.backend})`));
