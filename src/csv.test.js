import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv, readMetaExport, applyMetaRows } from './csv.js';

const header = 'Day,Ad name,Amount spent (USD),Impressions,3-second video plays,ThruPlays,Purchases,Purchases conversion value';

function log() {
  return [
    { id: 'CR-0001', meta_name: '261214_UGC_ROUTINE_H1_MARA_30s_9x16_v1', status: 'briefed', daily: [] },
    { id: 'CR-0002', meta_name: '261201_UGC_SKEPTIC_H2_MARA_30s_9x16_v1', status: 'live', daily: [{ date: '2026-12-14', spend: 1, revenue: 1, purchases: 0, impressions: 1, plays3s: 1, thruplays: 1 }] },
  ];
}

test('quoted fields with commas and escaped quotes parse', () => {
  assert.deepEqual(parseCsv('a,"b, c","say ""hi"""\r\n1,2,3\n'), [['a', 'b, c', 'say "hi"'], ['1', '2', '3']]);
});

test('import joins by ad name, replaces same-day rows and is idempotent', () => {
  const csv = `${header}\n2026-12-14,261214_UGC_ROUTINE_H1_MARA_30s_9x16_v1,"1,064.20",4586,1422,581,2,116\n2026-12-14,261201_UGC_SKEPTIC_H2_MARA_30s_9x16_v1,171.40,12243,3801,1596,7,406\n`;
  const creatives = log();
  applyMetaRows(creatives, readMetaExport(csv));
  const once = structuredClone(creatives);
  const second = applyMetaRows(creatives, readMetaExport(csv));
  assert.deepEqual(creatives, once);
  assert.equal(second.matched, 2);
  assert.equal(creatives[0].status, 'live');
  assert.equal(creatives[0].daily[0].spend, 1064.2);
  assert.equal(creatives[1].daily.length, 1);
  assert.equal(creatives[1].daily[0].purchases, 7);
});

test('unmatched rows come back with a reason', () => {
  const csv = `${header}\n2026-12-14,old name,1,1,1,1,0,0\n2026-12-14,261214_MB_PRICE_H1_DEV_25s_9x16_v1,1,1,1,1,0,0\n14/12/2026,261201_UGC_SKEPTIC_H2_MARA_30s_9x16_v1,1,1,1,1,0,0\n`;
  const out = applyMetaRows(log(), readMetaExport(csv));
  assert.equal(out.matched, 0);
  assert.match(out.unmatched[0].why, /does not follow/);
  assert.match(out.unmatched[1].why, /no creative in the log/);
  assert.match(out.unmatched[2].why, /not YYYY-MM-DD/);
});

test('an export without the video columns is rejected with the missing names', () => {
  assert.throws(() => readMetaExport('Day,Ad name,Amount spent (USD),Impressions,Purchases,Purchases conversion value\n'), /missing columns for: plays3s, thruplays/);
  assert.throws(() => readMetaExport(''), /empty/);
});

test('impossible calendar dates are rejected and existing data is left alone', () => {
  const csv = `${header}\n2026-13-41,261201_UGC_SKEPTIC_H2_MARA_30s_9x16_v1,9,9,9,9,9,9\n2026-02-30,261201_UGC_SKEPTIC_H2_MARA_30s_9x16_v1,9,9,9,9,9,9\n`;
  const creatives = log();
  const before = structuredClone(creatives[1].daily);
  const out = applyMetaRows(creatives, readMetaExport(csv));
  assert.equal(out.matched, 0);
  assert.match(out.unmatched[0].why, /"2026-13-41" is not a real calendar date/);
  assert.match(out.unmatched[1].why, /"2026-02-30" is not a real calendar date/);
  assert.deepEqual(creatives[1].daily, before);
});

test('malformed numbers reject the row instead of becoming zero', () => {
  const csv = `${header}\n2026-12-14,261201_UGC_SKEPTIC_H2_MARA_30s_9x16_v1,abc,12243,3801,1596,7,1.2.3\n`;
  const creatives = log();
  const before = structuredClone(creatives[1].daily);
  const out = applyMetaRows(creatives, readMetaExport(csv));
  assert.equal(out.matched, 0);
  assert.match(out.unmatched[0].why, /spend "abc", revenue "1.2.3" is not a number/);
  assert.deepEqual(creatives[1].daily, before);
});

test('blank count cells mean zero, as Meta exports them', () => {
  const csv = `${header}\n2026-12-14,261201_UGC_SKEPTIC_H2_MARA_30s_9x16_v1,12.50,900,200,80,,\n`;
  const creatives = log();
  applyMetaRows(creatives, readMetaExport(csv));
  assert.deepEqual(creatives[1].daily[0], { date: '2026-12-14', spend: 12.5, revenue: 0, purchases: 0, impressions: 900, plays3s: 200, thruplays: 80 });
});

test('two conversion value columns stop the import instead of guessing', () => {
  const twoValues = `${header},Website purchases conversion value\n`;
  assert.throws(() => readMetaExport(twoValues), /more than one column for: revenue \("Purchases conversion value" and "Website purchases conversion value"\)/);
});

test('an add-to-cart value column is not read as revenue', () => {
  const csv = 'Day,Ad name,Amount spent (USD),Impressions,3-second video plays,ThruPlays,Purchases,Adds to cart conversion value\n';
  assert.throws(() => readMetaExport(csv), /missing columns for: revenue/);
});

test('the Day column wins over Reporting starts when both are exported', () => {
  const csv = `Reporting starts,${header}\n2026-12-01,2026-12-14,261201_UGC_SKEPTIC_H2_MARA_30s_9x16_v1,1,1,1,1,0,0\n`;
  assert.equal(readMetaExport(csv)[0].day.date, '2026-12-14');
});

test('the same ad name twice on one day rejects both rows', () => {
  const row = '2026-12-14,261201_UGC_SKEPTIC_H2_MARA_30s_9x16_v1,5,5,5,5,0,0';
  const creatives = log();
  const out = applyMetaRows(creatives, readMetaExport(`${header}\n${row}\n${row}\n`));
  assert.equal(out.matched, 0);
  assert.match(out.unmatched[0].why, /appears 2 times for 2026-12-14 \(lines 2, 3\)/);
  assert.equal(creatives[1].daily[0].spend, 1);
});
