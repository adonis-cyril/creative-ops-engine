import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { applyRewrite, rewriteWithModel } from './llm.js';
import { generateBrief } from './generator.js';

const brief = generateBrief({ format: 'MB', angle: 'LABEL', hook: 1, date: '2026-12-14' });
const scenesJson = (vo, caption = 'Short caption') => JSON.stringify({ scenes: brief.scenes.map(() => ({ vo, caption })) });
const SECRET = 'sk-provider-internal-trace-7731';

const realFetch = globalThis.fetch;
const realError = console.error;
let calls;
let logged;

// Replaces fetch with one canned HTTP response and records the request.
function respond(status, body) {
  globalThis.fetch = async (url, init) => {
    calls.push({ url, init });
    const text = typeof body === 'string' ? body : JSON.stringify(body);
    return new Response(text, { status, headers: { 'content-type': 'application/json' } });
  };
}

const anthropicOk = (text, stop_reason = 'end_turn') => ({ content: [{ type: 'text', text }], stop_reason });

beforeEach(() => {
  calls = [];
  logged = [];
  console.error = (...args) => logged.push(args.join(' '));
  process.env.ANTHROPIC_API_KEY = 'test-key';
  delete process.env.OPENAI_API_KEY;
  delete process.env.OPENAI_MODEL;
});

afterEach(() => {
  globalThis.fetch = realFetch;
  console.error = realError;
  delete process.env.ANTHROPIC_API_KEY;
  delete process.env.OPENAI_API_KEY;
  delete process.env.OPENAI_MODEL;
});

test('a valid rewrite replaces VO and captions but keeps timing and prompts', () => {
  const out = applyRewrite(brief, `Here you go:\n${scenesJson('It supports healthy liver function.')}`);
  assert.equal(out.scenes[0].vo, 'It supports healthy liver function.');
  assert.equal(out.scenes[0].visual_prompt, brief.scenes[0].visual_prompt);
  assert.equal(out.scenes[1].start, brief.scenes[1].start);
});

test('a rewritten opening line is recorded so results stay tied to what was said', () => {
  const out = applyRewrite(brief, scenesJson('It supports healthy liver function.'));
  assert.equal(out.rewritten_hook_line, 'It supports healthy liver function.');
  assert.equal(out.hook_line, brief.hook_line);
  const same = applyRewrite(brief, JSON.stringify({ scenes: brief.scenes.map((s) => ({ vo: s.vo, caption: s.caption })) }));
  assert.equal(same.rewritten_hook_line, undefined);
});

test('a rewrite with the wrong number of lines is refused', () => {
  assert.throws(() => applyRewrite(brief, JSON.stringify({ scenes: [{ vo: 'x', caption: 'y' }] })), /1 usable lines for 4 beats/);
});

test('empty or over-long captions are refused', () => {
  assert.throws(() => applyRewrite(brief, scenesJson('It supports healthy liver function.', '   ')), /0 usable lines for 4 beats/);
  assert.throws(() => applyRewrite(brief, scenesJson('It supports healthy liver function.', 'x'.repeat(49))), /0 usable lines/);
});

test('a disease claim in the voiceover is refused', () => {
  assert.throws(() => applyRewrite(brief, scenesJson('This cures hepatitis.')), /failed the claims check/);
});

test('a disease claim hidden in a caption is refused', () => {
  const raw = JSON.stringify({ scenes: brief.scenes.map((s, i) => ({ vo: 'It provides antioxidant support.', caption: i === 2 ? 'Cures hepatitis.' : 'Short caption' })) });
  assert.throws(() => applyRewrite(brief, raw), /scene 3 caption: "Cures"/);
});

test('copy that needs review is kept with a warning that names the field', () => {
  const out = applyRewrite(brief, scenesJson('It is clinically proven to help.'));
  assert.equal(out.claims.verdict, 'review');
  assert.ok(out.warnings.some((w) => /human check.*scene 1 voiceover/.test(w)));
});

test('with no API key the brief comes back unchanged and nothing is called', async () => {
  delete process.env.ANTHROPIC_API_KEY;
  respond(200, {});
  assert.deepEqual(await rewriteWithModel(brief), brief);
  assert.equal(calls.length, 0);
});

test('live success: Anthropic copy is applied and the request carries the key and model', async () => {
  respond(200, anthropicOk(scenesJson('It supports healthy liver function.')));
  const out = await rewriteWithModel(brief);
  assert.equal(out.source, 'anthropic');
  assert.equal(out.scenes[1].vo, 'It supports healthy liver function.');
  assert.equal(calls[0].url, 'https://api.anthropic.com/v1/messages');
  assert.equal(calls[0].init.headers['x-api-key'], 'test-key');
  assert.equal(JSON.parse(calls[0].init.body).model, 'claude-sonnet-5-5');
});

test('live auth failure keeps the template and never shows the provider body', async () => {
  respond(401, { error: { type: 'authentication_error', message: `invalid x-api-key ${SECRET}` } });
  const out = await rewriteWithModel(brief);
  assert.deepEqual(out.scenes, brief.scenes);
  assert.match(out.warnings.at(-1), /rejected the API key \(HTTP 401\)/);
  assert.ok(!JSON.stringify(out).includes(SECRET));
  assert.ok(logged.some((l) => l.includes(SECRET)), 'raw body goes to the server log');
});

test('live rate limit says to wait', async () => {
  respond(429, { error: { message: SECRET } });
  const out = await rewriteWithModel(brief);
  assert.match(out.warnings.at(-1), /rate limit reached \(HTTP 429\)/);
  assert.ok(!JSON.stringify(out).includes(SECRET));
});

test('live truncation (max_tokens) is refused even when the cut-off text parses', async () => {
  respond(200, anthropicOk(scenesJson('It supports healthy liver function.'), 'max_tokens'));
  const out = await rewriteWithModel(brief);
  assert.deepEqual(out.scenes, brief.scenes);
  assert.match(out.warnings.at(-1), /ran out of tokens/);
});

test('live refusal is reported as a refusal', async () => {
  respond(200, anthropicOk('', 'refusal'));
  const out = await rewriteWithModel(brief);
  assert.match(out.warnings.at(-1), /declined to write this copy/);
});

test('live malformed output: no JSON, broken JSON, missing content', async () => {
  respond(200, anthropicOk('Sure, here are some ideas for your ad.'));
  assert.match((await rewriteWithModel(brief)).warnings.at(-1), /did not return JSON/);
  respond(200, anthropicOk('{"scenes": [ {"vo": "x", '));
  assert.match((await rewriteWithModel(brief)).warnings.at(-1), /(malformed JSON|did not return JSON)/);
  respond(200, { id: 'msg_1', type: 'message' });
  assert.match((await rewriteWithModel(brief)).warnings.at(-1), /without content blocks/);
  respond(200, 'not json at all');
  assert.match((await rewriteWithModel(brief)).warnings.at(-1), /not JSON/);
});

test('live OpenAI: success, length cut-off and refusal', async () => {
  delete process.env.ANTHROPIC_API_KEY;
  process.env.OPENAI_API_KEY = 'test-openai';
  process.env.OPENAI_MODEL = 'test-model';
  const choice = (content, finish_reason = 'stop', refusal = null) => ({ choices: [{ finish_reason, message: { content, refusal } }] });
  respond(200, choice(scenesJson('It provides antioxidant support.')));
  assert.equal((await rewriteWithModel(brief)).source, 'openai');
  respond(200, choice(scenesJson('It provides antioxidant support.'), 'length'));
  assert.match((await rewriteWithModel(brief)).warnings.at(-1), /ran out of tokens/);
  respond(200, choice(null, 'stop', 'I cannot help with that.'));
  assert.match((await rewriteWithModel(brief)).warnings.at(-1), /declined/);
});

test('a network failure is reported without the low-level error text', async () => {
  globalThis.fetch = async () => {
    throw new TypeError(`fetch failed ${SECRET}`);
  };
  const out = await rewriteWithModel(brief);
  assert.match(out.warnings.at(-1), /Could not reach Anthropic/);
  assert.ok(!JSON.stringify(out).includes(SECRET));
});
