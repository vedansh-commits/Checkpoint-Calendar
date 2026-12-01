// Everything the calendar needs for one month: teams, people and checkpoints.
// It also loads the previous month so overdue items carried over still show.
import { route, fail, load, isMonth, shiftMonth, canSeeTeam, publicUser } from './_lib/core.js';

export default route({
  async GET(req) {
    const month = String(req.query?.month || '');
    if (!isMonth(month)) fail(400, 'Month must look like 2026-12');
    const months = [shiftMonth(month, -1), month];
    const { users, teams, me, items } = await load(req, { months });
    const myTeams = teams.filter(t => canSeeTeam(me, t));
    const ids = new Set(myTeams.map(t => t.id));
    const people = me.role === 'admin' ? users.map(publicUser)
      : users.filter(u => u.id === me.id || myTeams.some(t => t.lead === u.id)).map(u => ({ id: u.id, name: u.name, role: u.role, teams: u.teams, active: u.active }));
    return {
      me: publicUser(me), month, teams: myTeams, users: people,
      items: items.filter(i => ids.has(i.team)),
      sheetUrl: me.role === 'admin' ? (process.env.SHEET_URL || '') : '',
      serverToday: new Date().toISOString().slice(0, 10)
    };
  }
});
