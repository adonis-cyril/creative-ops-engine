// Next-wave iterations from a proven creative. Each plan names the variables it changes.
//
// Winner or watch: three tests that each change one thing.
//   1. Hook swap: the parent's brief word for word, with only the opening line replaced by
//      a hook from the strongest angle not yet run on this body.
//   2. Format port: the same hook line moved into the best format not yet tried with it.
//      If the parent's lead cannot front that format, the plan is labelled an exploratory
//      format transfer, because it changes format and lead together.
//   3. Creator swap: the parent's brief word for word with a different person fronting it.
//      If no other lead is left, it tests the next hook line in the same angle instead.
// Weak-hook winner or fatigued: the body is fine and the opener is the problem, so all
// three plans are hook swaps on the same body.
//
// A combination (format, angle, hook, lead) already in the log is never planned again. When
// a test has nothing untried left, it is returned in `skipped` with the reason instead of
// repeating an old test.

import { formats } from './formats.js';
import { angles, characters } from './product.js';
import { learnings } from './metrics.js';

const ITERABLE = new Set(['winner', 'winner_weak_hook', 'fatigued', 'watch']);
const HOOK_ONLY = new Set(['winner_weak_hook', 'fatigued']);

const PROVEN_LOSER_SPEND = 500;

// Best ROAS first, then untested keys. Drops keys that spent past the floor and never won,
// counting fatigued creatives as having won.
export function ranked(table, all) {
  const losers = new Set(table.filter((r) => r.winners + (r.fatigued ?? 0) === 0 && r.spend >= PROVEN_LOSER_SPEND).map((r) => r.key));
  const scored = table.map((row) => row.key).filter((k) => !losers.has(k));
  const untested = all.filter((k) => !table.some((r) => r.key === k));
  return [...scored, ...untested];
}

export const comboKey = (s) => `${s.format}|${s.angle}|${s.hook}|${s.lead}`;

// "an animated", "a UGC": acronyms are read letter by letter.
function article(word) {
  return /^([aeio]|u[a-z])/i.test(word) && !/^U[A-Z]/.test(word) ? `an ${word}` : `a ${word}`;
}

const formatName = (id) => formats[id].name;
const leadName = (id) => characters[id].name;

// Other angles best first, taking one hook from each before a second from any, so three
// fresh hooks come from three angles. The parent's own angle comes last.
function hookCandidates(parent, creatives) {
  const others = ranked(learnings(creatives, 'angle'), Object.keys(angles)).filter((a) => a !== parent.angle);
  const spread = [0, 1, 2].flatMap((i) => others.filter((a) => angles[a].hooks[i]).map((angle) => ({ angle, hook: i + 1 })));
  const own = angles[parent.angle].hooks.map((_h, i) => ({ angle: parent.angle, hook: i + 1 }));
  return [...spread, ...own].map((c) => ({ format: parent.format, ...c, lead: parent.lead }));
}

function hookHypothesis(parent, pick) {
  const opener = `${article(angles[pick.angle].label.toLowerCase())} opener`;
  if (pick.angle === parent.angle) return 'Same angle, different first sentence: isolates the wording of the hook.';
  if (parent.verdict === 'winner_weak_hook') {
    return `The body converts, but too few people stop. ${opener[0].toUpperCase()}${opener.slice(1)} on the same body tests whether a new first line lifts the stop rate.`;
  }
  if (parent.verdict === 'fatigued') {
    return `The body won before it faded. ${opener[0].toUpperCase()}${opener.slice(1)} tests whether a new first line brings ROAS back without remaking the ad.`;
  }
  return `The ${formatName(parent.format)} body converts. ${opener[0].toUpperCase()}${opener.slice(1)}, the strongest hook not yet tested on this body, may stop a different audience.`;
}

function hookSwap(parent, pick) {
  return {
    spec: pick,
    derive: 'hook',
    variables: ['hook'],
    test: pick.angle === parent.angle ? 'Hook line variant' : 'Hook swap',
    kept: `every beat after the opener word for word, ${leadName(parent.lead)} as lead`,
    changed: `opening line ${parent.angle} H${parent.hook} to ${pick.angle} H${pick.hook}: "${angles[pick.angle].hooks[pick.hook - 1]}"`,
    hypothesis: hookHypothesis(parent, pick),
  };
}

function formatPort(parent, creatives, take) {
  const order = ranked(learnings(creatives, 'format'), Object.keys(formats)).filter((f) => f !== parent.format);
  const sameLead = order.filter((f) => formats[f].leads.includes(parent.lead)).map((format) => ({ format, angle: parent.angle, hook: parent.hook, lead: parent.lead }));
  const newLead = order.filter((f) => !formats[f].leads.includes(parent.lead)).map((format) => ({ format, angle: parent.angle, hook: parent.hook, lead: formats[format].cast[0] }));
  const pick = take([...sameLead, ...newLead]);
  if (!pick) return { skipped: { test: 'Format port', why: `Hook ${parent.angle} H${parent.hook} has already been tried in every format that has not lost.` } };
  const into = article(formatName(pick.format));
  if (pick.lead === parent.lead) {
    return {
      spec: pick,
      derive: 'fresh',
      variables: ['format'],
      test: 'Format port',
      kept: `hook ${parent.angle} H${parent.hook} and ${leadName(parent.lead)} as lead`,
      changed: `format ${parent.format} to ${pick.format}`,
      hypothesis: `The hook is the asset. Moving it into ${into} tests whether it carries without the original body.`,
    };
  }
  return {
    spec: pick,
    derive: 'fresh',
    variables: ['format', 'lead'],
    test: 'Exploratory format transfer',
    kept: `hook ${parent.angle} H${parent.hook}`,
    changed: `format ${parent.format} to ${pick.format} and lead ${parent.lead} to ${pick.lead}, because ${leadName(parent.lead)} cannot front ${formatName(pick.format)}`,
    hypothesis: `Exploratory, two variables at once. A win in ${into} says the hook travels; a loss cannot be pinned on the format or the lead alone.`,
  };
}

function creatorSwap(parent, take) {
  const base = { format: parent.format, angle: parent.angle, hook: parent.hook };
  const pick = take(formats[parent.format].leads.filter((l) => l !== parent.lead).map((lead) => ({ ...base, lead })));
  if (pick) {
    return {
      spec: pick,
      derive: 'lead',
      variables: ['lead'],
      test: 'Creator swap',
      kept: 'format, hook and every spoken and on-screen word',
      changed: `lead ${parent.lead} to ${pick.lead}`,
      hypothesis: 'Same words from a different face shows whether the result belongs to the script or the messenger.',
    };
  }
  const variant = take(angles[parent.angle].hooks.map((_h, i) => ({ ...base, hook: i + 1, lead: parent.lead })));
  if (variant) return hookSwap(parent, variant);
  return { skipped: { test: 'Creator swap', why: `Every lead and every ${parent.angle} hook line in ${formatName(parent.format)} is already in the log.` } };
}

export function planIterations(parent, creatives) {
  if (!ITERABLE.has(parent.verdict)) {
    throw new Error(`${parent.id} is "${parent.verdict}". Iterations are only planned from winner, winner_weak_hook, fatigued or watch creatives.`);
  }
  const taken = new Set(creatives.map(comboKey));
  const take = (candidates) => {
    const pick = candidates.find((c) => !taken.has(comboKey(c))) ?? null;
    if (pick) taken.add(comboKey(pick));
    return pick;
  };
  const hookPlan = () => {
    const pick = take(hookCandidates(parent, creatives));
    return pick ? hookSwap(parent, pick) : { skipped: { test: 'Hook swap', why: `Every hook has already been run on this ${formatName(parent.format)} body with ${leadName(parent.lead)}.` } };
  };
  const results = HOOK_ONLY.has(parent.verdict)
    ? [hookPlan(), hookPlan(), hookPlan()]
    : [hookPlan(), formatPort(parent, creatives, take), creatorSwap(parent, take)];
  return {
    plans: results.filter((r) => !r.skipped),
    skipped: results.filter((r) => r.skipped).map((r) => r.skipped),
  };
}
