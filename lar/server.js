'use strict';
// Sculpo as a Lar (docs/DOMUS.md): 3D scenes as data, drawn on the viewer's GPU.
// ../src = the engine and ../site = the public pages (no Domus in them), lib/pipeline.js = the agents that write a scene.
// Pages: the lab (/), one scene (?id=<id>, &embed=1 for only the picture). Hosts load /lar/sculpo/element.js.
// Published, visitors get only the public pages (/site/): x-public in lar.json lists what they can reach.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const lar = require('../lar.json');
const { createStore } = require('./lib/store');
const { createMakes } = require('./lib/makes');
const { createShelf } = require('./lib/shelf');
const { answerMcp, homeOf } = require('./lib/mcp');
const { createVisits } = require('./lib/visits');
const { briefOf, wayOf, createAsk, createHandlers, listen, post } = require('./lib/tools');

const { PORT, BOX_URL, PKG_TOKEN, HOME } = process.env;
const ROOT = path.join(__dirname, '..');
const BODY_MAX = 256 * 1024;
const box = { url: String(BOX_URL), token: String(PKG_TOKEN), name: lar.name };
const home = HOME || path.join(ROOT, 'data');
const store = createStore(home);
const makes = createMakes({ store, shelf: createShelf(home), ask: createAsk(box) });
const visits = createVisits(home);
const handlers = createHandlers({ box, store, makes });
const ready = { tools: false }; // set once the tool stream is open (healthz)
/** @type {Record<string, string>} */
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.css': 'text/css; charset=utf-8', '.jpg': 'image/jpeg', '.md': 'text/plain; charset=utf-8' };
const CARD = '/site/pictures/card.jpg'; // the picture of a shared link; it needs the full address, which only the server knows
const THEME = '<link rel="stylesheet" href="/lar/theme/theme.css"><script src="/lar/theme/live.js"></script></head>'; // x-uses theme: the public pages follow the box too

/**
 * @param {http.ServerResponse} response
 * @param {number} status
 * @param {unknown} body
 * @returns {void}
 */
const send = (response, status, body) => { response.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(body)); };

/**
 * The file behind a path: the lab from web/, the rest from known folders of the repository. Only plain names, so nothing else can be reached.
 * @param {string} pathname
 * @returns {string | null}
 */
function fileFor(pathname) {
  if (pathname === '/' || pathname === '/index.html') return path.join(__dirname, 'web', 'index.html');
  if (pathname === '/icon.svg') return path.join(ROOT, 'icon.svg');
  if (pathname === '/site/') return path.join(ROOT, 'site', 'index.html');
  const [, folder, name] = /^\/((?:src|examples|docs|site|site\/pictures)\/)?([A-Za-z0-9-]+\.(?:js|json|css|jpg|md|html))$/.exec(pathname) ?? [];
  const file = name ? path.join(...(folder ? [ROOT, folder] : [__dirname, 'web']), name) : '';
  return file && fs.existsSync(file) ? file : null;
}

/**
 * @param {http.IncomingMessage} request
 * @returns {Promise<Record<string, unknown>>}
 */
async function readBody(request) {
  const chunks = [];
  for await (const chunk of request) {
    chunks.push(chunk);
    if (chunks.reduce((sum, one) => sum + one.length, 0) > BODY_MAX) throw new Error('body too large');
  }
  const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
  return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
}

/**
 * Follow a scene while it is being made: one event per change, the last one when it is ready or failed.
 * @param {string} id
 * @param {http.ServerResponse} response
 * @returns {void}
 */
function follow(id, response) {
  const saved = store.get(id);
  if (!saved) { send(response, 404, { error: 'no such scene' }); return; }
  response.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' });
  const write = (/** @type {import('./lib/store').Saved} */ now) => { response.write(`data: ${JSON.stringify(now)}\n\n`); if (now.state !== 'building') response.end(); };
  if (saved.state === 'building') response.on('close', makes.watch(id, write));
  write(saved);
}

/**
 * The part of the API that is about one saved scene.
 * @param {http.IncomingMessage} request
 * @param {http.ServerResponse} response
 * @param {{id: string, live: boolean}} wanted
 * @returns {void}
 */
function routeScene(request, response, { id, live }) {
  const saved = store.get(id);
  if (!saved) send(response, 404, { error: 'no such scene' });
  else if (request.method === 'GET' && live) follow(id, response);
  else if (request.method === 'GET') send(response, 200, saved);
  else if (request.method === 'DELETE' && !live) { store.remove(id); send(response, 200, { ok: true }); } else send(response, 405, { error: 'not allowed' });
}

/**
 * The public MCP server at /mcp (lib/mcp.js).
 * @param {http.IncomingMessage} request
 * @param {http.ServerResponse} response
 * @returns {Promise<void>}
 */
async function routeMcp(request, response) {
  if (request.method !== 'POST') { response.writeHead(405, { allow: 'POST', 'content-type': 'text/plain; charset=utf-8' }).end('This address is for AI apps. Add it to yours as a remote MCP server.'); return; }
  const { status, body } = answerMcp(await readBody(request), { home: homeOf(request.headers), visits, asked: request.headers['mcp-protocol-version']?.toString() });
  if (body) send(response, status, body); else response.writeHead(status).end();
}

/**
 * @param {http.IncomingMessage} request
 * @param {http.ServerResponse} response
 * @returns {Promise<void>}
 */
async function route(request, response) {
  const { pathname } = new URL(request.url || '/', 'http://lar');
  const key = `${request.method} ${pathname}`;
  if (key === 'GET /healthz') { response.writeHead(ready.tools ? 200 : 503).end(ready.tools ? 'ok' : 'starting'); return; }
  if (key === 'GET /api/scenes') { send(response, 200, { scenes: store.list().map(({ id, title, at, state }) => ({ id, title, at, state })) }); return; }
  if (key === 'GET /api/examples') { send(response, 200, { examples: fs.readdirSync(path.join(ROOT, 'examples')).map((name) => path.basename(name, '.json')) }); return; }
  if (key === 'POST /api/make') { const { brief, way } = await readBody(request); send(response, 202, { id: makes.start(briefOf(brief), wayOf(way)).id }); return; }
  if (key === 'POST /api/show') { send(response, 200, handlers[`${lar.name}.show`](await readBody(request))); return; }
  if (pathname === '/mcp') { await routeMcp(request, response); return; }
  if (/^\/(api\/visits|visitors)/.test(pathname) && !request.headers['x-user']) { send(response, 404, { error: 'not found' }); return; } // only for people of the box, whatever x-public says
  if (key === 'GET /api/visits') { send(response, 200, visits.read()); return; }
  const [, seen] = /^GET \/api\/visits\/([0-9a-f]{16})$/.exec(key) ?? [];
  if (seen) { const found = visits.find(seen); send(response, found ? 200 : 404, found ?? { error: 'no such scene' }); return; }
  const [, id, live] = /^\/api\/scenes\/([0-9a-f]{16})(\/live)?$/.exec(pathname) ?? [];
  if (id) { routeScene(request, response, { id, live: Boolean(live) }); return; }
  if (key === 'GET /' && !request.headers['x-user']) { response.writeHead(302, { location: 'site/', 'cache-control': 'no-store' }).end(); return; } // the core sets x-user; without it this is a visitor of the published address
  const file = request.method === 'GET' ? fileFor(pathname) : null;
  if (!file) { send(response, 404, { error: 'not found' }); return; }
  response.writeHead(200, { 'content-type': TYPES[path.extname(file)], 'cache-control': 'no-cache', ...(/^\/(src|site)\//.test(pathname) ? { 'access-control-allow-origin': '*' } : {}) }).end(/^\/site\/([a-z]+\.html)?$/.test(pathname) ? fs.readFileSync(file, 'utf8').replace('</head>', () => `<meta property="og:image" content="${homeOf(request.headers)}${CARD}">${THEME}`) : fs.readFileSync(file));
}

const server = http.createServer((request, response) => {
  route(request, response).catch((problem) => { if (!response.headersSent) send(response, 400, { error: String(problem?.message || problem) }); });
});
server.listen(Number(PORT), '127.0.0.1', () => {
  post(box, '/_box/register', { name: lar.name, version: lar.version, provides: lar.provides, routes: ['/'] })
    .then((response) => { if (!response.ok) throw new Error(`register: HTTP ${response.status}`); listen(box, handlers, () => { ready.tools = true; }); })
    .catch((problem) => { console.error(problem.message); process.exit(1); });
});
process.on('SIGTERM', () => { server.close(() => process.exit(0)); server.closeAllConnections(); });
