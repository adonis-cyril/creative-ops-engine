// Local server: static UI from public/ and the JSON API from src/api.js. No dependencies.

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, normalize, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { routes, HttpError } from './src/api.js';
import { llmMode } from './src/llm.js';

const PORT = Number(process.env.PORT ?? 3456);
const HOST = process.env.HOST ?? '127.0.0.1';
const PUBLIC = join(dirname(fileURLToPath(import.meta.url)), 'public');
const MAX_BODY = 2 * 1024 * 1024;
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json' };

function send(res, status, body, type = 'application/json') {
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' });
  res.end(type === 'application/json' ? JSON.stringify(body) : body);
}

async function readBody(req) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw new HttpError(413, `Request body is over ${MAX_BODY / 1024 / 1024} MB.`);
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new HttpError(400, 'Request body is not valid JSON.');
  }
}

async function serveStatic(res, pathname) {
  const file = normalize(join(PUBLIC, pathname === '/' ? 'index.html' : pathname));
  if (!file.startsWith(PUBLIC)) return send(res, 403, { error: 'Forbidden path.' });
  try {
    return send(res, 200, await readFile(file), types[extname(file)] ?? 'application/octet-stream');
  } catch {
    return send(res, 404, { error: `Not found: ${pathname}` });
  }
}

const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]', HOST]);

function parseHost(value) {
  try {
    return new URL(`http://${value}`);
  } catch {
    return null;
  }
}

// The API is for a page served by this same local server. The Host check stops DNS
// rebinding, the Origin check stops other sites posting to it, and requiring a JSON
// content type keeps plain HTML forms (which cannot send one) out.
function guard(req) {
  const host = parseHost(req.headers.host ?? '');
  if (!host || !LOCAL_HOSTS.has(host.hostname)) {
    throw new HttpError(403, `Host "${req.headers.host ?? ''}" is not allowed. Open the app at http://127.0.0.1:${PORT}.`);
  }
  if (req.method === 'GET') return;
  const origin = req.headers.origin;
  if (origin !== undefined) {
    const from = parseHost(origin.replace(/^https?:\/\//, ''));
    if (!from || !LOCAL_HOSTS.has(from.hostname) || from.port !== host.port) {
      throw new HttpError(403, `Request from origin "${origin}" refused. The API only accepts requests from its own page.`);
    }
  }
  const type = (req.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase();
  if (type !== 'application/json') {
    throw new HttpError(415, 'State-changing requests need the header Content-Type: application/json.');
  }
}

async function handle(req, res) {
  const { pathname } = new URL(req.url, 'http://localhost');
  if (!pathname.startsWith('/api/')) return serveStatic(res, pathname);
  guard(req);
  const route = routes.find(([method, re]) => method === req.method && re.test(pathname));
  if (!route) return send(res, 404, { error: `No route for ${req.method} ${pathname}.` });
  const [, re, fn, okStatus = 200] = route;
  const body = req.method === 'POST' ? await readBody(req) : {};
  return send(res, okStatus, await fn(pathname.match(re), body));
}

export function startServer(port = PORT) {
  const server = createServer((req, res) => {
    handle(req, res).catch((error) => {
      const status = error instanceof HttpError ? error.status : 500;
      if (status === 500) console.error(`${req.method} ${req.url} failed:`, error);
      send(res, status, { error: error.message });
    });
  });
  return new Promise((resolve) => server.listen(port, HOST, () => resolve(server)));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const server = await startServer();
  const { port } = server.address();
  console.log(`creative-ops-engine on http://${HOST}:${port} (model mode: ${llmMode()})`);
}
