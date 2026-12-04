// Root entrypoint so platforms running default `node server.js` (e.g. Render) launch server/serve.mjs.
import('./server/serve.mjs').catch((err) => {
  console.error(err);
  process.exit(1);
});
