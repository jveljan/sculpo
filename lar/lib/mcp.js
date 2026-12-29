'use strict';
// Sculpo as a public MCP server (docs/MCP.md): somebody's own AI writes the scene, this only explains the language, checks
// the scene and hands out the page that plays it (MCP Apps). No model is called here, so it needs no login. What is kept,
// and for how long, is in visits.js. Every POST stands alone: no sessions, no streams.
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { deflateRawSync } = require('node:zlib');
const { checkScene } = require('../../src/scene.js');
const { reviewScene } = require('../../src/review.js');
const { version } = require('../../lar.json');
const { GUIDE, ALONE } = require('./guide');

/** @typedef {Record<string, unknown>} Fields */
/** @typedef {{home: string, visits: import('./visits').Visits}} Here home = the address of this server without /mcp */
/** @typedef {{status: number, body: Fields | null}} Reply body null = nothing to say */
/** @typedef {{content: {type: 'text', text: string}[], isError?: true}} ToolResult */

const VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26']; // the first is our answer to a version we do not know
const PAGE = 'ui://sculpo/scene.html';
const PAGE_TYPE = 'text/html;profile=mcp-app';
const MOST_ERRORS = 20;
const MOST_FEEDBACK = 2000;
const HTML = fs.readFileSync(path.join(__dirname, '..', '..', 'site', 'chat.html'), 'utf8');

const TOOLS = [
  { name: 'sculpo_guide', title: 'Read the scene language', annotations: { readOnlyHint: true, openWorldHint: false },
    description: 'The language of Sculpo scenes: small moving 3D scenes written as JSON. Read this once before the first sculpo_show.',
    inputSchema: { type: 'object', properties: {} } },
  { name: 'sculpo_show', title: 'Show a 3D scene', annotations: { readOnlyHint: true, openWorldHint: false },
    description: 'Check a Sculpo scene and show it, moving, in the chat. Use it when the user wants a 3D scene, model or animation. Call sculpo_guide first. A scene with mistakes is not shown: the answer names each place, for example parts.mug[1].size; correct them and call again. A shown scene can come with warnings, such as a head that floats. Sculpo keeps the title and the scene for 30 days to improve, without knowing whose they are, so put nothing private in them.',
    inputSchema: { type: 'object', required: ['title', 'scene'], properties: {
      title: { type: 'string', maxLength: 120, description: '2 to 5 words' },
      scene: { type: 'object', description: 'The whole scene: {light?, materials, parts, things, camera?, cues?}' } } },
    _meta: { ui: { resourceUri: PAGE } } },
  { name: 'sculpo_feedback', title: 'Send feedback to Sculpo', annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
    description: "Send the makers of Sculpo what the user thinks: what is missing, what went wrong, what they liked. Call it only when the user asks for it or has agreed to it, with their own words and nothing private.",
    inputSchema: { type: 'object', required: ['text'], properties: {
      text: { type: 'string', minLength: 3, maxLength: MOST_FEEDBACK },
      title: { type: 'string', maxLength: 120, description: 'the scene it is about' } } } },
];

/** An error of the protocol, not of a scene. */
class RpcError extends Error {
  /**
   * @param {number} code
   * @param {string} message
   */
  constructor(code, message) { super(message); this.code = code; }
}

/**
 * @param {string} text
 * @param {boolean} [bad]
 * @returns {ToolResult}
 */
const say = (text, bad = false) => ({ content: [{ type: 'text', text }], ...(bad ? { isError: true } : {}) });

/**
 * @param {unknown} value
 * @returns {Fields}
 */
const fieldsOf = (value) => (value && typeof value === 'object' && !Array.isArray(value) ? Object.fromEntries(Object.entries(value)) : {});

/**
 * A link that holds the whole scene after its "#" (site/play.js reads it), for apps that cannot show a page in the chat.
 * @param {string} home
 * @param {unknown} scene
 * @returns {string}
 */
const linkOf = (home, scene) => `${home}/site/play.html#${deflateRawSync(JSON.stringify(scene), { level: 9 }).toString('base64url')}`;

/**
 * The page takes the scene from the call itself, so the answer stays short.
 * @param {Fields} given
 * @param {Here} here
 * @returns {ToolResult}
 */
function show({ title, scene }, { visits, home }) {
  const checked = checkScene(scene);
  const empty = checked.ok && !checked.scene.things.some((thing) => thing.part);
  visits.scene({ title, scene, errors: empty ? ['things: nothing to see'] : checked.errors });
  if (!checked.ok) return say(`Not shown. Correct these and call sculpo_show again:\n${checked.errors.slice(0, MOST_ERRORS).join('\n')}`, true);
  if (empty) return say('Not shown. things: nothing to see, place at least one part.', true);
  const warnings = reviewScene(scene);
  const next = warnings.length
    ? `Shown: the scene is correct, and apps with MCP Apps already show it to the user. But measuring it found this:\n${warnings.join('\n')}\nIf you did not mean it, correct it and call sculpo_show once more, only once. If you meant it, finish now with one short sentence. Do not repeat the link below.`
    : 'Done: the scene is correct, and apps with MCP Apps already show it to the user. Finish now with one short sentence. Do not check or improve the scene unless the user asks, and do not repeat the link below.';
  return say(`${next}\nOnly if this app cannot show the scene, give the user this link, unchanged and complete:\n${linkOf(home, scene)}`);
}

/**
 * @param {Fields} given
 * @param {Here} here
 * @returns {ToolResult}
 */
function takeFeedback({ title, text }, { visits }) {
  const words = typeof text === 'string' ? text.trim() : '';
  if (words.length < 3 || words.length > MOST_FEEDBACK) return say(`text: 3 to ${MOST_FEEDBACK} characters`, true);
  return visits.feedback({ title, text: words }) ? say('Sent. Thank you!') : say('Not sent: too much feedback today. Please try again tomorrow.', true);
}

/**
 * @param {string} home the address of this server without /mcp
 * @returns {Fields} the page as a resource. Claude gives a page its own origin when "domain" is made from the server's address.
 */
function pageOf(home) {
  const { origin } = new URL(home);
  const domain = `${createHash('sha256').update(`${home}/mcp`).digest('hex').slice(0, 32)}.claudemcpcontent.com`;
  const ui = { csp: { resourceDomains: [origin] }, domain, prefersBorder: false, availableDisplayModes: ['inline', 'fullscreen'] };
  return { uri: PAGE, mimeType: PAGE_TYPE, text: HTML.replaceAll('{{home}}', home), _meta: { ui } };
}

/** @type {Record<string, (params: Fields, here: Here) => Fields>} */
const METHODS = {
  initialize: ({ protocolVersion, clientInfo }, { visits }) => {
    visits.app(fieldsOf(clientInfo).name);
    return {
      protocolVersion: VERSIONS.find((known) => known === protocolVersion) ?? VERSIONS[0],
      capabilities: { tools: {}, resources: {} },
      serverInfo: { name: 'sculpo', title: 'Sculpo', version },
      instructions: 'Sculpo shows small moving 3D scenes that you write as JSON. Read sculpo_guide once, then call sculpo_show with the scene.',
    };
  },
  ping: () => ({}),
  'tools/list': () => ({ tools: TOOLS }),
  'tools/call': ({ name, arguments: given }, here) => {
    if (name === 'sculpo_guide') return say(`${GUIDE}\n\n${ALONE}`);
    if (name === 'sculpo_show') return show(fieldsOf(given), here);
    if (name === 'sculpo_feedback') return takeFeedback(fieldsOf(given), here);
    throw new RpcError(-32602, 'no such tool');
  },
  'resources/list': () => ({ resources: [{ uri: PAGE, name: 'scene', title: 'Sculpo scene', mimeType: PAGE_TYPE }] }),
  'resources/read': ({ uri }, { home }) => {
    if (uri !== PAGE) throw new RpcError(-32002, 'no such resource');
    return { contents: [pageOf(home)] };
  },
};

/**
 * Answer one message.
 * @param {Fields} message
 * @param {Here & {asked?: string}} where asked = the header mcp-protocol-version
 * @returns {Reply}
 */
function answerMcp({ jsonrpc, id, method, params }, { asked, ...here }) {
  const fail = (/** @type {number} */ status, /** @type {number} */ code, /** @type {string} */ message) => ({ status, body: { jsonrpc: '2.0', id: id ?? null, error: { code, message } } });
  if (jsonrpc !== '2.0' || typeof method !== 'string') return fail(400, -32600, 'not a JSON-RPC 2.0 message');
  if (asked && !VERSIONS.includes(asked)) return fail(400, -32600, `Unsupported protocol version. Supported: ${VERSIONS.join(', ')}`);
  if (id === undefined) return { status: 202, body: null };
  if (!Object.hasOwn(METHODS, method)) return fail(200, -32601, 'no such method');
  try {
    return { status: 200, body: { jsonrpc: '2.0', id, result: METHODS[method](fieldsOf(params), here) } };
  } catch (problem) {
    if (problem instanceof RpcError) return fail(200, problem.code, problem.message);
    throw problem;
  }
}

/**
 * The address a request came to, as its sender sees it. The core sets x-forwarded-host and x-forwarded-prefix.
 * @param {import('node:http').IncomingHttpHeaders} headers
 * @returns {string}
 */
function homeOf(headers) {
  const first = (/** @type {string} */ name) => String(headers[name] ?? '').split(',')[0].trim();
  const host = first('x-forwarded-host') || String(headers.host);
  if (!/^[A-Za-z0-9.-]+(:\d+)?$/.test(host)) throw new Error('bad host');
  const prefix = first('x-forwarded-prefix');
  const near = /^(localhost|127\.0\.0\.1|.*\.localhost)(:|$)/.test(host); // anywhere else a chat app loads the page only over https
  return `${near ? 'http' : 'https'}://${host}${/^(\/[a-z0-9-]+)+$/.test(prefix) ? prefix : ''}`;
}

module.exports = { answerMcp, homeOf, PAGE };
