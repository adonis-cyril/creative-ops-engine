// HTTP handlers. Each returns { status, body } so they test without a socket.

import { formats, formatLength } from './formats.js';
import { product, angles, characters } from './product.js';
import { generateBrief, swapHook, swapLead, pacingIssues } from './generator.js';
import { rewriteWithModel, llmMode } from './llm.js';
import { checkClaims, checkBriefCopy, describeFlags } from './claims.js';
import { buildName } from './naming.js';
import { buildManifest } from './manifest.js';
import { learnings, targets } from './metrics.js';
import { planIterations } from './iterate.js';
import { readMetaExport, applyMetaRows } from './csv.js';
import { readState, mutate, resetStore, withMetrics, nextId } from './store.js';

const today = () => new Date().toISOString().slice(0, 10);

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function findCreative(state, id) {
  const creative = state.creatives.find((c) => c.id === id);
  if (!creative) throw new HttpError(404, `No creative with id ${id}.`);
  return creative;
}

function catalog() {
  return {
    product,
    angles: Object.entries(angles).map(([id, a]) => ({ id, label: a.label, hooks: a.hooks })),
    characters: Object.entries(characters).map(([id, c]) => ({ id, name: c.name, role: c.role, token: c.token })),
    formats: Object.values(formats).map((f) => ({ id: f.id, name: f.name, summary: f.summary, ratio: f.ratio, seconds: formatLength(f), leads: f.leads, beats: f.beats.length })),
  };
}

function uniqueName(creatives, spec, date) {
  const taken = new Set(creatives.map((c) => c.meta_name));
  const seconds = formatLength(formats[spec.format]);
  for (let version = 1; ; version++) {
    const name = buildName({ date, format: spec.format, angle: spec.angle, hook: spec.hook, creator: spec.lead, seconds, ratio: formats[spec.format].ratio, version });
    if (!taken.has(name)) return name;
  }
}

const SOURCES = new Set(['template', 'anthropic', 'openai']);

// Every brief is checked again at save time, voiceover and captions both. Blocked copy is
// refused with the reason; copy that needs a human look is saved with a warning.
function checkedForSave(brief) {
  const claims = checkBriefCopy(brief);
  if (claims.verdict === 'block') {
    throw new HttpError(400, `Not saved: the copy fails the claims check. ${describeFlags(claims.flags.filter((f) => f.severity === 'block'))}. Change the wording and save again.`);
  }
  const warnings = [...(brief.warnings ?? [])];
  if (claims.verdict === 'review') warnings.push(`Saved, but needs a human check before it runs: ${describeFlags(claims.flags)}.`);
  for (const issue of pacingIssues(brief.scenes)) warnings.push(`Copy runs long: ${issue}.`);
  return { ...brief, claims, warnings: [...new Set(warnings)] };
}

// A client may send back the brief it previewed (so live-mode copy is kept). Its words are
// only accepted when the spec matches; structure, timing and prompts always come from the
// server.
function trustedBrief(spec, sent, date) {
  const base = generateBrief({ ...spec, date });
  if (!sent || sent.format !== base.format || sent.angle !== base.angle || sent.hook !== base.hook || sent.lead !== base.lead || sent.scenes?.length !== base.scenes.length) {
    return base;
  }
  const scenes = base.scenes.map((s, i) => {
    const vo = String(sent.scenes[i]?.vo ?? '').trim();
    const caption = String(sent.scenes[i]?.caption ?? '').trim();
    if (!vo || !caption || caption.length > 48) {
      throw new HttpError(400, `Not saved: scene ${s.index} needs a voiceover and a 1 to 48 character caption.`);
    }
    return { ...s, vo, caption };
  });
  const brief = { ...base, scenes, source: SOURCES.has(sent.source) ? sent.source : 'template', warnings: Array.isArray(sent.warnings) ? sent.warnings.map(String) : [] };
  if (scenes[0].vo !== base.scenes[0].vo) brief.rewritten_hook_line = scenes[0].vo;
  return brief;
}

// `derived` is a brief the server already built (an iteration) and is saved as it is.
function addCreative(state, { spec, brief, derived, made_by, parent_id = null, iteration_note = null }) {
  const date = today();
  const finalBrief = checkedForSave(derived ?? trustedBrief(spec, brief, date));
  const meta_name = uniqueName(state.creatives, { format: finalBrief.format, angle: finalBrief.angle, hook: finalBrief.hook, lead: finalBrief.lead }, date);
  const creative = {
    id: nextId(state.creatives),
    meta_name,
    format: finalBrief.format,
    angle: finalBrief.angle,
    hook: finalBrief.hook,
    lead: finalBrief.lead,
    made_by: made_by || 'agent:brief-generator',
    status: 'briefed',
    parent_id,
    iteration_note,
    created_at: date,
    brief: { ...finalBrief, meta_name },
    daily: [],
  };
  state.creatives.push(creative);
  return creative;
}

function iterationBrief(parent, plan, date) {
  if (plan.derive === 'hook') return swapHook(parent.brief, { angle: plan.spec.angle, hook: plan.spec.hook, date });
  if (plan.derive === 'lead') return swapLead(parent.brief, { lead: plan.spec.lead, date });
  return generateBrief({ ...plan.spec, date });
}

async function createIterations(id) {
  return mutate((state) => {
    const parent = withMetrics(findCreative(state, id));
    const pending = state.creatives.filter((c) => c.parent_id === id && c.status === 'briefed');
    if (pending.length) return { created: [], pending: pending.map(withMetrics), skipped: [] };
    const all = state.creatives.map(withMetrics);
    let planned;
    try {
      planned = planIterations(parent, all);
    } catch (error) {
      throw new HttpError(409, error.message);
    }
    const created = planned.plans.map((p) => addCreative(state, {
      derived: iterationBrief(parent, p, today()),
      made_by: 'agent:iteration-engine',
      parent_id: id,
      iteration_note: { test: p.test, variables: p.variables, kept: p.kept, changed: p.changed, hypothesis: p.hypothesis },
    }));
    return { created: created.map(withMetrics), pending: [], skipped: planned.skipped };
  });
}

function wrapSpecError(fn) {
  try {
    return fn();
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(400, error.message);
  }
}

export const routes = [
  ['GET', /^\/api\/health$/, async () => ({ ok: true, mode: llmMode(), creatives: (await readState()).creatives.length })],
  ['GET', /^\/api\/catalog$/, async () => catalog()],
  ['POST', /^\/api\/briefs$/, async (_m, body) => rewriteWithModel(wrapSpecError(() => generateBrief({ ...body, date: today() })))],
  ['POST', /^\/api\/claims$/, async (_m, body) => checkClaims(String(body.text ?? ''))],
  ['GET', /^\/api\/creatives$/, async () => (await readState()).creatives.map(withMetrics)],
  ['POST', /^\/api\/creatives$/, async (_m, body) => mutate((state) => withMetrics(wrapSpecError(() => addCreative(state, { spec: body.spec ?? {}, brief: body.brief, made_by: body.made_by })))), 201],
  ['GET', /^\/api\/creatives\/(CR-\d{4})\/manifest$/, async (m) => buildManifest(findCreative(await readState(), m[1]))],
  ['POST', /^\/api\/creatives\/(CR-\d{4})\/iterations$/, async (m) => createIterations(m[1])],
  ['GET', /^\/api\/learnings$/, async () => {
    const all = (await readState()).creatives.map(withMetrics);
    return { targets, by_format: learnings(all, 'format'), by_angle: learnings(all, 'angle'), by_lead: learnings(all, 'lead') };
  }],
  ['POST', /^\/api\/import$/, async (_m, body) => {
    const rows = wrapSpecError(() => readMetaExport(String(body.csv ?? '')));
    return mutate((state) => applyMetaRows(state.creatives, rows));
  }],
  ['POST', /^\/api\/reset$/, async (_m, body) => {
    if (body.confirm !== 'reset') throw new HttpError(400, 'Reset replaces the whole log with demo data. Send {"confirm":"reset"} to do it.');
    await resetStore();
    return { ok: true };
  }],
];
