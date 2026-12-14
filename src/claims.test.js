import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkClaims, checkBriefCopy } from './claims.js';
import { generateBrief } from './generator.js';
import { formats } from './formats.js';
import { angles } from './product.js';

test('disease claims block', () => {
  const out = checkClaims('This capsule cures fatty liver.');
  assert.equal(out.verdict, 'block');
  assert.deepEqual(out.flags.map((f) => f.rule), ['disease_claim', 'named_disease']);
});

test('copy about the viewer\'s health is flagged for review', () => {
  const out = checkClaims('Are you worried about your liver?');
  assert.equal(out.verdict, 'review');
  assert.equal(out.flags[0].rule, 'personal_attribute');
});

test('structure/function wording passes', () => {
  assert.equal(checkClaims('It supports healthy liver function. Two capsules with breakfast.').verdict, 'pass');
});

test('every template brief in the registry passes the claims check', () => {
  for (const format of Object.values(formats)) {
    for (const [angleId, angle] of Object.entries(angles)) {
      for (const lead of format.leads) {
        for (let hook = 1; hook <= angle.hooks.length; hook++) {
          const brief = generateBrief({ format: format.id, angle: angleId, hook, lead, date: '2026-12-14' });
          assert.equal(brief.claims.verdict, 'pass', `${brief.meta_name}: ${JSON.stringify(brief.claims.flags)}`);
        }
      }
    }
  }
});

test('the brief check reads captions and names the field', () => {
  const brief = generateBrief({ format: 'UGC', angle: 'SKEPTIC', hook: 2, date: '2026-12-14' });
  assert.equal(checkBriefCopy(brief).verdict, 'pass');
  brief.scenes[3].caption = 'Cures hepatitis.';
  const out = checkBriefCopy(brief);
  assert.equal(out.verdict, 'block');
  assert.deepEqual([...new Set(out.flags.map((f) => f.field))], ['scene 4 caption']);
});

test('the FDA disclaimer is not checked, the offer is', () => {
  const brief = generateBrief({ format: 'UGC', angle: 'SKEPTIC', hook: 2, date: '2026-12-14' });
  assert.match(brief.cta.disclaimer, /cure/);
  assert.equal(checkBriefCopy(brief).verdict, 'pass');
  brief.cta.offer = 'Guaranteed results or your money back';
  assert.equal(checkBriefCopy(brief).flags[0].field, 'CTA offer');
});
