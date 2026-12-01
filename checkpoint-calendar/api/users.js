// Admin: create and edit profiles, reset passwords, switch people off.
import { route, fail, load, sheet, requireAdmin, newId, today, cleanText, hashPassword, validPassword, publicUser,
  USERS, USER_HEADER, userRow } from './_lib/core.js';

export default route({
  async POST(req) {
    const b = req.body;
    const { me, users, teams } = await load(req);
    requireAdmin(me);
    const teamIds = l => (Array.isArray(l) ? l : []).filter(id => teams.some(t => t.id === id));
    if (b.action === 'create') {
      const name = cleanText(b.name, 80), email = String(b.email || '').trim().toLowerCase();
      if (!name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fail(400, 'Enter a name and a valid email.');
      if (users.some(u => u.email === email)) fail(409, 'A profile with this email already exists.');
      if (!validPassword(b.password)) fail(400, 'Give them a starting password of at least 8 characters.');
      const u = { id: newId('u'), name, email, role: b.role === 'admin' ? 'admin' : 'member', teams: teamIds(b.teams), hash: hashPassword(b.password), active: true, created: today() };
      await sheet('append', { tab: USERS, header: USER_HEADER, rows: [userRow(u)] });
      return { user: publicUser(u) };
    }
    const u = users.find(x => x.id === b.id) || fail(404, 'Profile not found.');
    if (b.action === 'update') {
      if (b.name !== undefined) { const n = cleanText(b.name, 80); if (n) u.name = n; }
      if (b.email !== undefined) {
        const e = String(b.email).trim().toLowerCase();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) fail(400, 'Enter a valid email.');
        if (users.some(x => x.email === e && x.id !== u.id)) fail(409, 'Another profile already uses this email.');
        u.email = e;
      }
      if (b.teams !== undefined) u.teams = teamIds(b.teams);
      if (b.role !== undefined || b.active !== undefined) {
        const role = b.role === undefined ? u.role : (b.role === 'admin' ? 'admin' : 'member');
        const active = b.active === undefined ? u.active : !!b.active;
        const adminsLeft = users.filter(x => x.id !== u.id && x.role === 'admin' && x.active).length;
        if ((role !== 'admin' || !active) && u.role === 'admin' && adminsLeft === 0) fail(400, 'Keep at least one active admin.');
        u.role = role; u.active = active;
      }
    } else if (b.action === 'reset') {
      if (!validPassword(b.password)) fail(400, 'Use a password of at least 8 characters.');
      u.hash = hashPassword(b.password);
    } else fail(400, 'Unknown action');
    await sheet('update', { tab: USERS, id: u.id, row: userRow(u) });
    return { user: publicUser(u) };
  }
});
