// Admin: set up a month. Each team gets its tab for the month, filled with its usual checkpoints.
import { route, fail, load, sheet, requireAdmin, isMonth, tabName, itemRow, ITEM_HEADER, COLORS, newId, today } from './_lib/core.js';

const CHECKS = {
  'Script writing': ['Brief agreed with lead', 'First draft', 'Review round', 'Final script locked'],
  'Video shooting': ['Shot list ready', 'Location and props booked', 'Footage backed up'],
  'Editing': ['Rough cut', 'Colour and sound', 'Subtitles', 'Final export'],
  'Caption & posting': ['Caption written', 'Hashtags and tags', 'Scheduled', 'Posted and link logged'],
  'Development': ['Tasks broken down', 'Feature complete', 'Code review', 'Merged'],
  'Testing': ['Test plan', 'Device testing', 'Bugs logged', 'Fixes verified', 'Sign-off'],
  'Live': ['Release notes', 'Deployed', 'Smoke check after launch'],
  'Design': ['Moodboard', 'Homepage mock', 'Product page mock', 'Client approval'],
  'Keyword research': ['Pull search data', 'Shortlist keywords', 'Map keywords to pages'],
  'On-page fixes': ['Titles and meta', 'Internal links', 'Image alt text', 'Page speed fixes'],
  'Backlinks': ['Outreach list', 'Emails sent', 'Links secured'],
  'Monthly report': ['Rankings', 'Traffic', 'Summary for admin']
};
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export default route({
  async POST(req) {
    const month = String(req.body.month || '');
    if (!isMonth(month)) fail(400, 'Month must look like 2027-01');
    const { me, teams, items } = await load(req, { months: [month] });
    requireAdmin(me);
    const only = Array.isArray(req.body.teams) ? new Set(req.body.teams) : null;
    const [y, m] = month.split('-').map(Number);
    const dim = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const ops = [], created = [];
    for (const t of teams) {
      if (only && !only.has(t.id)) continue;
      if (items.some(i => i.team === t.id)) continue; // already set up, leave it alone
      const rows = t.stages.map((stage, i) => {
        let d = Math.max(2, Math.round((i + 1) * (dim - 2) / t.stages.length));
        while ([0, 6].includes(new Date(Date.UTC(y, m - 1, d)).getUTCDay())) d--;
        const it = { id: newId('k'), team: t.id, project: `${MONTHS[m - 1]} cycle`, stage, date: `${month}-${String(d).padStart(2, '0')}`, status: 'todo', completed: '', notes: '',
          checklist: (CHECKS[stage] || ['Prepare', 'Review', 'Complete']).map(x => ({ t: x, done: false })), updatedBy: me.name, updatedAt: today(),
          log: [{ when: today(), who: me.name, what: `set up ${MONTHS[m - 1]} and assigned this to ${t.leadName || 'the team'}` }] };
        created.push(it);
        return itemRow(it);
      });
      ops.push({ op: 'append', tab: tabName(t, month), header: ITEM_HEADER, color: COLORS[t.color], rows });
    }
    if (ops.length) await sheet('batch', { ops });
    return { items: created };
  }
});
