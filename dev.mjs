// Local dev server: builds, serves dist/ on http://localhost:5173 and rebuilds when a source file changes.
// No dependencies — just Node 18+.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from './build.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const dist = path.join(root, 'dist');
const PORT = Number(process.env.PORT) || 5173;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const SOURCE = /\.(js|css|html|json)$/;

build();

let timer = null;
// Sources are all top-level files, so a non-recursive watch is enough (and never sees dist/).
fs.watch(root, (event, file) => {
  if (!file || !SOURCE.test(file) || file === 'package.json') return;
  clearTimeout(timer);
  timer = setTimeout(() => {
    try { build({ quiet: true }); console.log(`↻ rebuilt ${new Date().toLocaleTimeString()}`); }
    catch (e) { console.error('Build error:', e.message); }
  }, 120);
});

http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let file = path.join(dist, p);
  if (!file.startsWith(dist)) { res.writeHead(403); return res.end(); }
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  if (!fs.existsSync(file)) { res.writeHead(404); return res.end('Not found'); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(file).pipe(res);
}).listen(PORT, () => console.log(`Dev server: http://localhost:${PORT}  (Ctrl+C to stop)`));
