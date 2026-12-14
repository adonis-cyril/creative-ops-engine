import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planIterations, ranked, comboKey } from './iterate.js';
import { swapHook, swapLead, generateBrief } from './generator.js';
import { seedCreatives } from './seed.js';
import { withMetrics } from './store.js';

const all = seedCreatives().map(withMetrics);
const byId = (id) => all.find((c) => c.id === id);
const ITERABLE = ['winner', 'winner_weak_hook', 'fatigued', 'watch'];

// What the API does with a plan: derive the child brief from the parent's brief.
function childBrief(parent, plan) {
  if (plan.derive === 'hook') return swapHook(parent.brief, { angle: plan.spec.angle, hook: plan.spec.hook, date: '2026-12-15' });
  if (plan.derive === 'lead') return swapLead(parent.brief, { lead: plan.spec.lead, date: '2026-12-15' });
  return generateBrief({ ...plan.spec, date: '2026-12-15' });
}

// A launched child: in the log with delivery data, so it no longer counts as pending.
function launched(parent, plan, n) {
  const brief = childBrief(parent, plan);
  return withMetrics({ ...parent, id: `CR-9${String(n).padStart(3, '0')}`, ...plan.spec, parent_id: parent.id, brief, daily: parent.daily });
}

test('a winner gets a hook swap, a format port and a creator swap', () => {
  const parent = byId('CR-0001');
  const { plans, skipped } = planIterations(parent, all);
  assert.deepEqual(plans.map((p) => p.test), ['Hook swap', 'Format port', 'Creator swap']);
  assert.deepEqual(skipped, []);
  assert.deepEqual(plans.map((p) => p.variables), [['hook'], ['format'], ['lead']]);
});

test('a hook swap changes only the opening line; every later word is the parent\'s', () => {
  const parent = byId('CR-0001');
  const [hook] = planIterations(parent, all).plans;
  const child = childBrief(parent, hook);
  assert.notEqual(child.scenes[0].vo, parent.brief.scenes[0].vo);
  assert.equal(child.scenes[0].vo, child.hook_line);
  assert.deepEqual(child.scenes.slice(1).map((s) => [s.vo, s.caption, s.shot, s.visual_prompt]), parent.brief.scenes.slice(1).map((s) => [s.vo, s.caption, s.shot, s.visual_prompt]));
  assert.equal(child.scenes[0].visual_prompt, parent.brief.scenes[0].visual_prompt);
  assert.deepEqual(child.cast, parent.brief.cast);
  assert.equal(child.body_angle, parent.angle);
  assert.equal(child.lead, parent.lead);
});

test('a hook swap keeps live-model copy in the body', () => {
  const parent = structuredClone(byId('CR-0001'));
  parent.brief.scenes[2].vo = 'A line a model wrote that no template has.';
  parent.brief.source = 'anthropic';
  const child = swapHook(parent.brief, { angle: 'PRICE', hook: 1, date: '2026-12-15' });
  assert.equal(child.scenes[2].vo, 'A line a model wrote that no template has.');
  assert.equal(child.source, 'anthropic');
});

test('a creator swap keeps every spoken and on-screen word and changes the face', () => {
  const parent = byId('CR-0001');
  const creator = planIterations(parent, all).plans[2];
  const child = childBrief(parent, creator);
  assert.deepEqual(child.scenes.map((s) => [s.vo, s.caption]), parent.brief.scenes.map((s) => [s.vo, s.caption]));
  assert.deepEqual(child.cta, parent.brief.cta);
  assert.equal(child.hook_line, parent.brief.hook_line);
  assert.equal(child.cast[0].token, 'CHR-DEV-01');
  assert.ok(child.scenes.some((s) => s.visual_prompt.includes('CHR-DEV-01')));
  assert.ok(child.scenes.every((s) => !s.visual_prompt.includes('CHR-MARA-01')));
});

test('a format port keeps the lead when the new format allows it', () => {
  const parent = byId('CR-0001');
  const port = planIterations(parent, all).plans[1];
  assert.equal(port.test, 'Format port');
  assert.equal(port.spec.lead, parent.lead);
  assert.equal(port.spec.angle, parent.angle);
  assert.equal(port.spec.hook, parent.hook);
});

test('a format move that must change the lead is labelled exploratory and names both changes', () => {
  const mascot = withMetrics({ ...byId('CR-0003'), id: 'CR-0100', angle: 'PRICE', hook: 1, daily: byId('CR-0001').daily });
  assert.equal(mascot.verdict, 'winner');
  const port = planIterations(mascot, all).plans[1];
  assert.equal(port.test, 'Exploratory format transfer');
  assert.deepEqual(port.variables, ['format', 'lead']);
  assert.match(port.changed, /format AX to \w+ and lead SPRIG to \w+/);
  assert.match(port.hypothesis, /two variables/);
});

test('weak-hook and fatigued creatives get three fresh hooks on the same body, spread across angles', () => {
  for (const id of ['CR-0002', 'CR-0003']) {
    const parent = byId(id);
    const { plans } = planIterations(parent, all);
    assert.equal(plans.length, 3, id);
    assert.ok(plans.every((p) => p.derive === 'hook' && p.spec.format === parent.format && p.spec.lead === parent.lead), id);
    assert.equal(new Set(plans.map((p) => comboKey(p.spec))).size, 3, id);
    // Only two other angles have not lost in the seed log, so the third hook is a second line from the best one.
    assert.notEqual(plans[0].spec.angle, plans[1].spec.angle, id);
    assert.ok(plans.every((p) => p.spec.angle !== parent.angle), id);
  }
});

test('iterations never repeat a four-field combination already in the log', () => {
  const made = new Set(all.map(comboKey));
  for (const parent of all.filter((c) => ITERABLE.includes(c.verdict))) {
    const specs = planIterations(parent, all).plans.map((p) => comboKey(p.spec));
    for (const s of specs) assert.ok(!made.has(s), `${parent.id} repeats ${s}`);
    assert.equal(new Set(specs).size, specs.length, `${parent.id} plans the same test twice`);
  }
});

test('a second round after the first launches never repeats a tested combination', () => {
  const parent = byId('CR-0001');
  const round1 = planIterations(parent, all).plans;
  const log = [...all, ...round1.map((p, i) => launched(parent, p, i))];
  const round2 = planIterations(parent, log).plans;
  assert.equal(round2.length, 3);
  const tested = new Set(log.map(comboKey));
  for (const p of round2) assert.ok(!tested.has(comboKey(p.spec)), `round 2 repeats ${comboKey(p.spec)}`);
});

test('iterating until nothing is left ends in explicit skips, never a repeat', () => {
  const parent = byId('CR-0003');
  let log = [...all];
  const seen = new Set(log.map(comboKey));
  for (let round = 0; round < 20; round++) {
    const { plans, skipped } = planIterations(parent, log);
    for (const p of plans) {
      assert.ok(!seen.has(comboKey(p.spec)), `round ${round} repeats ${comboKey(p.spec)}`);
      seen.add(comboKey(p.spec));
    }
    log = [...log, ...plans.map((p, i) => launched(parent, p, round * 10 + i))];
    if (!plans.length) {
      assert.equal(skipped.length, 3);
      assert.match(skipped[0].why, /Every hook has already been run/);
      return;
    }
  }
  assert.fail('never ran out of hooks');
});

test('losers and learning creatives cannot be iterated', () => {
  assert.throws(() => planIterations(byId('CR-0006'), all), /is "loser"/);
  assert.throws(() => planIterations(byId('CR-0010'), all), /is "learning"/);
});

test('ranking drops keys that spent past the floor without ever winning, then appends untested keys', () => {
  const table = [
    { key: 'A', winners: 1, fatigued: 0, spend: 900 },
    { key: 'B', winners: 0, fatigued: 0, spend: 120 },
    { key: 'C', winners: 0, fatigued: 0, spend: 800 },
    { key: 'E', winners: 0, fatigued: 1, spend: 800 },
  ];
  assert.deepEqual(ranked(table, ['A', 'B', 'C', 'D', 'E']), ['A', 'B', 'E', 'D']);
});
