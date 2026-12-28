'use strict';
// A Domus on a free port for the tests of the Lar. It needs a copy of the Domus core, named in DOMUS_CORE.
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

const CORE = process.env.DOMUS_CORE ? path.resolve(process.env.DOMUS_CORE) : '';
const core = (/** @type {string} */ name) => path.join(CORE, name);

/** @typedef {{host?: string, token?: string, body?: Record<string, unknown>}} Extra */

/**
 * @param {number} port
 * @param {string} method
 * @param {string} route
 * @param {Extra} [extra]
 * @returns {Promise<{status: number | undefined, body: string, json: any}>} json is whatever the box answers, so its type is open
 */
function req(port, method, route, { host = `127.0.0.1:${port}`, token, body } = {}) {
  return new Promise((resolve, reject) => {
    const headers = { host, 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) };
    const request = http.request({ port, host: '127.0.0.1', method, path: route, headers }, async (response) => {
      const chunks = [];
      for await (const chunk of response) chunks.push(chunk);
      const text = Buffer.concat(chunks).toString();
      const json = /^\s*[{[]/.test(text) && !text.includes('\n\n') ? JSON.parse(text) : null;
      resolve({ status: response.statusCode, body: text, json });
    });
    request.on('error', reject);
    request.end(body ? JSON.stringify(body) : undefined);
  });
}

/**
 * Start a Domus with nothing in it but a small Lar of the core that may call tools; its token is the one tests use.
 * @param {import('node:test').TestContext} t
 * @returns {Promise<{app: any, port: number, token: string}>} app is the core's own object, which has no types
 */
async function boot(t) {
  ['GATEWAY_URL', 'STANDALONE', 'PORT'].forEach((name) => { delete process.env[name]; });
  const { createApp } = require(core('server.js'));
  const { createGrantsFile } = require(core('src/box/grants-file.js'));
  const { needsGrant } = require(core('src/box/permissions.js'));
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'sculpo-box-'));
  const low = 23000 + (process.pid % 90) * 10;
  const app = createApp({ workspace: path.join(base, 'workspace'), state: path.join(base, 'state'), lar: { portLo: low, portHi: low + 9, eager: ['*'] } });
  t.after(async () => { await app.shutdown(); fs.rmSync(base, { recursive: true, force: true }); });
  await new Promise((resolve) => { app.server.listen(0, '127.0.0.1', () => resolve(undefined)); });
  const caller = core('test/fixtures/lar-env');
  const grants = createGrantsFile(path.join(app.stateDir, '_box'));
  const declared = JSON.parse(fs.readFileSync(path.join(caller, 'lar.json'), 'utf8')).permissions;
  declared.filter(needsGrant).forEach((/** @type {string} */ scope) => grants.grant('envy', scope, { by: 'test', reason: 'test' }));
  ['llm'].filter(needsGrant).forEach((scope) => grants.grant('sculpo', scope, { by: 'test', reason: 'test' }));
  const { port: callerPort } = await app.supervisor.start(caller);
  const { PKG_TOKEN } = JSON.parse(await (await fetch(`http://127.0.0.1:${callerPort}/env`)).text());
  return { app, port: app.server.address().port, token: PKG_TOKEN };
}

module.exports = { boot, req, CORE };
