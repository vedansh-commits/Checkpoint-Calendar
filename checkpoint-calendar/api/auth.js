// Sign in, sign out, first-time admin set-up, and changing your own password.
import { route, fail, load, sheet, ensureCoreTabs, setSession, clearSession, hashPassword, checkPassword, validPassword,
  newId, today, cleanText, publicUser, USERS, USER_HEADER, userRow } from './_lib/core.js';
import crypto from 'node:crypto';

export default route({
  async GET(req) {
    const { users, me } = await load(req, { need: false });
    return { user: me ? publicUser(me) : null, needsSetup: users.length === 0 };
  },
  async POST(req, res) {
    const b = req.body;
    if (b.action === 'login') {
      const { users } = await load(req, { need: false });
      const u = users.find(x => x.email === String(b.email || '').trim().toLowerCase() && x.active);
      if (!u || !checkPassword(b.password || '', u.hash)) fail(401, 'That email and password do not match a profile.');
      setSession(res, u);
      return { user: publicUser(u) };
    }
    if (b.action === 'logout') { clearSession(res); return { ok: true }; }
    if (b.action === 'setup') {
      const key = process.env.ADMIN_SETUP_KEY || '';
      const given = String(b.setupKey || '');
      if (!key || key.length !== given.length || !crypto.timingSafeEqual(Buffer.from(key), Buffer.from(given))) fail(403, 'The set-up key is not right. It is the ADMIN_SETUP_KEY value you saved in Vercel.');
      await ensureCoreTabs();
      const { users } = await load(req, { need: false });
      if (users.length) fail(409, 'An admin profile already exists. Please sign in.');
      const name = cleanText(b.name, 80), email = String(b.email || '').trim().toLowerCase();
      if (!name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fail(400, 'Enter your name and a valid email.');
      if (!validPassword(b.password)) fail(400, 'Use a password of at least 8 characters.');
      const u = { id: newId('u'), name, email, role: 'admin', teams: [], hash: hashPassword(b.password), active: true, created: today() };
      await sheet('append', { tab: USERS, header: USER_HEADER, rows: [userRow(u)] });
      setSession(res, u);
      return { user: publicUser(u) };
    }
    if (b.action === 'password') {
      const { me } = await load(req);
      if (!checkPassword(b.current || '', me.hash)) fail(400, 'Your current password is not right.');
      if (!validPassword(b.next)) fail(400, 'Use a new password of at least 8 characters.');
      me.hash = hashPassword(b.next);
      await sheet('update', { tab: USERS, id: me.id, row: userRow(me) });
      return { ok: true };
    }
    fail(400, 'Unknown action');
  }
});
