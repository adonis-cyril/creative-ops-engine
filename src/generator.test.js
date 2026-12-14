import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateBrief, pacingIssues, wordCount, WORDS_PER_SECOND } from './generator.js';
import { formats } from './formats.js';
import { angles } from './product.js';

const spec = { format: 'MD', angle: 'SKEPTIC', hook: 2, date: '2026-12-14' };

test('same inputs give the same brief', () => {
  assert.deepEqual(generateBrief(spec), generateBrief(spec));
});

test('scenes are back to back and add up to the format length', () => {
  const brief = generateBrief(spec);
  let t = 0;
  for (const s of brief.scenes) {
    assert.equal(s.start, t);
    assert.equal(s.end, s.start + s.seconds);
    t = s.end;
  }
  assert.equal(t, brief.seconds);
  assert.equal(brief.seconds, 45);
});

test('every character in a shot gets its consistency token in the prompt', () => {
  const brief = generateBrief(spec);
  for (const scene of brief.scenes) {
    for (const c of brief.cast) {
      if (scene.shot.includes(c.name)) assert.ok(scene.visual_prompt.includes(c.token), `${scene.beat} is missing ${c.token}`);
    }
  }
  assert.ok(brief.scenes.some((s) => s.visual_prompt.includes('CHR-ROSA-01')));
});

test('captions fit the 48 character overlay', () => {
  for (const s of generateBrief({ format: 'VSL', angle: 'INGREDIENT', hook: 3, date: '2026-12-14' }).scenes) {
    assert.ok(s.caption.length <= 48, s.caption);
  }
});

test('a lead swap changes the cast and the ad name', () => {
  const brief = generateBrief({ ...spec, lead: 'DEV' });
  assert.equal(brief.cast[0].token, 'CHR-DEV-01');
  assert.equal(brief.meta_name, '261214_MD_SKEPTIC_H2_DEV_45s_9x16_v1');
});

test('bad specs fail with the allowed values in the message', () => {
  assert.throws(() => generateBrief({ ...spec, format: 'XX' }), /Unknown format "XX"/);
  assert.throws(() => generateBrief({ ...spec, angle: 'NOPE' }), /Unknown hook angle/);
  assert.throws(() => generateBrief({ ...spec, hook: 4 }), /Hook must be 1 to 3/);
  assert.throws(() => generateBrief({ ...spec, lead: 'SPRIG' }), /cannot front Mini-Drama/);
});

test('every one of the 216 template combinations can be spoken at 2.5 words per second', () => {
  let combos = 0;
  for (const format of Object.values(formats)) {
    for (const angle of Object.keys(angles)) {
      for (const lead of format.leads) {
        for (let hook = 1; hook <= 3; hook++) {
          const brief = generateBrief({ format: format.id, angle, hook, lead, date: '2026-12-14' });
          for (const s of brief.scenes) {
            assert.ok(wordCount(s.vo) <= s.seconds * WORDS_PER_SECOND, `${brief.meta_name} ${s.beat}: ${wordCount(s.vo)} words in ${s.seconds}s: "${s.vo}"`);
          }
          combos += 1;
        }
      }
    }
  }
  assert.equal(combos, 216);
});

test('pacingIssues names the scene that runs long', () => {
  const brief = generateBrief(spec);
  assert.deepEqual(pacingIssues(brief.scenes), []);
  const long = brief.scenes.map((s, i) => (i === 0 ? { ...s, vo: 'word '.repeat(11).trim() } : s));
  assert.match(pacingIssues(long)[0], /scene 1 \(cold_open\) has 11 words for 4s, over the 10-word limit/);
});

test('the same format, angle and hook give the same words whoever leads', () => {
  const mara = generateBrief({ ...spec, lead: 'MARA' });
  const dev = generateBrief({ ...spec, lead: 'DEV' });
  assert.deepEqual(mara.scenes.map((s) => s.vo), dev.scenes.map((s) => s.vo));
});

test('template copy never offers anything the product does not', () => {
  for (const format of Object.values(formats)) {
    for (const angle of Object.keys(angles)) {
      const text = generateBrief({ format: format.id, angle, hook: 1, date: '2026-12-14' }).scenes.map((s) => s.vo).join(' ');
      assert.doesNotMatch(text, /free trial|expensive pee/i, `${format.id} ${angle}`);
    }
  }
});
