'use strict';
// The sculpo Lar in a real box: pages, tools, saved scenes, and a scene made with a scripted gateway.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { boot, req, CORE } = require('./box');

const SCULPO = path.join(__dirname, '..', '..');
const NEEDS = { skip: CORE ? false : 'set DOMUS_CORE to a copy of the Domus core' };
const HERE = { host: 'boot.localhost' };
const SCENE = { materials: { red: { color: '#cc3322' } }, parts: { ball: [{ shape: 'ball', size: 0.5, at: [0, 0.5, 0], material: 'red' }] }, things: [{ id: 'ball', part: 'ball' }] };
const PLAN = { title: 'Red ball', materials: SCENE.materials, parts: [{ name: 'ball', size: [1, 1, 1], what: 'a ball' }], staging: 'It lies there.' };

/**
 * A gateway that plays planner, builder and director.
 * @param {import('node:test').TestContext} t
 * @returns {Promise<string>} its address
 */
async function gateway(t) {
  const server = http.createServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const system = String(JSON.parse(Buffer.concat(chunks).toString() || '{}').messages?.[0]?.content);
    const reply = system.startsWith('You plan') ? PLAN : system.startsWith('You build') ? SCENE.parts.ball : { things: SCENE.things };
    response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: JSON.stringify(reply) } }], usage: { total_tokens: 7 } }));
  });
  await new Promise((resolve) => { server.listen(0, '127.0.0.1', () => resolve(undefined)); });
  t.after(() => server.close());
  const address = server.address();
  return `http://127.0.0.1:${typeof address === 'object' ? address?.port : 0}`;
}

test('pages, tools and saved scenes', NEEDS, async (t) => {
  const { app, port, token } = await boot(t);
  const lar = await app.supervisor.start(SCULPO);
  const page = await req(port, 'GET', '/lar/sculpo/', HERE);
  assert.equal(page.status, 200);
  assert.ok(page.body.indexOf('theme.css') < page.body.indexOf('/lar/theme/live.js'));
  assert.equal((await req(port, 'GET', '/lar/sculpo/src/renderer.js', HERE)).status, 200);
  assert.equal((await req(port, 'GET', '/lar/sculpo/examples/robot.json', HERE)).status, 200);
  const direct = (/** @type {string} */ route) => req(lar.port, 'GET', route).then(({ status }) => status);
  assert.deepEqual(await Promise.all(['/lar.json', '/server.js', '/package.json', '/lar/server.js', '/site/../package.json', '/api/scenes/nope'].map(direct)), [404, 404, 404, 404, 404, 404]);
  assert.deepEqual(await Promise.all(['/visitors.html', '/api/visits'].map(direct)), [404, 404], 'visitors never see the page about visitors');
  assert.equal((await req(port, 'GET', '/lar/sculpo/visitors.html', HERE)).status, 200);
  const site = await req(port, 'GET', '/lar/sculpo/site/', HERE);
  assert.ok(site.body.indexOf('site.css') < site.body.indexOf('/lar/theme/theme.css') && site.body.indexOf('/lar/theme/theme.css') < site.body.indexOf('/lar/theme/live.js'));
  assert.equal((await req(port, 'GET', '/lar/sculpo/site/pictures/octopus.jpg', HERE)).status, 200);
  assert.match(site.body, /property="og:image" content="https?:\/\/[^"]+\/site\/pictures\/card\.jpg"/);
  assert.equal(await direct('/'), 302, 'a visitor without a user goes to the public pages');
  assert.deepEqual(await Promise.all(['/site/docs.html', '/docs/LANGUAGE.md', '/site/site.css', '/icon.svg'].map(direct)), [200, 200, 200, 200]);

  const tool = (/** @type {string} */ name, /** @type {Record<string, unknown>} */ body) => req(port, 'POST', `/_box/tools/sculpo.${name}`, { token, body: { ...body, reason: 'test' } });
  assert.match((await tool('guide', {})).json.text, /"capsule"/);
  assert.equal((await tool('check', { scene: { parts: { a: [{ shape: 'blob' }] } } })).json.ok, false);
  assert.match((await tool('show', { scene: { things: [{ id: 'a', part: 'b' }] } })).body, /things\[0\]\.part/);
  const shown = await tool('show', { scene: SCENE, title: 'Ball' });
  assert.equal(shown.status, 200, shown.body);
  const saved = await req(port, 'GET', `/lar/sculpo/api/scenes/${shown.json.id}`, HERE);
  assert.deepEqual([saved.json.title, saved.json.state, saved.json.scene], ['Ball', 'ready', SCENE]);
  assert.equal((await req(port, 'DELETE', `/lar/sculpo/api/scenes/${shown.json.id}`, HERE)).status, 200);
  assert.equal((await req(port, 'GET', `/lar/sculpo/api/scenes/${shown.json.id}`, HERE)).status, 404);
});

test('sculpo.make answers at once and the scene is ready after its agents', NEEDS, async (t) => {
  const address = await gateway(t);
  const { app, port, token } = await boot(t);
  process.env.GATEWAY_URL = `${address}/v1/chat/completions`;
  t.after(() => { delete process.env.GATEWAY_URL; });
  await app.supervisor.start(SCULPO);
  assert.match((await req(port, 'POST', '/_box/tools/sculpo.make', { token, body: { brief: 'a red ball', way: 'magic', reason: 'test' } })).body, /way/);
  const byRun = await req(port, 'POST', '/lar/sculpo/api/make', { ...HERE, body: { brief: 'a red ball', way: 'run' } });
  assert.equal(byRun.status, 202, byRun.body);
  assert.match((await req(port, 'GET', `/lar/sculpo/api/scenes/${byRun.json.id}/live`, HERE)).body, /"state":"ready"/);
  const made = await req(port, 'POST', '/_box/tools/sculpo.make', { token, body: { brief: 'a red ball', reason: 'test' } });
  assert.equal(made.json?.state, 'building', made.body);
  const live = await req(port, 'GET', `/lar/sculpo/api/scenes/${made.json.id}/live`, HERE); // ends when the scene is ready
  const events = live.body.split('\n\n').filter(Boolean).map((text) => JSON.parse(text.slice(6)));
  const last = events[events.length - 1];
  assert.equal(last.state, 'ready', JSON.stringify(last));
  assert.deepEqual([last.scene.materials, last.scene.things, last.scene.parts.ball[0].shape], [SCENE.materials, SCENE.things, 'ball']);
  const status = await req(port, 'POST', '/_box/tools/sculpo.status', { token, body: { id: made.json.id, reason: 'test' } });
  assert.deepEqual(status.json.steps.map((/** @type {{role: string, tokens: number}} */ step) => [step.role, step.tokens]), [['planner', 7], ['director', 7], ['builder', 7]]);
});

test('the manifest asks only for the model, and shows strangers only the public pages and the MCP server', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(SCULPO, 'lar.json'), 'utf8'));
  assert.deepEqual(manifest.permissions, ['llm']);
  assert.ok(manifest['x-public'].every((/** @type {string} */ route) => ['/', '/mcp', 'POST /mcp'].includes(route) || /^\/(icon\.svg|(site|src|examples|docs)\/\*?)$/.test(route)));
});
