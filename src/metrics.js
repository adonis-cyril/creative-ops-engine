// Performance math and the winner/fatigue verdict. Every rule is plain and ordered so a
// media buyer can read it and argue with it.

export const targets = {
  cpa: 45,
  roas: 1.8,
  thumbstop: 0.25,
  min_spend: 90,
  fatigue_drop: 0.3,
};

const ratio = (a, b) => (b > 0 ? a / b : null);

// Unrounded sums and ratios. Verdicts compare these against targets, so a ROAS of 1.796
// does not pass a 1.8 target just because it displays as 1.80.
function raw(daily) {
  const sum = (key) => daily.reduce((acc, d) => acc + d[key], 0);
  const spend = sum('spend');
  const revenue = sum('revenue');
  const purchases = sum('purchases');
  const impressions = sum('impressions');
  const plays3s = sum('plays3s');
  const thruplays = sum('thruplays');
  return {
    spend,
    revenue,
    purchases,
    impressions,
    roas: ratio(revenue, spend),
    cpa: ratio(spend, purchases),
    thumbstop_rate: ratio(plays3s, impressions),
    hold_rate: ratio(thruplays, plays3s),
  };
}

// Rounded for display.
export function totals(daily) {
  const m = raw(daily);
  return {
    spend: round(m.spend),
    revenue: round(m.revenue),
    purchases: m.purchases,
    impressions: m.impressions,
    roas: round(m.roas),
    cpa: round(m.cpa),
    thumbstop_rate: round(m.thumbstop_rate, 3),
    hold_rate: round(m.hold_rate, 3),
  };
}

function round(value, places = 2) {
  if (value === null) return null;
  const f = 10 ** places;
  return Math.round(value * f) / f;
}

// Compares the first half of the live window with the second half.
function trend(daily) {
  if (daily.length < 6) return null;
  const sorted = [...daily].sort((a, b) => a.date.localeCompare(b.date));
  const mid = Math.floor(sorted.length / 2);
  const early = raw(sorted.slice(0, mid)).roas;
  const late = raw(sorted.slice(mid)).roas;
  if (early === null || late === null || early === 0) return null;
  return { early_roas: early, late_roas: late, change: (late - early) / early };
}

// Order matters: not enough data, then fatigue, then winner, then the rest.
export function verdict(daily, t = targets) {
  if (!daily.length) return { verdict: 'not_live', reason: 'No delivery data yet.' };
  const m = raw(daily);
  const shown = totals(daily);
  if (m.spend < t.min_spend) {
    return { verdict: 'learning', reason: `Spend $${shown.spend} is under the $${t.min_spend} decision floor.` };
  }
  const tr = trend(daily);
  if (tr && tr.early_roas >= t.roas && tr.change <= -t.fatigue_drop) {
    return { verdict: 'fatigued', reason: `ROAS fell ${Math.round(-tr.change * 100)}% (${round(tr.early_roas)} to ${round(tr.late_roas)}) from the first half of its run to the second.` };
  }
  const efficient = m.roas >= t.roas && m.cpa !== null && m.cpa <= t.cpa;
  if (efficient && m.thumbstop_rate !== null && m.thumbstop_rate >= t.thumbstop) {
    return { verdict: 'winner', reason: `ROAS ${shown.roas} and CPA $${shown.cpa} beat targets with a ${pct(m.thumbstop_rate)} thumbstop.` };
  }
  if (efficient) {
    return { verdict: 'winner_weak_hook', reason: `Converts at ROAS ${shown.roas}, but only ${pct(m.thumbstop_rate ?? 0)} of viewers stop. Test new hooks on this body.` };
  }
  if (m.roas >= t.roas * 0.75) {
    return { verdict: 'watch', reason: `ROAS ${shown.roas} is close to the ${t.roas} target. Leave it running.` };
  }
  return { verdict: 'loser', reason: `ROAS ${shown.roas ?? 0} after $${shown.spend} spent. Cut it and keep what it taught.` };
}

function pct(x) {
  return `${Math.round(x * 100)}%`;
}

export const nextActions = {
  not_live: 'Produce and launch.',
  learning: 'Let it spend to the decision floor before judging.',
  fatigued: 'Keep the body and brief three fresh hooks on it.',
  winner: 'Brief three iterations. Raise budget only while CPA holds under target.',
  winner_weak_hook: 'Body works, hook does not. Brief three fresh hooks on the same body.',
  watch: 'No change. Check again after another $100.',
  loser: 'Turn off. Log the lesson against its format and angle.',
};

// One row per format, angle or lead. `winners` counts creatives winning now; `fatigued`
// counts ones that won and have since faded, so a table never reads a tired ad as a live win.
export function learnings(creatives, key) {
  const groups = new Map();
  for (const c of creatives) {
    if (!c.daily.length) continue;
    const id = c[key];
    const g = groups.get(id) ?? { key: id, creatives: 0, winners: 0, fatigued: 0, daily: [] };
    g.creatives += 1;
    if (c.verdict.startsWith('winner')) g.winners += 1;
    if (c.verdict === 'fatigued') g.fatigued += 1;
    g.daily.push(...c.daily);
    groups.set(id, g);
  }
  return [...groups.values()]
    .map((g) => ({ g, m: raw(g.daily), shown: totals(g.daily) }))
    .sort((a, b) => (b.m.roas ?? 0) - (a.m.roas ?? 0))
    .map(({ g, shown }) => ({
      key: g.key,
      creatives: g.creatives,
      winners: g.winners,
      fatigued: g.fatigued,
      win_rate: round(g.winners / g.creatives),
      spend: shown.spend,
      roas: shown.roas,
      cpa: shown.cpa,
      thumbstop_rate: shown.thumbstop_rate,
    }));
}
