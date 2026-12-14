import { test } from 'node:test';
import assert from 'node:assert/strict';
import { verdict, totals, learnings, nextActions } from './metrics.js';

// Builds n days. roas(i) gives that day's ROAS; thumb is the 3-second view rate.
function days(n, { spend = 50, roas = () => 2, thumb = 0.3 } = {}) {
  return Array.from({ length: n }, (_, i) => ({
    date: `2026-12-${String(i + 1).padStart(2, '0')}`,
    spend,
    revenue: spend * roas(i),
    purchases: Math.round((spend * roas(i)) / 58),
    impressions: 1000,
    plays3s: 1000 * thumb,
    thruplays: 1000 * thumb * 0.4,
  }));
}

test('no data is not_live', () => {
  assert.equal(verdict([]).verdict, 'not_live');
});

test('spend under the floor is learning even with great ROAS', () => {
  assert.equal(verdict(days(1, { spend: 80, roas: () => 5 })).verdict, 'learning');
});

test('a strong start that decays is fatigued, even if total ROAS still beats target', () => {
  const daily = days(10, { roas: (i) => (i < 5 ? 3 : 1.5) });
  assert.ok(totals(daily).roas >= 1.8);
  assert.equal(verdict(daily).verdict, 'fatigued');
});

test('steady ROAS over target with a good stop rate is a winner', () => {
  assert.equal(verdict(days(10, { roas: () => 2.4 })).verdict, 'winner');
});

test('converting with a low stop rate is a weak-hook winner', () => {
  assert.equal(verdict(days(10, { roas: () => 2.4, thumb: 0.15 })).verdict, 'winner_weak_hook');
});

test('close to target is watch, far below is loser', () => {
  assert.equal(verdict(days(10, { roas: () => 1.5 })).verdict, 'watch');
  assert.equal(verdict(days(10, { roas: () => 0.6 })).verdict, 'loser');
});

test('zero purchases gives a null CPA, not Infinity', () => {
  const m = totals(days(3, { roas: () => 0 }));
  assert.equal(m.cpa, null);
  assert.equal(m.roas, 0);
});

test('thresholds compare unrounded numbers: 1.796 ROAS is not a 1.8 winner', () => {
  const daily = days(10, { roas: () => 1.796 });
  assert.equal(totals(daily).roas, 1.8);
  assert.equal(verdict(daily).verdict, 'watch');
});

test('a thumbstop of 0.2496 is a weak hook, even though it shows as 25%', () => {
  const daily = days(10, { roas: () => 2.4, thumb: 0.2496 });
  assert.equal(totals(daily).thumbstop_rate, 0.25);
  assert.equal(verdict(daily).verdict, 'winner_weak_hook');
});

test('learning tables keep winning and fatigued creatives in separate counts', () => {
  const winning = { format: 'UGC', daily: days(10, { roas: () => 2.4 }), verdict: 'winner' };
  const tired = { format: 'UGC', daily: days(10, { roas: (i) => (i < 5 ? 3 : 1.5) }), verdict: 'fatigued' };
  const [row] = learnings([winning, tired], 'format');
  assert.equal(row.winners, 1);
  assert.equal(row.fatigued, 1);
  assert.equal(row.win_rate, 0.5);
});

test('no next action tells anyone to raise budget unconditionally', () => {
  for (const action of Object.values(nextActions)) assert.doesNotMatch(action, /\d+% a day/);
  assert.match(nextActions.winner_weak_hook, /three fresh hooks/);
  assert.match(nextActions.fatigued, /three fresh hooks/);
});
