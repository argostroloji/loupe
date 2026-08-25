// Yerel geliştirme sunucusu — Vercel'in yaptığını taklit eder:
// public/ statik servis edilir, api/*.js dosyaları /api/* rotalarına bağlanır.
//   node scripts/dev.js   → http://localhost:8788

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = process.env.PORT ?? 8788;

const handlers = {
  '/api/check': (await import('../api/check.js')).default,
  '/api/tokens': (await import('../api/tokens.js')).default,
};

const MIME = { '.html': 'text/html; charset=utf-8', '.svg': 'image/svg+xml', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };

http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const handler = handlers[url.pathname];
  if (handler) return handler(req, res);

  let file = path.join(root, 'public', url.pathname === '/' ? 'index.html' : url.pathname);
  if (!file.startsWith(path.join(root, 'public'))) { res.statusCode = 403; return res.end(); }
  if (!fs.existsSync(file)) { res.statusCode = 404; return res.end('404'); }
  res.setHeader('content-type', MIME[path.extname(file)] ?? 'application/octet-stream');
  fs.createReadStream(file).pipe(res);
}).listen(PORT, () => console.log(`loupe dev → http://localhost:${PORT}`));
