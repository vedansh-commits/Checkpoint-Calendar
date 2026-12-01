// Shared server code: Sheet access, sessions, passwords and the row formats.
// Files in api/_lib are not exposed as endpoints by Vercel.
import crypto from 'node:crypto';

/* ---------------- errors + handler wrapper ---------------- */
export class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }
export const fail = (status, message) => { throw new HttpError(status, message); };

export function route(methods) {
  return async (req, res) => {
    try {
      const fn = methods[req.method];
      if (!fn) return res.status(405).json({ error: 'Method not allowed' });
      let body = req.body;
      if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = {}; } }
      req.body = body || {};
      const out = await fn(req, res);
      if (!res.headersSent) res.status(200).json(out ?? { ok: true });
    } catch (e) {
      const status = e.status || 500;
      if (status >= 500) console.error(e);
      res.status(status).json({ error: e.message || 'Something went wrong' });
    }
  };
}

/* ---------------- Google Sheet connector ---------------- */
export async function sheet(op, payload = {}) {
  const url = process.env.SHEET_SCRIPT_URL, secret = process.env.SHEET_SECRET;
  if (!url || !secret) fail(500, 'The Google Sheet is not attached yet. Set SHEET_SCRIPT_URL and SHEET_SECRET in Vercel.');
  let r;
  try {
    r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ secret, op, ...payload }), redirect: 'follow' });
  } catch (e) { fail(502, 'Could not reach the Google Sheet connector.'); }
  const text = await r.text();
  let data;
  try { data = JSON.parse(text); } catch { fail(502, 'The Google Sheet connector did not answer with data. Check that the web app is deployed with access set to "Anyone".'); }
  if (data.error) fail(502, 'Google Sheet: ' + data.error);
  return data;
}

/* ---------------- tab + row formats ---------------- */
export const USERS = 'Users', TEAMS = 'Teams';
export const USER_HEADER = ['ID', 'Name', 'Email', 'Role', 'Team IDs', 'Password hash', 'Active', 'Created'];
export const TEAM_HEADER = ['ID', 'Team', 'Coordinator ID', 'Coordinator', 'Colour', 'Usual checkpoints', 'Created'];
export const ITEM_HEADER = ['ID', 'Project', 'Checkpoint', 'Deadline', 'Status', 'Checklist', 'Completed on', 'Notes', 'Last updated by', 'Last updated', 'History'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const COLORS = { c1: '#8a6ad6', c2: '#cc6a97', c3: '#4c83c4', c4: '#3f9a79', c5: '#cc843d', c6: '#757a9c' };

const cleanName = s => String(s || '').replace(/[\[\]*?:\/\\']/g, '').replace(/\s+/g, ' ').trim().slice(0, 70);
export const monthSuffix = month => { const [y, m] = month.split('-'); return ` · ${MON[+m - 1]} ${y}`; };
export const tabName = (team, month) => cleanName(team.name) + monthSuffix(month);
export const isMonth = s => /^\d{4}-(0[1-9]|1[0-2])$/.test(s || '');
export const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
export const shiftMonth = (month, n) => { const [y, m] = month.split('-').map(Number); const d = new Date(Date.UTC(y, m - 1 + n, 1)); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`; };
export const today = () => new Date().toISOString().slice(0, 10);
export const newId = p => p + crypto.randomBytes(6).toString('hex');
export const cleanText = (s, max = 200) => String(s ?? '').replace(/[\u0000-\u0008\u000b-\u001f]/g, '').trim().slice(0, max);
// A cell starting with = + - @ would be read by Sheets as a formula; prefix it so it stays text.
const safeCell = v => { const s = String(v ?? ''); return /^[=+\-@]/.test(s) ? "'" + s : s; };
const unCell = s => (s && s[0] === "'" ? s.slice(1) : s || '');

const rows = values => (values || []).slice(1).filter(r => r[0]);

export function parseUsers(values) {
  return rows(values).map(r => ({ id: r[0], name: unCell(r[1]), email: (r[2] || '').toLowerCase(), role: r[3] === 'admin' ? 'admin' : 'member', teams: (r[4] || '').split(',').map(s => s.trim()).filter(Boolean), hash: r[5] || '', active: r[6] !== 'no', created: r[7] || '' }));
}
export const userRow = u => [u.id, safeCell(u.name), u.email, u.role, u.teams.join(','), u.hash, u.active ? 'yes' : 'no', u.created];
export const publicUser = u => ({ id: u.id, name: u.name, email: u.email, role: u.role, teams: u.teams, active: u.active });

export function parseTeams(values) {
  return rows(values).map(r => ({ id: r[0], name: unCell(r[1]), lead: r[2] || '', leadName: unCell(r[3]), color: COLORS[r[4]] ? r[4] : 'c6', stages: (r[5] || '').split(',').map(s => s.trim()).filter(Boolean), created: r[6] || '' }));
}
export const teamRow = t => [t.id, safeCell(t.name), t.lead || '', safeCell(t.leadName || ''), t.color, t.stages.map(s => s.replace(/,/g, ' ')).join(', '), t.created];

const ST_OUT = { todo: 'Not started', doing: 'In progress', done: 'Done' };
const stIn = s => { s = (s || '').toLowerCase(); return s.startsWith('done') ? 'done' : s.startsWith('in') ? 'doing' : 'todo'; };
export const checklistText = list => list.map(c => (c.done ? '☑ ' : '☐ ') + c.t.replace(/\n/g, ' ')).join('\n');
export const parseChecklist = s => (s || '').split('\n').map(l => l.trim()).filter(Boolean).map(l => {
  const m = l.match(/^(☑|☒|✅|\[x\]|\[X\])\s*/); if (m) return { t: l.slice(m[0].length), done: true };
  const n = l.match(/^(☐|\[ \]|\[\])\s*/); return { t: n ? l.slice(n[0].length) : l, done: false };
});
const historyText = log => log.slice(-40).map(h => `${h.when} · ${h.who.replace(/·/g, '-')} · ${h.what.replace(/\n/g, ' ')}`).join('\n');
const parseHistory = s => (s || '').split('\n').filter(Boolean).map(l => { const [when, who, ...rest] = l.split(' · '); return { when, who: who || '', what: rest.join(' · ') }; });

export function parseItems(values, teamId) {
  return rows(values).map(r => {
    const checklist = parseChecklist(unCell(r[5]));
    return { id: r[0], team: teamId, project: unCell(r[1]), stage: unCell(r[2]), date: isDate(r[3]) ? r[3] : '', status: stIn(r[4]), checklist, completed: isDate(r[6]) ? r[6] : '', notes: unCell(r[7]), updatedBy: r[8] || '', updatedAt: r[9] || '', log: parseHistory(unCell(r[10])) };
  }).filter(i => i.date);
}
export const itemRow = it => [it.id, safeCell(it.project), safeCell(it.stage), it.date, ST_OUT[it.status] || 'Not started', safeCell(checklistText(it.checklist)), it.completed || '', safeCell(it.notes), safeCell(it.updatedBy || ''), it.updatedAt || '', safeCell(historyText(it.log || []))];

/* ---------------- passwords ---------------- */
export function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const h = crypto.scryptSync(String(pw), salt, 32);
  return `s1$${salt.toString('base64')}$${h.toString('base64')}`;
}
export function checkPassword(pw, stored) {
  const [v, s, h] = String(stored || '').split('$');
  if (v !== 's1' || !s || !h) return false;
  const got = crypto.scryptSync(String(pw), Buffer.from(s, 'base64'), 32);
  const want = Buffer.from(h, 'base64');
  return got.length === want.length && crypto.timingSafeEqual(got, want);
}
export const validPassword = pw => typeof pw === 'string' && pw.length >= 8 && pw.length <= 200;

/* ---------------- sessions (signed cookie) ---------------- */
const COOKIE = 'cc_session';
const MAX_AGE = 60 * 60 * 24 * 14;
function secretKey() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 24) fail(500, 'SESSION_SECRET is missing or too short in Vercel (use 32+ random characters).');
  return s;
}
const sign = b => crypto.createHmac('sha256', secretKey()).update(b).digest('base64url');
function cookieHeader(value, maxAge) {
  const secure = process.env.INSECURE_COOKIES === '1' ? '' : '; Secure';
  return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}
export function setSession(res, user) {
  const body = Buffer.from(JSON.stringify({ uid: user.id, exp: Date.now() + MAX_AGE * 1000 })).toString('base64url');
  res.setHeader('Set-Cookie', cookieHeader(`${body}.${sign(body)}`, MAX_AGE));
}
export const clearSession = res => res.setHeader('Set-Cookie', cookieHeader('', 0));
function sessionUid(req) {
  const raw = (req.headers.cookie || '').split(';').map(s => s.trim()).find(s => s.startsWith(COOKIE + '='));
  if (!raw) return null;
  const [body, sig] = raw.slice(COOKIE.length + 1).split('.');
  if (!body || !sig) return null;
  const want = sign(body);
  if (want.length !== sig.length || !crypto.timingSafeEqual(Buffer.from(want), Buffer.from(sig))) return null;
  try { const p = JSON.parse(Buffer.from(body, 'base64url').toString()); return p.exp > Date.now() ? p.uid : null; } catch { return null; }
}

/* ---------------- loading + permission helpers ---------------- */
// Reads Users and Teams (and optionally item tabs for months) in one call, and
// resolves the signed-in person from the live Users tab so role changes apply at once.
export async function load(req, { months = [], need = true } = {}) {
  const uid = sessionUid(req);
  const snap = await sheet('read', { tabs: [USERS, TEAMS], suffixes: months.map(monthSuffix) });
  const users = parseUsers(snap.tabs[USERS]);
  const teams = parseTeams(snap.tabs[TEAMS]);
  const me = uid ? users.find(u => u.id === uid && u.active) || null : null;
  if (need && !me) fail(401, 'Please sign in again.');
  const items = [];
  for (const month of months) for (const t of teams) {
    const v = snap.tabs[tabName(t, month)];
    if (v) items.push(...parseItems(v, t.id));
  }
  return { snap, users, teams, me, items };
}
export const canSeeTeam = (me, team) => me.role === 'admin' || me.teams.includes(team.id) || team.lead === me.id;
export const requireAdmin = me => { if (me.role !== 'admin') fail(403, 'Only an admin can do this.'); };
export const ensureCoreTabs = () => sheet('batch', { ops: [
  { op: 'ensureTab', tab: USERS, header: USER_HEADER, color: '#7a5ac2' },
  { op: 'ensureTab', tab: TEAMS, header: TEAM_HEADER, color: '#7a5ac2' }] });
