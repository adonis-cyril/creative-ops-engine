// Turns (format, angle, hook, lead) into a full production brief: scenes with VO, captions
// and image/video prompts, a character bible, and a CTA. Same inputs, same brief.
// swapHook and swapLead derive a child brief from a parent and change one thing, so an
// iteration test keeps every other word of the parent, including live-model copy.

import { getFormat, formatLength } from './formats.js';
import { product, angles, characters } from './product.js';
import { checkBriefCopy } from './claims.js';
import { buildName } from './naming.js';
import { hashString, mulberry32, pick } from './prng.js';

export function getAngle(id) {
  const angle = angles[id];
  if (!angle) {
    throw new Error(`Unknown hook angle "${id}". Use one of: ${Object.keys(angles).join(', ')}.`);
  }
  return angle;
}

function getCharacter(id) {
  const character = characters[id];
  if (!character) {
    throw new Error(`Unknown character "${id}". Use one of: ${Object.keys(characters).join(', ')}.`);
  }
  return character;
}

function fill(template, vars) {
  return template.replace(/\{(\w+)\}/g, (whole, key) => (key in vars ? vars[key] : whole));
}

function sentenceCase(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function captionFrom(vo) {
  const first = vo.split(/(?<=[.?!])\s/)[0];
  if (first.length <= 48) return first;
  const cut = first.slice(0, 45);
  return `${cut.slice(0, cut.lastIndexOf(' '))}...`;
}

function castFor(format, lead) {
  const cast = [...format.cast];
  if (lead && lead !== cast[0]) {
    if (!format.leads.includes(lead)) {
      throw new Error(`${lead} cannot front ${format.name}. Allowed leads: ${format.leads.join(', ')}.`);
    }
    cast[0] = lead;
  }
  return cast.map(getCharacter);
}

function visualPrompt(format, shot, cast) {
  const inShot = cast.filter((c) => shot.includes(c.name));
  const people = inShot.map((c) => `${c.name} [${c.token}]: ${c.look}, wearing ${c.wardrobe}`);
  const setting = (inShot[0] ?? cast[0]).setting;
  const negatives = inShot.map((c) => c.negative);
  return [
    `${format.style}.`,
    `${sentenceCase(shot)}.`,
    people.length ? `${people.join('; ')}.` : 'Product only, no people.',
    `Setting: ${setting}.`,
    `${product.brand} ${product.name} bottle, label facing camera when visible.`,
    `Seed ${inShot[0]?.seed ?? cast[0].seed}.`,
    `Negative: ${['no text artifacts', ...negatives].join(', ')}.`,
  ].join(' ');
}

function templateVars(angle, hookIndex, rand) {
  const hooks = angle.hooks;
  return {
    hook: hooks[hookIndex - 1],
    hook2: hooks[hookIndex % hooks.length],
    hook3: hooks[(hookIndex + 1) % hooks.length],
    problem: angle.problem,
    insight: angle.insight,
    challenge: angle.challenge,
    resolution: angle.resolution,
    key_fact: product.key_fact,
    dose: sentenceCase(product.dose),
    price: product.price_per_day,
    offer: sentenceCase(product.offer),
    brand: product.brand,
    product: product.spoken,
    claim: pick(rand, product.approved_claims),
  };
}

export const WORDS_PER_SECOND = 2.5;

export function wordCount(text) {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

// Scenes whose voiceover cannot be spoken in the beat's seconds at WORDS_PER_SECOND.
export function pacingIssues(scenes) {
  return scenes
    .filter((s) => wordCount(s.vo) > s.seconds * WORDS_PER_SECOND)
    .map((s) => `scene ${s.index} (${s.beat}) has ${wordCount(s.vo)} words for ${s.seconds}s, over the ${Math.floor(s.seconds * WORDS_PER_SECOND)}-word limit`);
}

function buildScenes(format, vars, cast) {
  const names = { lead: cast[0].name, co: (cast[1] ?? cast[0]).name };
  let start = 0;
  return format.beats.map((beat, index) => {
    const shot = fill(beat.shot, names);
    const vo = sentenceCase(fill(beat.line, vars));
    const scene = {
      index: index + 1,
      beat: beat.id,
      purpose: beat.purpose,
      start,
      end: start + beat.seconds,
      seconds: beat.seconds,
      shot,
      vo,
      caption: captionFrom(vo),
      visual_prompt: visualPrompt(format, shot, cast),
    };
    start += beat.seconds;
    return scene;
  });
}

export function generateBrief({ format: formatId, angle: angleId, hook = 1, lead, date, version = 1 }) {
  const format = getFormat(formatId);
  const angle = getAngle(angleId);
  const hookIndex = Number(hook);
  if (!Number.isInteger(hookIndex) || hookIndex < 1 || hookIndex > angle.hooks.length) {
    throw new Error(`Hook must be 1 to ${angle.hooks.length} for angle ${angleId}, got "${hook}".`);
  }
  const cast = castFor(format, lead);
  // The lead is left out of the seed on purpose: the same script must come out whoever fronts it.
  const rand = mulberry32(hashString(`${formatId}|${angleId}|${hookIndex}`));
  const vars = templateVars(angle, hookIndex, rand);
  const scenes = buildScenes(format, vars, cast);
  const seconds = formatLength(format);
  const leadId = Object.keys(characters).find((k) => characters[k] === cast[0]);
  const briefDate = date ?? new Date().toISOString().slice(0, 10);
  return withClaims({
    format: format.id,
    format_name: format.name,
    angle: angleId,
    angle_label: angle.label,
    body_angle: angleId,
    hook: hookIndex,
    hook_line: vars.hook,
    hook_variants: angle.hooks,
    lead: leadId,
    seconds,
    ratio: format.ratio,
    style: format.style,
    cast: cast.map(({ token, name, role, look, wardrobe, setting, voice, seed, negative }) => ({ token, name, role, look, wardrobe, setting, voice, seed, negative })),
    scenes,
    cta: { offer: product.offer, url: product.landing_url, disclaimer: product.disclaimer },
    meta_name: buildName({ date: briefDate, format: format.id, angle: angleId, hook: hookIndex, creator: leadId, seconds, ratio: format.ratio, version }),
    source: 'template',
    warnings: [],
  });
}

function withClaims(brief) {
  return { ...brief, claims: checkBriefCopy(brief) };
}

// Hook swap: the parent's brief with only the opening beat's voiceover and caption replaced.
// Every later beat, the cast, the prompts and any live-model copy stay exactly as they were.
// `angle` and `hook` name the new hook; `body_angle` keeps the angle the body was written for.
export function swapHook(parent, { angle: angleId, hook, date }) {
  const fresh = generateBrief({ format: parent.format, angle: angleId, hook, lead: parent.lead, date });
  const scenes = parent.scenes.map((s, i) => (i === 0 ? { ...s, vo: fresh.scenes[0].vo, caption: fresh.scenes[0].caption } : { ...s }));
  const { rewritten_hook_line: _dropped, ...rest } = parent;
  return withClaims({
    ...rest,
    angle: fresh.angle,
    angle_label: fresh.angle_label,
    body_angle: parent.body_angle ?? parent.angle,
    hook: fresh.hook,
    hook_line: fresh.hook_line,
    hook_variants: fresh.hook_variants,
    scenes,
    meta_name: fresh.meta_name,
    warnings: [],
  });
}

// Creator swap: the parent's brief with only the lead replaced: cast, shot text and the
// consistency tokens in every prompt. Every spoken and on-screen word stays the parent's.
export function swapLead(parent, { lead, date }) {
  const fresh = generateBrief({ format: parent.format, angle: parent.angle, hook: parent.hook, lead, date });
  const scenes = parent.scenes.map((s, i) => ({ ...s, shot: fresh.scenes[i].shot, visual_prompt: fresh.scenes[i].visual_prompt }));
  return withClaims({ ...parent, lead: fresh.lead, cast: fresh.cast, scenes, meta_name: fresh.meta_name, warnings: [] });
}
