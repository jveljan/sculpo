'use strict';
// The Lar's side of the core: model calls and the tool relay. Tools answer within seconds; making a scene goes on after.
const http = require('node:http');
const { checkScene } = require('../../src/scene.js');
const { reviewScene } = require('../../src/review.js');
const { GUIDE } = require('./guide');
const { WAYS } = require('./makes');

/** @typedef {{url: string, token: string, name: string}} Box */
/** @typedef {Record<string, unknown>} Fields */
/** @typedef {{id: string, type: string, data?: Fields}} BusEvent */
/** @typedef {Record<string, (given: Fields) => Fields>} Handlers */

const CALL_MS = 420000; // one model call; a slow, strong model took up to 190 s for one part

/**
 * POST JSON to the core.
 * @param {Box} box
 * @param {string} route
 * @param {Fields} body
 * @param {AbortSignal} [signal]
 * @returns {Promise<Response>}
 */
const post = (box, route, body, signal) => fetch(`${box.url}${route}`, { method: 'POST', headers: { authorization: `Bearer ${box.token}`, 'content-type': 'application/json' }, body: JSON.stringify(body), signal });

/**
 * One model call per question. A run names the model and brings a signal that ends with its time.
 * @param {Box} box
 * @returns {(role: string, messages: import('./run/ask').Message[], how?: {model?: string, signal?: AbortSignal}) => Promise<import('./run/ask').Answer>}
 */
const createAsk = (box) => async (role, messages, { model = 'decision', signal } = {}) => {
  const response = await post(box, '/_box/llm', { model: `class:${model}`, stream: false, reason: `${box.name}: ${role}`, messages }, AbortSignal.any([AbortSignal.timeout(CALL_MS), ...(signal ? [signal] : [])]));
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`the ${role}'s model call failed: HTTP ${response.status} ${body.error ?? body.code ?? ''}`.trim());
  const { total_tokens: tokens = 0, prompt_tokens: input = 0, completion_tokens: output = 0, prompt_tokens_details: details } = body.usage ?? {};
  const call = { model: String(body.model ?? model), input: Number(input), cached: Number(details?.cached_tokens ?? 0), output: Number(output) };
  return { text: String(body.choices?.[0]?.message?.content ?? ''), tokens: Number(tokens), call };
};

/**
 * @param {unknown} value
 * @returns {string} what the user wants to see
 */
function briefOf(value) {
  const brief = typeof value === 'string' ? value.trim() : '';
  if (brief.length < 3 || brief.length > 2000) throw new Error('brief: 3 to 2000 characters');
  return brief;
}

/**
 * @param {unknown} value
 * @returns {keyof typeof WAYS} how to make it
 */
function wayOf(value = 'fixed') {
  if (value !== 'fixed' && value !== 'run' && value !== 'free') throw new Error(`way: one of ${Object.keys(WAYS).join(', ')}`);
  return value;
}

/**
 * @param {{box: Box, store: import('./store').Store, makes: import('./makes').Makes}} parts
 * @returns {Handlers}
 */
function createHandlers({ box, store, makes }) {
  const urlOf = (/** @type {string} */ id) => `/lar/${box.name}/?id=${id}`;
  return {
    [`${box.name}.guide`]: () => ({ text: GUIDE }),
    [`${box.name}.check`]: ({ scene }) => { const { ok, errors } = checkScene(scene); return { ok, errors, warnings: reviewScene(scene) }; },
    [`${box.name}.make`]: ({ brief, way }) => { const { id, state } = makes.start(briefOf(brief), wayOf(way)); return { id, state, url: urlOf(id) }; },
    [`${box.name}.status`]: ({ id }) => {
      const saved = store.get(String(id));
      if (!saved) throw new Error('no such scene');
      const { title, state, problem, steps, ms } = saved;
      return { id: saved.id, title, state, ms, steps, url: urlOf(saved.id), ...(problem ? { problem } : {}) };
    },
    [`${box.name}.show`]: ({ scene, title }) => {
      const checked = checkScene(scene);
      if (!checked.ok) throw new Error(checked.errors.slice(0, 20).join('; '));
      if (!checked.scene.things.some((thing) => thing.part)) throw new Error('things: nothing to see, place at least one part');
      const saved = store.create({ title: typeof title === 'string' && title ? title.slice(0, 120) : 'Untitled scene', brief: '' });
      store.save({ ...saved, state: 'ready', scene: Object.fromEntries(Object.entries(Object(scene))) });
      return { id: saved.id, title: saved.title, url: urlOf(saved.id), warnings: reviewScene(scene) };
    },
  };
}

/**
 * Answer one call of our tools.
 * @param {Box} box
 * @param {Handlers} handlers
 * @param {BusEvent} event
 * @returns {Promise<void>}
 */
async function answer(box, handlers, event) {
  if (!Object.hasOwn(handlers, event.type)) return;
  const data = await Promise.resolve(event.data ?? {}).then(handlers[event.type]).then((result) => ({ ok: true, result }), (problem) => ({ ok: false, error: String(problem?.message ?? problem) }));
  const response = await post(box, '/_box/bus', { slot: 'tool', type: 'tool.result', re: event.id, data, reason: `answer ${event.type}` });
  if (!response.ok) throw new Error(`answer ${event.type}: HTTP ${response.status}`);
}

/**
 * Follow the calls of our tools; reconnects after errors.
 * @param {Box} box
 * @param {Handlers} handlers
 * @param {() => void} onOpen
 * @returns {void}
 */
function listen(box, handlers, onOpen) {
  const retry = () => { setTimeout(() => listen(box, handlers, onOpen), 1000).unref(); };
  const request = http.get(`${box.url}/_box/bus?slot=tool`, { headers: { authorization: `Bearer ${box.token}` } }, (response) => {
    if (response.statusCode !== 200) { response.resume(); retry(); return; }
    onOpen();
    const pending = { text: '' };
    response.setEncoding('utf8');
    response.on('data', (chunk) => {
      const events = (pending.text + chunk).split('\n\n');
      pending.text = events[events.length - 1];
      events.slice(0, -1).flatMap((text) => /^data: (.*)$/m.exec(text)?.[1] ?? []).forEach((line) => {
        Promise.resolve(line).then(JSON.parse).then((event) => answer(box, handlers, event)).catch((problem) => console.error(`${box.name}: ${problem.message}`));
      });
    });
    response.on('end', retry);
  });
  request.on('error', retry);
}

module.exports = { post, createAsk, createHandlers, briefOf, wayOf, listen };
