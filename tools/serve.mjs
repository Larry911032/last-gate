// 本機試玩：node tools/serve.mjs，然後開 http://localhost:8080
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, normalize, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../site/', import.meta.url)), T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.csv': 'text/csv; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const port = +(process.env.PORT ?? 8080);
createServer(async (q, r) => {
  try { let p = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)).replace(/^([/\\])+/, ''); if (!p || p.endsWith('/')) p += 'index.html'; const f = join(root, p); if (!f.startsWith(root)) throw 0; const b = await readFile(f); r.writeHead(200, { 'content-type': T[extname(f)] ?? 'application/octet-stream' }); r.end(b); } catch { r.writeHead(404); r.end('404'); }
}).listen(port, '127.0.0.1', () => console.log(`打開 http://localhost:${port}`));
