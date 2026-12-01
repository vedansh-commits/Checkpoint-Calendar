// Local preview without Google or Vercel: `npm run dev`, then open http://localhost:3000
// It serves public/, runs the api/ handlers, and stands in for the Google Sheet
// with an in-memory copy saved to dev/local-sheet.json.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = +(process.env.PORT || 3000);
const store = path.join(root, 'dev', 'local-sheet.json');
const SECRET = 'local-dev-secret';
process.env.SHEET_SCRIPT_URL ||= `http://localhost:${PORT}/__sheet`;
process.env.SHEET_SECRET ||= SECRET;
process.env.SESSION_SECRET ||= 'local-dev-session-secret-0123456789';
process.env.ADMIN_SETUP_KEY ||= 'local-setup';
process.env.INSECURE_COOKIES = '1';

/* ---- stand-in for the Apps Script connector ---- */
let book = {}; // { tabName: string[][] }
try { book = JSON.parse(fs.readFileSync(store, 'utf8')); } catch {}
const persist = () => fs.writeFileSync(store, JSON.stringify(book, null, 1));
function ensure(name, header) { if (!book[name]) book[name] = header ? [header.map(String)] : []; return book[name]; }
const find = (t, id) => t.findIndex((r, i) => i > 0 && r[0] === id);
function run(b) {
  switch (b.op) {
    case 'read': {
      const tabs = {};
      for (const n of Object.keys(book)) if ((b.tabs || []).includes(n) || (b.suffixes || []).some(s => n.endsWith(s))) tabs[n] = book[n].map(r => r.map(String));
      return { titles: Object.keys(book), tabs };
    }
    case 'batch': return { results: (b.ops || []).map(run) };
    case 'ensureTab': ensure(b.tab, b.header); return { ok: true };
    case 'append': ensure(b.tab, b.header).push(...(b.rows || []).map(r => r.map(String))); return { ok: true };
    case 'update': { const t = book[b.tab]; if (!t) throw new Error('Tab not found: ' + b.tab); const i = find(t, b.id); if (i < 0) throw new Error('Row not found: ' + b.id); t[i] = b.row.map(String); return { ok: true }; }
    case 'delete': { const t = book[b.tab]; if (t) { const i = find(t, b.id); if (i > 0) t.splice(i, 1); } return { ok: true }; }
    default: throw new Error('Unknown operation: ' + b.op);
  }
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };
const handlers = {};

http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  let raw = '';
  for await (const c of req) raw += c;
  if (url.pathname === '/__sheet') {
    let out;
    try { const b = JSON.parse(raw); out = b.secret !== SECRET ? { error: 'Unauthorized' } : run(b); if (b.op !== 'read') persist(); }
    catch (e) { out = { error: e.message }; }
    res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify(out));
  }
  if (url.pathname.startsWith('/api/')) {
    const name = url.pathname.slice(5).replace(/[^a-z]/g, '');
    const file = path.join(root, 'api', name + '.js');
    if (!fs.existsSync(file)) { res.writeHead(404); return res.end('{}'); }
    handlers[name] ||= (await import(pathToFileURL(file))).default;
    req.query = Object.fromEntries(url.searchParams);
    try { req.body = raw ? JSON.parse(raw) : {}; } catch { req.body = {}; }
    res.status = c => { res.statusCode = c; return res; };
    res.json = o => { if (!res.getHeader('Content-Type')) res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(o)); return res; };
    return handlers[name](req, res);
  }
  let p = path.join(root, 'public', decodeURIComponent(url.pathname));
  if (!p.startsWith(path.join(root, 'public'))) { res.writeHead(403); return res.end(); }
  if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
  if (!fs.existsSync(p)) p = path.join(root, 'public', 'index.html');
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
}).listen(PORT, () => console.log(`Checkpoint Calendar running at http://localhost:${PORT}  (set-up key: ${process.env.ADMIN_SETUP_KEY})`));
