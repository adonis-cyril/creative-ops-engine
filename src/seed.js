// Demo log: 16 creatives across all six formats with 14 days of delivery data
// (1 to 14 December 2026). Numbers are generated, not real. Each profile is set so every
// verdict shows up at least once.

import { generateBrief } from './generator.js';
import { mulberry32 } from './prng.js';

const AOV = 58;
const CPM = 14;
const LAST_DAY = '2026-12-14';

const profiles = [
  { format: 'UGC', angle: 'SKEPTIC', hook: 2, lead: 'MARA', by: 'editor:Lia', days: 14, spend: 160, roas: 2.6, decay: 0.95, thumb: 0.31, hold: 0.42 },
  { format: 'MD', angle: 'ROUTINE', hook: 1, lead: 'MARA', by: 'agent:brief-generator', days: 14, spend: 140, roas: 3.1, decay: 0.35, thumb: 0.29, hold: 0.38 },
  { format: 'AX', angle: 'INGREDIENT', hook: 1, lead: 'SPRIG', by: 'agent:brief-generator', days: 12, spend: 90, roas: 2.25, decay: 0.95, thumb: 0.18, hold: 0.51 },
  { format: 'VSL', angle: 'LABEL', hook: 1, lead: 'DEV', by: 'editor:Jay', days: 13, spend: 110, roas: 1.5, decay: 0.95, thumb: 0.24, hold: 0.22 },
  { format: 'FP', angle: 'INGREDIENT', hook: 2, lead: 'HANNAH', by: 'editor:Jay', days: 11, spend: 95, roas: 2.15, decay: 0.95, thumb: 0.27, hold: 0.35 },
  { format: 'MB', angle: 'LABEL', hook: 1, lead: 'DEV', by: 'agent:brief-generator', days: 9, spend: 60, roas: 0.7, decay: 1, thumb: 0.21, hold: 0.19 },
  { format: 'UGC', angle: 'PRICE', hook: 3, lead: 'MARA', by: 'editor:Lia', days: 10, spend: 75, roas: 1.45, decay: 1, thumb: 0.26, hold: 0.31 },
  { format: 'UGC', angle: 'SOCIAL', hook: 1, lead: 'ROSA', by: 'editor:Lia', days: 8, spend: 70, roas: 0.85, decay: 1, thumb: 0.23, hold: 0.28 },
  { format: 'MD', angle: 'SKEPTIC', hook: 1, lead: 'DEV', by: 'agent:brief-generator', days: 10, spend: 130, roas: 2.45, decay: 0.95, thumb: 0.34, hold: 0.4 },
  { format: 'AX', angle: 'ROUTINE', hook: 2, lead: 'SPRIG', by: 'agent:brief-generator', days: 3, spend: 25, roas: 1.9, decay: 1, thumb: 0.2, hold: 0.47 },
  { format: 'VSL', angle: 'SKEPTIC', hook: 3, lead: 'DEV', by: 'editor:Jay', days: 14, spend: 120, roas: 2.9, decay: 0.3, thumb: 0.28, hold: 0.25 },
  { format: 'MB', angle: 'INGREDIENT', hook: 2, lead: 'MARA', by: 'agent:brief-generator', days: 8, spend: 65, roas: 1.0, decay: 1, thumb: 0.22, hold: 0.24 },
  { format: 'UGC', angle: 'INGREDIENT', hook: 1, lead: 'DEV', by: 'editor:Lia', days: 9, spend: 85, roas: 1.6, decay: 1, thumb: 0.25, hold: 0.3 },
  { format: 'FP', angle: 'LABEL', hook: 1, lead: 'HANNAH', by: 'editor:Jay', days: 2, spend: 35, roas: 2.0, decay: 1, thumb: 0.24, hold: 0.33 },
  { format: 'UGC', angle: 'ROUTINE', hook: 1, lead: 'MARA', by: 'editor:Lia', days: 0 },
  { format: 'MD', angle: 'SOCIAL', hook: 2, lead: 'MARA', by: 'agent:brief-generator', days: 0 },
];

function addDays(date, n) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function dailyRows(p, rand) {
  const start = addDays(LAST_DAY, -(p.days - 1));
  const rows = [];
  for (let i = 0; i < p.days; i++) {
    const fade = p.days > 1 ? 1 - (1 - p.decay) * (i / (p.days - 1)) : 1;
    const spend = Math.round(p.spend * (0.85 + 0.3 * rand()) * 100) / 100;
    const purchases = Math.round((spend * p.roas * fade * (0.85 + 0.3 * rand())) / AOV);
    const impressions = Math.round((spend / CPM) * 1000);
    const plays3s = Math.round(impressions * p.thumb * (0.9 + 0.2 * rand()));
    rows.push({
      date: addDays(start, i),
      spend,
      revenue: purchases * AOV,
      purchases,
      impressions,
      plays3s,
      thruplays: Math.round(plays3s * p.hold),
    });
  }
  return rows;
}

export function seedCreatives() {
  const rand = mulberry32(20261214);
  return profiles.map((p, i) => {
    const launch = p.days ? addDays(LAST_DAY, -(p.days - 1)) : LAST_DAY;
    const brief = generateBrief({ format: p.format, angle: p.angle, hook: p.hook, lead: p.lead, date: launch });
    return {
      id: `CR-${String(i + 1).padStart(4, '0')}`,
      meta_name: brief.meta_name,
      format: p.format,
      angle: p.angle,
      hook: p.hook,
      lead: p.lead,
      made_by: p.by,
      status: p.days ? 'live' : 'briefed',
      parent_id: null,
      iteration_note: null,
      created_at: launch,
      brief,
      daily: p.days ? dailyRows(p, rand) : [],
    };
  });
}
