'use strict';
// The public MCP server without a box: what an AI app asks, and what it gets.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { inflateRawSync } = require('node:zlib');
const { answerMcp, homeOf, PAGE } = require('../lib/mcp');
const { createVisits, kindOf } = require('../lib/visits');

const HOME = 'https://sculpo--demo.example';
const FOLDER = fs.mkdtempSync(path.join(os.tmpdir(), 'sculpo-visits-'));
test.after(() => fs.rmSync(FOLDER, { recursive: true, force: true }));
const HERE = { home: HOME, visits: createVisits(FOLDER) };
const SCENE = { materials: { red: { color: '#cc3322' } }, parts: { ball: [{ shape: 'ball', size: 0.5, at: [0, 0.5, 0], material: 'red' }] }, things: [{ id: 'ball', part: 'ball' }] };

/**
 * @param {string} method
 * @param {Record<string, unknown>} [params]
 * @returns {any} the answer, whose shape depends on the method
 */
const ask = (method, params) => answerMcp({ jsonrpc: '2.0', id: 1, method, params }, HERE).body;
const call = (/** @type {string} */ name, /** @type {Record<string, unknown>} */ given) => ask('tools/call', { name, arguments: given }).result;

test('start: the version of the app when we know it, else our newest', () => {
  const version = (/** @type {string} */ protocolVersion) => ask('initialize', { protocolVersion }).result.protocolVersion;
  assert.deepEqual(['2025-06-18', '2099-01-01'].map(version), ['2025-06-18', '2025-11-25']);
  assert.deepEqual(answerMcp({ jsonrpc: '2.0', method: 'notifications/initialized' }, HERE), { status: 202, body: null });
});

test('sculpo_show names every mistake, and accepts a correct scene in few words', () => {
  const bad = call('sculpo_show', { title: 'x', scene: { parts: { a: [{ shape: 'blob' }] } } });
  assert.equal(bad.isError, true);
  assert.match(bad.content[0].text, /parts\.a\[0\]/);
  assert.equal(call('sculpo_show', { title: 'x' }).isError, true);
  assert.equal(call('sculpo_show', { title: 'x', scene: { ...SCENE, things: [{ id: 'handle' }] } }).isError, true);
  const good = call('sculpo_show', { title: 'Ball', scene: SCENE });
  assert.equal(good.isError, undefined);
  const [link, packed] = /https:\S+#(\S+)$/.exec(good.content[0].text) ?? [];
  assert.ok(link?.startsWith(`${HOME}/site/play.html#`));
  assert.deepEqual(JSON.parse(inflateRawSync(Buffer.from(String(packed), 'base64url')).toString()), SCENE, 'the link holds the scene');
});

test('sculpo_show shows a scene that looks wrong, and says what to correct', () => {
  const { isError, content: [{ text }] } = call('sculpo_show', { title: 'Ball', scene: { ...SCENE, camera: { distance: 60 } } });
  assert.equal(isError, undefined);
  assert.match(text, /^Shown: [\s\S]*camera: everything together takes only [\s\S]*only once[\s\S]*play\.html#/);
});

test('sculpo_guide holds the language, and its example is a correct scene', () => {
  const { text } = call('sculpo_guide', {}).content[0];
  assert.match(text, /# Scene language[\s\S]*# Making a good scene/);
  const example = /## Example\n(.*)/.exec(text)?.[1] ?? '';
  assert.equal(call('sculpo_show', { title: 'Mug', scene: JSON.parse(example) }).isError, undefined);
});

test('the page: named by the tool, loads only from this server', () => {
  assert.equal(ask('tools/list').result.tools.find((/** @type {{name: string}} */ tool) => tool.name === 'sculpo_show')._meta.ui.resourceUri, PAGE);
  const [page] = ask('resources/read', { uri: PAGE }).result.contents;
  assert.equal(page.mimeType, 'text/html;profile=mcp-app');
  assert.ok(page.text.includes(`src="${HOME}/site/chat.js"`) && !page.text.includes('{{'));
  assert.deepEqual(page._meta.ui.csp, { resourceDomains: [HOME] });
});

test('what is not ours is refused', () => {
  assert.deepEqual([ask('tools/run'), ask('tools/call', { name: 'constructor' }), ask('resources/read', { uri: 'file:///etc/passwd' }), ask('constructor')].map(({ error }) => error.code), [-32601, -32602, -32002, -32601]);
  assert.equal(answerMcp({ hello: 1 }, HERE).status, 400);
  assert.equal(answerMcp({ jsonrpc: '2.0', id: 1, method: 'ping' }, { ...HERE, asked: '1999-01-01' }).status, 400);
});

test('homeOf: the address the sender used, and nothing that could break out of the page', () => {
  assert.equal(homeOf({ host: '127.0.0.1:9', 'x-forwarded-host': 'sculpo--demo.example' }), HOME);
  assert.equal(homeOf({ host: 'x', 'x-forwarded-host': 'boot.localhost:3100', 'x-forwarded-prefix': '/lar/sculpo' }), 'http://boot.localhost:3100/lar/sculpo');
  assert.throws(() => homeOf({ 'x-forwarded-host': 'a"><script>' }), /bad host/);
});

test('visits: numbers, scenes and feedback, without what a visitor named; old scenes go', () => {
  const folder = path.join(FOLDER, 'days');
  const clock = { now: new Date('2027-01-01T10:00:00Z') };
  const visits = createVisits(folder, () => clock.now);
  const here = { home: HOME, visits };
  const say = (/** @type {string} */ name, /** @type {Record<string, unknown>} */ given) => answerMcp({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: given } }, here);
  answerMcp({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { clientInfo: { name: 'claude-ai<b>' } } }, here);
  say('sculpo_show', { title: 'Ball', scene: SCENE });
  say('sculpo_show', { title: 'Bad', scene: { ...SCENE, parts: { grandma: [{ shape: 'ball', size: 0.5, material: 'secret' }] } } });
  say('sculpo_feedback', { title: 'Ball', text: ' More shapes, please ' });
  assert.equal(JSON.parse(JSON.stringify(say('sculpo_feedback', { text: '' }))).body.result.isError, true);
  const { days, feedback, scenes } = visits.read();
  assert.deepEqual([days[0].shown, days[0].refused, days[0].apps], [1, 1, { 'claude-aib': 1 }]);
  assert.ok(!/grandma|secret/.test(JSON.stringify(days)), JSON.stringify(days));
  assert.equal(feedback[0].text, 'More shapes, please');
  assert.deepEqual(scenes.map(({ title }) => title), ['Bad', 'Ball']);
  assert.deepEqual(visits.find(scenes[1].id)?.scene, SCENE);
  clock.now = new Date('2027-02-15T10:00:00Z');
  const later = createVisits(folder, () => clock.now).read();
  assert.deepEqual([later.scenes.length, later.feedback.length, later.days.length], [0, 1, 1]);
});

test('kindOf keeps the lesson and drops the names', () => {
  assert.equal(kindOf('parts.cake[2].size: cone with from and to needs [bottom radius, top radius], got [1]'), 'size: cone with from and to needs [bottom radius, top radius]');
  assert.equal(kindOf('parts.cake[2]: unknown field "colour" (known: a, b)'), 'unknown field "colour"');
  assert.equal(kindOf('materials.w.color: expected "#rrggbb", got "white"'), 'color: expected "#rrggbb"');
  assert.equal(kindOf('things[0].part: no part "Anna"'), 'part: no part "…"');
});
