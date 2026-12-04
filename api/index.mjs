// Vercel Serverless entrypoint sharing the same backend as server/serve.mjs.
import path from 'path';
import { createApp } from '../server/app.mjs';

export const config = {
  api: {
    bodyParser: false,
  },
};

const ROOT = path.resolve(import.meta.dirname, '..');
const { handler } = createApp(ROOT);

export default async function vercelHandler(req, res) {
  return handler(req, res);
}
