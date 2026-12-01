// Admin: add a team (this also opens its tab for the month) or change its coordinator, colour and usual checkpoints.
import { route, fail, load, sheet, requireAdmin, newId, today, cleanText, isMonth, tabName, TEAMS, TEAM_HEADER, teamRow,
  ITEM_HEADER, COLORS, USERS, userRow } from './_lib/core.js';

const cleanStages = s => (Array.isArray(s) ? s : String(s || '').split(',')).map(x => cleanText(x, 60).replace(/,/g, ' ')).filter(Boolean).slice(0, 12);

export default route({
  async POST(req) {
    const b = req.body;
    const { me, teams, users } = await load(req);
    requireAdmin(me);
    const lead = b.lead ? users.find(u => u.id === b.lead) || fail(400, 'That coordinator profile was not found.') : null;
    const ops = [];
    let team;
    if (b.action === 'create') {
      const name = cleanText(b.name, 60);
      if (!name) fail(400, 'Give the team a name.');
      if (teams.some(t => t.name.toLowerCase() === name.toLowerCase())) fail(409, 'A team with this name already exists.');
      team = { id: newId('t'), name, lead: lead?.id || '', leadName: lead?.name || '', color: COLORS[b.color] ? b.color : 'c6', stages: cleanStages(b.stages), created: today() };
      if (!team.stages.length) team.stages = ['Kick-off', 'Midpoint review', 'Delivery'];
      ops.push({ op: 'append', tab: TEAMS, header: TEAM_HEADER, rows: [teamRow(team)] });
      const month = isMonth(b.month) ? b.month : today().slice(0, 7);
      ops.push({ op: 'ensureTab', tab: tabName(team, month), header: ITEM_HEADER, color: COLORS[team.color] });
    } else if (b.action === 'update') {
      team = teams.find(t => t.id === b.id) || fail(404, 'Team not found.');
      if (b.lead !== undefined) { team.lead = lead?.id || ''; team.leadName = lead?.name || ''; }
      if (b.color && COLORS[b.color]) team.color = b.color;
      if (b.stages !== undefined) { const s = cleanStages(b.stages); if (s.length) team.stages = s; }
      ops.push({ op: 'update', tab: TEAMS, id: team.id, row: teamRow(team) });
    } else fail(400, 'Unknown action');
    // Make sure the coordinator's profile lists the team so they can see it.
    if (lead && !lead.teams.includes(team.id)) { lead.teams.push(team.id); ops.push({ op: 'update', tab: USERS, id: lead.id, row: userRow(lead) }); }
    await sheet('batch', { ops });
    return { team };
  }
});
