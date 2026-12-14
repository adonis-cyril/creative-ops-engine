// File-backed creative log. One JSON file, written atomically (temp file, then rename),
// with writes queued so two requests never interleave a read-modify-write.

import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { seedCreatives } from './seed.js';
import { totals, verdict, nextActions } from './metrics.js';

const defaultPath = join(dirname(fileURLToPath(import.meta.url)), '..', 'data', 'store.json');
const storePath = () => process.env.CREATIVE_STORE ?? defaultPath;

let queue = Promise.resolve();

async function load() {
  try {
    return JSON.parse(await readFile(storePath(), 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return save({ creatives: seedCreatives() });
    throw new Error(`Could not read the creative log at ${storePath()}: ${error.message}. Fix or delete the file, then run npm run reset.`);
  }
}

async function save(state) {
  const path = storePath();
  await mkdir(dirname(path), { recursive: true });
  const tmp = `${path}.${randomUUID()}.tmp`;
  await writeFile(tmp, JSON.stringify(state, null, 2));
  await rename(tmp, path);
  return state;
}

// Runs fn(state) under the write queue, saves the state fn changed, returns fn's result.
export function mutate(fn) {
  const run = queue.then(async () => {
    const state = await load();
    const result = await fn(state);
    await save(state);
    return result;
  });
  queue = run.catch(() => {});
  return run;
}

export async function readState() {
  await queue;
  return load();
}

// Writes the seed directly, without reading, so it also recovers a corrupt log file.
export function resetStore() {
  const run = queue.then(() => save({ creatives: seedCreatives() }));
  queue = run.catch(() => {});
  return run;
}

export function withMetrics(creative) {
  const v = verdict(creative.daily);
  return { ...creative, metrics: totals(creative.daily), verdict: v.verdict, reason: v.reason, next_action: nextActions[v.verdict] };
}

export function nextId(creatives) {
  const max = creatives.reduce((m, c) => Math.max(m, Number(c.id.slice(3))), 0);
  return `CR-${String(max + 1).padStart(4, '0')}`;
}
