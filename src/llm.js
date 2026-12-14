// Optional live mode. With ANTHROPIC_API_KEY (or OPENAI_API_KEY plus OPENAI_MODEL) exported
// in the shell that starts the server, a model rewrites the VO and captions inside the
// template's fixed structure. The format still owns beats, timing, cast and prompts.
//
// Output is thrown away, and the template copy kept, when the call fails, the answer was cut
// off or refused, the JSON does not match the beats, a caption is empty or too long, or any
// voiceover or caption fails the claims check. The brief says why in `warnings`. Those
// messages are written here; raw provider error bodies go to the server log only.

import { checkBriefCopy, describeFlags } from './claims.js';
import { pacingIssues, WORDS_PER_SECOND } from './generator.js';

const TIMEOUT_MS = 45000;

export class LiveCopyError extends Error {
  constructor(message, detail = '') {
    super(message);
    this.detail = detail;
  }
}

export function llmMode() {
  if (process.env.ANTHROPIC_API_KEY) return 'anthropic';
  if (process.env.OPENAI_API_KEY && process.env.OPENAI_MODEL) return 'openai';
  return 'offline';
}

function prompt(brief) {
  const beats = brief.scenes.map((s) => ({ beat: s.beat, seconds: s.seconds, max_words: Math.floor(s.seconds * WORDS_PER_SECOND), purpose: s.purpose, draft_vo: s.vo }));
  return [
    `You write voiceover for a ${brief.seconds}-second ${brief.format_name} supplement ad.`,
    `Hook angle: ${brief.angle_label}. Lead: ${brief.cast[0].name}, ${brief.cast[0].role}. Voice: ${brief.cast[0].voice}.`,
    `Rewrite each beat's draft_vo so it sounds like a real person talking. Stay within max_words (${WORDS_PER_SECOND} words per second).`,
    'Allowed benefit wording only: "supports healthy liver function", "supports the body\'s natural detoxification processes", "provides antioxidant support".',
    'Never claim to cure, treat or prevent anything. Never name a disease. Never say "you have" or "are you" about the viewer\'s health.',
    'Return only JSON: {"scenes":[{"vo":"...","caption":"..."}]} with exactly one entry per beat, in order. caption is 1 to 48 characters.',
    JSON.stringify(beats),
  ].join('\n');
}

function statusMessage(provider, status) {
  if (status === 401 || status === 403) return `${provider} rejected the API key (HTTP ${status}). Check the key exported in the server's shell.`;
  if (status === 429) return `${provider} rate limit reached (HTTP 429). Wait a minute and generate again.`;
  if (status >= 500) return `${provider} had a server error (HTTP ${status}). Try again shortly.`;
  return `${provider} refused the request (HTTP ${status}). Details are in the server log.`;
}

async function postJson(provider, url, headers, payload) {
  let res;
  try {
    res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(payload), signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (error) {
    const timedOut = error.name === 'TimeoutError' || error.name === 'AbortError';
    throw new LiveCopyError(timedOut ? `${provider} did not answer within ${TIMEOUT_MS / 1000} seconds.` : `Could not reach ${provider}.`, error.message);
  }
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new LiveCopyError(statusMessage(provider, res.status), `HTTP ${res.status}: ${detail.slice(0, 500)}`);
  }
  try {
    return await res.json();
  } catch (error) {
    throw new LiveCopyError(`${provider} sent a response that is not JSON.`, error.message);
  }
}

async function callAnthropic(text) {
  const body = await postJson('Anthropic', 'https://api.anthropic.com/v1/messages', { 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' }, {
    model: process.env.ANTHROPIC_MODEL ?? 'claude-sonnet-5-5',
    max_tokens: 2000,
    messages: [{ role: 'user', content: text }],
  });
  if (!Array.isArray(body?.content)) throw new LiveCopyError('Anthropic sent a response without content blocks.', JSON.stringify(body).slice(0, 500));
  if (body.stop_reason === 'max_tokens') throw new LiveCopyError('The model ran out of tokens before finishing, so the copy was cut off.');
  if (body.stop_reason === 'refusal') throw new LiveCopyError('The model declined to write this copy.');
  return body.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
}

async function callOpenAI(text) {
  const body = await postJson('OpenAI', 'https://api.openai.com/v1/chat/completions', { authorization: `Bearer ${process.env.OPENAI_API_KEY}` }, {
    model: process.env.OPENAI_MODEL,
    messages: [{ role: 'user', content: text }],
    response_format: { type: 'json_object' },
  });
  const choice = body?.choices?.[0];
  if (!choice?.message) throw new LiveCopyError('OpenAI sent a response without a message.', JSON.stringify(body).slice(0, 500));
  if (choice.finish_reason === 'length') throw new LiveCopyError('The model ran out of tokens before finishing, so the copy was cut off.');
  if (choice.message.refusal || choice.finish_reason === 'content_filter') throw new LiveCopyError('The model declined to write this copy.');
  return typeof choice.message.content === 'string' ? choice.message.content : '';
}

function parseLines(raw, count) {
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start === -1 || end < start) throw new LiveCopyError('The model did not return JSON.');
  let json;
  try {
    json = JSON.parse(raw.slice(start, end + 1));
  } catch (error) {
    throw new LiveCopyError('The model returned malformed JSON.', error.message);
  }
  const lines = json?.scenes;
  const usable = (l) => typeof l?.vo === 'string' && l.vo.trim() && typeof l.caption === 'string' && l.caption.trim() && l.caption.trim().length <= 48;
  if (!Array.isArray(lines) || lines.length !== count || !lines.every(usable)) {
    const good = Array.isArray(lines) ? lines.filter(usable).length : 0;
    throw new LiveCopyError(`The model returned ${good} usable lines for ${count} beats (each needs a voiceover and a 1 to 48 character caption).`);
  }
  return lines;
}

// Applies model output to a brief, or throws a LiveCopyError saying why it was refused.
export function applyRewrite(brief, raw) {
  const lines = parseLines(raw, brief.scenes.length);
  const scenes = brief.scenes.map((s, i) => ({ ...s, vo: lines[i].vo.trim(), caption: lines[i].caption.trim() }));
  const next = { ...brief, scenes };
  if (scenes[0].vo !== brief.scenes[0].vo) next.rewritten_hook_line = scenes[0].vo;
  const claims = checkBriefCopy(next);
  if (claims.verdict === 'block') {
    throw new LiveCopyError(`The model's copy failed the claims check: ${describeFlags(claims.flags.filter((f) => f.severity === 'block'))}.`);
  }
  const warnings = [...brief.warnings];
  if (claims.verdict === 'review') warnings.push(`Needs a human check before it runs: ${describeFlags(claims.flags)}.`);
  for (const issue of pacingIssues(scenes)) warnings.push(`Live copy runs long: ${issue}.`);
  return { ...next, claims, warnings };
}

export async function rewriteWithModel(brief) {
  const mode = llmMode();
  if (mode === 'offline') return brief;
  try {
    const raw = mode === 'anthropic' ? await callAnthropic(prompt(brief)) : await callOpenAI(prompt(brief));
    return { ...applyRewrite(brief, raw), source: mode };
  } catch (error) {
    const known = error instanceof LiveCopyError;
    console.error(`Live ${mode} rewrite failed:`, known ? `${error.message} ${error.detail}` : error);
    const why = known ? error.message : 'Unexpected error, see the server log.';
    return { ...brief, warnings: [...brief.warnings, `Live ${mode} rewrite skipped, template copy kept. ${why}`] };
  }
}
