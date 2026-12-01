/**
 * Checkpoint Calendar · Google Sheet connector
 *
 * Paste this whole file into the Sheet's Apps Script editor
 * (Extensions > Apps Script), set SECRET below, then
 * Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone).
 *
 * The web app only answers requests that carry the SECRET, so keep it private.
 * The calendar on Vercel uses this to read and write tabs in this Sheet.
 */

// Use a long random value (30+ characters). Put the SAME value in Vercel as SHEET_SECRET.
const SECRET = 'PASTE-YOUR-LONG-RANDOM-SECRET-HERE';

function doGet() {
  return ContentService.createTextOutput('Checkpoint Calendar connector is running.');
}

function doPost(e) {
  let body;
  try { body = JSON.parse(e.postData.contents); }
  catch (err) { return out_({ error: 'Bad request' }); }
  if (!SECRET || SECRET.indexOf('PASTE-YOUR') === 0 || body.secret !== SECRET) {
    return out_({ error: 'Unauthorized: the secret does not match.' });
  }
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const lock = LockService.getScriptLock();
  const writes = body.op !== 'read';
  try {
    if (writes) lock.waitLock(25000);
    return out_(run_(ss, body));
  } catch (err) {
    return out_({ error: String((err && err.message) || err) });
  } finally {
    if (writes) { try { lock.releaseLock(); } catch (x) {} }
  }
}

function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function run_(ss, b) {
  switch (b.op) {
    case 'read': return read_(ss, b);
    case 'batch': return { results: (b.ops || []).map(function (o) { return run_(ss, o); }) };
    case 'ensureTab': ensure_(ss, b.tab, b.header, b.color); return { ok: true };
    case 'append': {
      const sh = ensure_(ss, b.tab, b.header, b.color);
      const rows = b.rows || [];
      if (rows.length) {
        const width = rows[0].length;
        const start = sh.getLastRow() + 1;
        const range = sh.getRange(start, 1, rows.length, width);
        range.setNumberFormat('@');
        range.setValues(rows);
      }
      return { ok: true };
    }
    case 'update': {
      const sh = ss.getSheetByName(b.tab);
      if (!sh) throw new Error('Tab not found: ' + b.tab);
      const r = findRow_(sh, b.id);
      if (!r) throw new Error('Row not found: ' + b.id);
      const range = sh.getRange(r, 1, 1, b.row.length);
      range.setNumberFormat('@');
      range.setValues([b.row]);
      return { ok: true };
    }
    case 'delete': {
      const sh = ss.getSheetByName(b.tab);
      if (!sh) return { ok: true };
      const r = findRow_(sh, b.id);
      if (r) sh.deleteRow(r);
      return { ok: true };
    }
    default: throw new Error('Unknown operation: ' + b.op);
  }
}

// Returns every tab title, plus the cell text of the named tabs
// and of any tab whose title ends with one of the given suffixes.
function read_(ss, b) {
  const sheets = ss.getSheets();
  const titles = sheets.map(function (s) { return s.getName(); });
  const want = {};
  (b.tabs || []).forEach(function (n) { want[n] = true; });
  const suffixes = b.suffixes || [];
  const tabs = {};
  sheets.forEach(function (sh) {
    const name = sh.getName();
    const hit = want[name] || suffixes.some(function (s) { return name.slice(-s.length) === s; });
    if (hit) tabs[name] = sh.getDataRange().getDisplayValues();
  });
  return { titles: titles, tabs: tabs };
}

function ensure_(ss, name, header, color) {
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    if (header && header.length) {
      sh.getRange(1, 1, sh.getMaxRows(), header.length).setNumberFormat('@');
      sh.getRange(1, 1, 1, header.length).setValues([header]).setFontWeight('bold').setBackground('#ede6fa');
      sh.setFrozenRows(1);
    }
    if (color) sh.setTabColor(color);
  }
  return sh;
}

function findRow_(sh, id) {
  const last = sh.getLastRow();
  if (last < 2) return 0;
  const ids = sh.getRange(2, 1, last - 1, 1).getDisplayValues();
  for (let i = 0; i < ids.length; i++) if (ids[i][0] === id) return i + 2;
  return 0;
}
