import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildName, parseName } from './naming.js';

test('a built name parses back to the same fields', () => {
  const fields = { date: '2026-12-14', format: 'UGC', angle: 'SKEPTIC', hook: 2, creator: 'MARA', seconds: 30, ratio: '9x16', version: 3 };
  const name = buildName(fields);
  assert.equal(name, '261214_UGC_SKEPTIC_H2_MARA_30s_9x16_v3');
  assert.deepEqual(parseName(name), fields);
});

test('names outside the convention parse to null', () => {
  assert.equal(parseName('Milk thistle test, old naming'), null);
  assert.equal(parseName('261214_UGC_SKEPTIC_MARA_30s_9x16_v1'), null);
  assert.equal(parseName(''), null);
});

test('free text in fields is stripped to the allowed characters', () => {
  const name = buildName({ date: '2026-01-05', format: 'ugc', angle: 'skep tic!', hook: 1, creator: 'mara_b', seconds: 30, ratio: '9x16', version: 1 });
  assert.equal(name, '260105_UGC_SKEPTIC_H1_MARAB_30s_9x16_v1');
  assert.ok(parseName(name));
});
