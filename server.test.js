import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { request } from 'node:http';

let server;
let base;

before(async () => {
  process.env.CREATIVE_STORE = join(await mkdtemp(join(tmpdir(), 'creative-ops-')), 'store.json');
  delete process.env.ANTHROPIC_API_KEY;
  delete process.env.OPENAI_API_KEY;
  const { startServer } = await import('./server.js');
  server = await startServer(0);
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => server.close());

const get = async (path) => {
  const res = await fetch(base + path);
  return { status: res.status, body: await res.json() };
};
const post = async (path, body) => {
  const res = await fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
};

test('health reports offline mode and the seeded log', async () => {
  const { status, body } = await get('/api/health');
  assert.equal(status, 200);
  assert.deepEqual(body, { ok: true, mode: 'offline', creatives: 16 });
});

test('the UI and the sample export are served', async () => {
  const page = await fetch(`${base}/`);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /Creative Ops Engine/);
  assert.equal((await fetch(`${base}/samples/meta-export-sample.csv`)).status, 200);
  assert.equal((await fetch(`${base}/..%2Fpackage.json`)).status, 404);
});

test('a brief can be generated, saved, and exported as a render manifest', async () => {
  const brief = await post('/api/briefs', { format: 'FP', angle: 'PRICE', hook: 1 });
  assert.equal(brief.status, 200);
  const saved = await post('/api/creatives', { spec: { format: 'FP', angle: 'PRICE', hook: 1, lead: 'HANNAH' }, brief: brief.body });
  assert.equal(saved.status, 201);
  assert.equal(saved.body.verdict, 'not_live');
  const manifest = await get(`/api/creatives/${saved.body.id}/manifest`);
  assert.equal(manifest.body.durationInFrames, 40 * 30);
  assert.deepEqual([manifest.body.width, manifest.body.height], [1080, 1350]);
  const frames = manifest.body.inputProps.scenes.reduce((s, x) => s + x.durationInFrames, 0);
  assert.equal(frames, manifest.body.durationInFrames);
});

test('saving the same spec twice bumps the version instead of reusing the ad name', async () => {
  const spec = { format: 'MB', angle: 'ROUTINE', hook: 3, lead: 'DEV' };
  const a = await post('/api/creatives', { spec });
  const b = await post('/api/creatives', { spec });
  assert.match(a.body.meta_name, /_v1$/);
  assert.match(b.body.meta_name, /_v2$/);
});

test('iterations are created once; a second click returns the pending ones', async () => {
  const first = await post('/api/creatives/CR-0001/iterations');
  assert.equal(first.body.created.length, 3);
  assert.ok(first.body.created.every((c) => c.parent_id === 'CR-0001' && c.status === 'briefed'));
  const second = await post('/api/creatives/CR-0001/iterations');
  assert.equal(second.body.created.length, 0);
  assert.equal(second.body.pending.length, 3);
});

test('iterating a loser is a 409 with the reason', async () => {
  const { status, body } = await post('/api/creatives/CR-0006/iterations');
  assert.equal(status, 409);
  assert.match(body.error, /loser/);
});

test('the sample Meta export imports and makes the briefed creative live', async () => {
  const csv = await readFile(new URL('./public/samples/meta-export-sample.csv', import.meta.url), 'utf8');
  const { body } = await post('/api/import', { csv });
  assert.equal(body.matched, 3);
  assert.equal(body.unmatched.length, 2);
  const list = (await get('/api/creatives')).body;
  assert.equal(list.find((c) => c.id === 'CR-0015').status, 'live');
});

test('concurrent writes all land', async () => {
  const spec = { format: 'UGC', angle: 'LABEL', hook: 2, lead: 'ROSA' };
  const results = await Promise.all(Array.from({ length: 5 }, () => post('/api/creatives', { spec })));
  const ids = new Set(results.map((r) => r.body.id));
  assert.equal(ids.size, 5);
  const names = (await get('/api/creatives')).body.filter((c) => c.meta_name.includes('_UGC_LABEL_H2_ROSA_')).map((c) => c.meta_name);
  assert.equal(new Set(names).size, 5);
});

test('bad input gets a 400 or 404 with context', async () => {
  assert.equal((await post('/api/briefs', { format: 'XX', angle: 'SKEPTIC' })).status, 400);
  assert.equal((await post('/api/briefs', '{not json')).status, 400);
  assert.equal((await get('/api/creatives/CR-9999/manifest')).status, 404);
  assert.equal((await get('/api/nope')).status, 404);
  const bad = await post('/api/import', { csv: 'Day,Ad name\n' });
  assert.equal(bad.status, 400);
  assert.match(bad.body.error, /missing columns/);
});

test('a corrupt store file gives a clear error, and reset recovers it', async () => {
  await writeFile(process.env.CREATIVE_STORE, '{broken');
  const broken = await get('/api/creatives');
  assert.equal(broken.status, 500);
  assert.match(broken.body.error, /Could not read the creative log/);
  assert.equal((await post('/api/reset', { confirm: 'reset' })).status, 200);
  assert.equal((await get('/api/health')).body.creatives, 16);
});

test('raw path traversal cannot read files outside public/', async () => {
  const status = await new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port: server.address().port, path: '/../package.json' }, (res) => {
      res.resume();
      resolve(res.statusCode);
    });
    req.on('error', reject);
    req.end();
  });
  assert.equal(status, 404);
});

// Sends a request with exactly the headers given, which fetch does not allow for Host.
function raw(method, path, headers, body = '') {
  return new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port: server.address().port, method, path, headers }, (res) => {
      let text = '';
      res.on('data', (c) => (text += c));
      res.on('end', () => resolve({ status: res.statusCode, body: text ? JSON.parse(text) : null }));
    });
    req.on('error', reject);
    req.end(body);
  });
}

test('reset needs an explicit confirmation', async () => {
  const { status, body } = await post('/api/reset', {});
  assert.equal(status, 400);
  assert.match(body.error, /confirm/);
});

test('state-changing routes need a JSON content type', async () => {
  const res = await fetch(`${base}/api/reset`, { method: 'POST', headers: { 'content-type': 'text/plain' }, body: '{"confirm":"reset"}' });
  assert.equal(res.status, 415);
  const form = await fetch(`${base}/api/creatives`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'a=1' });
  assert.equal(form.status, 415);
});

test('requests from another origin or a foreign Host are refused', async () => {
  const port = server.address().port;
  const json = { 'content-type': 'application/json', host: `127.0.0.1:${port}` };
  assert.equal((await raw('POST', '/api/reset', { ...json, origin: 'https://evil.example' }, '{"confirm":"reset"}')).status, 403);
  assert.equal((await raw('POST', '/api/reset', { ...json, origin: 'http://localhost:9999' }, '{"confirm":"reset"}')).status, 403);
  assert.equal((await raw('GET', '/api/health', { host: `attacker.example:${port}` })).status, 403);
  assert.equal((await raw('POST', '/api/claims', { ...json, origin: `http://localhost:${port}` }, '{"text":"ok"}')).status, 200);
  assert.equal((await raw('GET', '/api/health', { host: `localhost:${port}` })).status, 200);
});

test('saving a brief whose caption makes a disease claim is refused with the reason', async () => {
  const spec = { format: 'UGC', angle: 'SKEPTIC', hook: 2, lead: 'MARA' };
  const brief = (await post('/api/briefs', spec)).body;
  brief.scenes[1].caption = 'Cures hepatitis.';
  const before = (await get('/api/creatives')).body.length;
  const { status, body } = await post('/api/creatives', { spec, brief });
  assert.equal(status, 400);
  assert.match(body.error, /claims check.*scene 2 caption: "Cures"/);
  assert.equal((await get('/api/creatives')).body.length, before);
});

test('saving copy that needs review keeps it, with a warning on the brief', async () => {
  const spec = { format: 'UGC', angle: 'ROUTINE', hook: 3, lead: 'MARA' };
  const brief = (await post('/api/briefs', spec)).body;
  brief.scenes[2].vo = 'It is clinically proven, and it is right on the label.';
  const { status, body } = await post('/api/creatives', { spec, brief });
  assert.equal(status, 201);
  assert.equal(body.brief.claims.verdict, 'review');
  assert.ok(body.brief.warnings.some((w) => /human check.*scene 3 voiceover/.test(w)));
});

test('an edited opening line is saved as the rewritten hook', async () => {
  const spec = { format: 'MB', angle: 'PRICE', hook: 2, lead: 'DEV' };
  const brief = (await post('/api/briefs', spec)).body;
  brief.scenes[0].vo = 'I priced every bottle on my shelf.';
  const { body } = await post('/api/creatives', { spec, brief });
  assert.equal(body.brief.rewritten_hook_line, 'I priced every bottle on my shelf.');
  assert.equal(body.brief.hook_line, 'I did the math on my supplement shelf. One survived.');
});

test('the manifest hands Remotion an inputProps object that carries its own size and length', async () => {
  const { body } = await get('/api/creatives/CR-0001/manifest');
  assert.match(body.render_command, /--props=props\/261201_UGC_SKEPTIC_H2_MARA_30s_9x16_v1\.json$/);
  assert.equal(body.props_file, 'props/261201_UGC_SKEPTIC_H2_MARA_30s_9x16_v1.json');
  const p = body.inputProps;
  assert.deepEqual([p.fps, p.width, p.height, p.durationInFrames], [30, 1080, 1920, 900]);
  assert.equal(p.scenes.at(-1).from + p.scenes.at(-1).durationInFrames, p.durationInFrames);
});

test('iteration children from the API keep the parent\'s words outside the variable they test', async () => {
  await post('/api/reset', { confirm: 'reset' });
  const { body } = await post('/api/creatives/CR-0001/iterations');
  assert.deepEqual(body.skipped, []);
  const parent = (await get('/api/creatives')).body.find((c) => c.id === 'CR-0001');
  const kids = body.created;
  const hook = kids.find((c) => c.iteration_note.test === 'Hook swap');
  const creator = kids.find((c) => c.iteration_note.test === 'Creator swap');
  assert.deepEqual(hook.brief.scenes.slice(1).map((s) => s.vo), parent.brief.scenes.slice(1).map((s) => s.vo));
  assert.deepEqual(creator.brief.scenes.map((s) => s.vo), parent.brief.scenes.map((s) => s.vo));
  assert.deepEqual(hook.iteration_note.variables, ['hook']);
});
