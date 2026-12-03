// Create, update, move and remove checkpoints. Each team has one tab per month.
import { route, fail, load, sheet, requireAdmin, canSeeTeam, tabName, itemRow, ITEM_HEADER, COLORS, isDate,
  newId, today, cleanText } from './_lib/core.js';

const STATUSES = ['todo', 'doing', 'done'];
const cleanList = l => (Array.isArray(l) ? l : []).slice(0, 40).map(c => ({ t: cleanText(c.t, 160), done: !!c.done })).filter(c => c.t);

export default route({
  async POST(req) {
    const b = req.body;
    if (b.action === 'create') {
      if (!isDate(b.date)) fail(400, 'Pick a deadline date.');
      const { me, teams } = await load(req);
      const team = teams.find(t => t.id === b.team) || fail(400, 'Pick a team.');
      // An admin can add to any team; a coordinator only to the team they lead.
      if (me.role !== 'admin' && team.lead !== me.id) fail(403, 'Only an admin or this team\'s coordinator can add checkpoints.');
      const it = { id: newId('k'), team: team.id, project: cleanText(b.project, 120), stage: cleanText(b.stage, 80), date: b.date, status: 'todo',
        checklist: cleanList(b.checklist), completed: '', notes: cleanText(b.notes, 2000), updatedBy: me.name, updatedAt: today(),
        log: [{ when: today(), who: me.name, what: `assigned this to ${team.leadName || 'the team'}` }] };
      if (!it.project || !it.stage) fail(400, 'Fill in the project and the checkpoint.');
      await sheet('append', { tab: tabName(team, b.date.slice(0, 7)), header: ITEM_HEADER, color: COLORS[team.color], rows: [itemRow(it)] });
      return { item: it };
    }

    if (b.action === 'update' || b.action === 'delete') {
      if (!isDate(b.from)) fail(400, 'Missing the checkpoint\'s current date.');
      const month = b.from.slice(0, 7);
      const { me, teams, items } = await load(req, { months: [month] });
      const it = items.find(i => i.id === b.id) || fail(404, 'This checkpoint was changed or removed in the sheet. Refresh to see the latest.');
      const team = teams.find(t => t.id === it.team);
      if (!canSeeTeam(me, team)) fail(403, 'This checkpoint belongs to another team.');
      const tab = tabName(team, month);
      if (b.action === 'delete') { requireAdmin(me); await sheet('delete', { tab, id: it.id }); return { ok: true }; }

      const p = b.patch || {};
      const admin = me.role === 'admin';
      if (!admin && (p.date || p.project || p.stage)) fail(403, 'Only an admin can move deadlines or rename checkpoints.');
      if (p.status !== undefined) { if (!STATUSES.includes(p.status)) fail(400, 'Unknown status'); it.status = p.status; }
      if (p.checklist !== undefined) it.checklist = cleanList(p.checklist);
      if (p.completed !== undefined) { if (p.completed && !isDate(p.completed)) fail(400, 'Bad completed date'); it.completed = p.completed || ''; }
      if (p.notes !== undefined) it.notes = cleanText(p.notes, 2000);
      if (admin && p.project) it.project = cleanText(p.project, 120);
      if (admin && p.stage) it.stage = cleanText(p.stage, 80);
      let moved = false;
      if (admin && p.date && p.date !== it.date) { if (!isDate(p.date)) fail(400, 'Bad date'); moved = p.date.slice(0, 7) !== month; it.date = p.date; }
      if (it.status === 'done' && !it.completed) it.completed = today();
      if (it.status !== 'done') it.completed = '';
      it.updatedBy = me.name; it.updatedAt = today();
      if (b.note) it.log.push({ when: today(), who: me.name, what: cleanText(b.note, 200) });

      if (moved) await sheet('batch', { ops: [
        { op: 'append', tab: tabName(team, it.date.slice(0, 7)), header: ITEM_HEADER, color: COLORS[team.color], rows: [itemRow(it)] },
        { op: 'delete', tab, id: it.id }] });
      else await sheet('update', { tab, id: it.id, row: itemRow(it) });
      return { item: it };
    }
    fail(400, 'Unknown action');
  }
});
