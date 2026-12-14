// Imports a Meta Ads Manager export (CSV, broken down by Day) and joins each row back to
// a creative through the ad name. Rows replace the same creative and date, so importing the
// same file twice changes nothing.

import { parseName } from './naming.js';

export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some((f) => f !== '')) rows.push(row);
      row = [];
    } else field += ch;
  }
  row.push(field);
  if (row.some((f) => f !== '')) rows.push(row);
  return rows;
}


// Header matchers. Each column lists tests in order of preference; the first test that
// matches any header wins. If that test matches two headers (say "Purchases conversion value"
// and "Website purchases conversion value"), the import stops instead of guessing.
const columns = {
  name: [(h) => h === 'ad name'],
  date: [(h) => h === 'day', (h) => h === 'reporting starts'],
  spend: [(h) => h.startsWith('amount spent')],
  impressions: [(h) => h === 'impressions'],
  purchases: [(h) => h === 'purchases' || h === 'website purchases'],
  revenue: [(h) => h === 'purchases conversion value' || h === 'website purchases conversion value' || h === 'purchase value'],
  plays3s: [(h) => h.startsWith('3-second video plays')],
  thruplays: [(h) => h.startsWith('thruplays')],
};

const NUMERIC = ['spend', 'revenue', 'purchases', 'impressions', 'plays3s', 'thruplays'];

function mapHeader(header) {
  const lower = header.map((h) => h.trim().toLowerCase());
  const index = {};
  const ambiguous = [];
  for (const [key, tests] of Object.entries(columns)) {
    index[key] = -1;
    for (const test of tests) {
      const hits = lower.flatMap((h, i) => (test(h) ? [i] : []));
      if (hits.length > 1) ambiguous.push(`${key} (${hits.map((i) => `"${header[i].trim()}"`).join(' and ')})`);
      if (hits.length) {
        index[key] = hits[0];
        break;
      }
    }
  }
  if (ambiguous.length) {
    throw new Error(`Meta export has more than one column for: ${ambiguous.join('; ')}. Remove the extra column and export again.`);
  }
  const missing = Object.keys(index).filter((k) => index[k] === -1);
  if (missing.length) {
    throw new Error(`Meta export is missing columns for: ${missing.join(', ')}. Export with the Day breakdown and the video and purchase columns turned on.`);
  }
  return index;
}

// Meta leaves a cell blank when a count is zero. Anything else must be a plain number.
function toNumber(value) {
  const text = String(value ?? '').replace(/[$,\s]/g, '');
  if (text === '') return 0;
  return /^\d+(\.\d+)?$/.test(text) ? Number(text) : null;
}

function isCalendarDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

function rowProblem(date, cells, index) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return `date "${date}" is not YYYY-MM-DD`;
  if (!isCalendarDate(date)) return `date "${date}" is not a real calendar date`;
  const bad = NUMERIC.filter((k) => toNumber(cells[index[k]]) === null);
  if (bad.length) return `${bad.map((k) => `${k} "${(cells[index[k]] ?? '').trim()}"`).join(', ')} is not a number`;
  return null;
}

export function readMetaExport(text) {
  const [header, ...body] = parseCsv(text);
  if (!header) throw new Error('The CSV is empty.');
  const index = mapHeader(header);
  const rows = body.map((cells, i) => {
    const name = (cells[index.name] ?? '').trim();
    const date = (cells[index.date] ?? '').trim();
    const problem = rowProblem(date, cells, index);
    const day = problem ? null : Object.fromEntries([['date', date], ...NUMERIC.map((k) => [k, toNumber(cells[index[k]])])]);
    return { line: i + 2, name, parsed: parseName(name), day, problem };
  });
  // Two rows for the same ad name and day mean two ads share a name. Neither is trusted.
  const seen = new Map();
  for (const row of rows) {
    if (row.problem) continue;
    const key = `${row.name}|${row.day.date}`;
    seen.set(key, [...(seen.get(key) ?? []), row]);
  }
  for (const group of seen.values()) {
    if (group.length < 2) continue;
    for (const row of group) {
      row.problem = `ad name appears ${group.length} times for ${row.day.date} (lines ${group.map((r) => r.line).join(', ')}); give each ad a unique name`;
      row.day = null;
    }
  }
  return rows;
}

// Mutates creatives in place. Returns what matched and what did not, with reasons. A row
// that fails validation never touches the creative's existing data.
export function applyMetaRows(creatives, rows) {
  const byName = new Map(creatives.map((c) => [c.meta_name, c]));
  const result = { rows: rows.length, matched: 0, updated_creatives: [], unmatched: [] };
  const touched = new Set();
  for (const row of rows) {
    const creative = byName.get(row.name);
    if (!creative) {
      const why = row.parsed ? 'name follows the convention but no creative in the log has it' : 'name does not follow the naming convention';
      result.unmatched.push({ line: row.line, name: row.name, why });
      continue;
    }
    if (row.problem) {
      result.unmatched.push({ line: row.line, name: row.name, why: row.problem });
      continue;
    }
    creative.daily = creative.daily.filter((d) => d.date !== row.day.date).concat(row.day).sort((a, b) => a.date.localeCompare(b.date));
    if (creative.status === 'briefed') creative.status = 'live';
    touched.add(creative.id);
    result.matched += 1;
  }
  result.updated_creatives = [...touched];
  return result;
}
