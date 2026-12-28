'use strict';
// Sculpo's run engine with scripted models: order, limits, added work, and scenes made by a run.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { runAgents } = require('../lib/run/run.js');
const { runErrors } = require('../lib/run/check-run.js');
const { makeByRun, makeByFreeRun, teamErrors } = require('../lib/scene-run.js');
const { createShelf } = require('../lib/shelf.js');
const { makeScene } = require('../lib/pipeline.js');
const { checkScene } = require('../../src/scene.js');

const LIMITS = { tokens: 1000, agents: 10, minutes: 1 };
const AGENTS = { lister: { model: 'small' }, writer: { model: 'big', about: 'be brief' } };
const STEPS = [{ id: 'list', ask: 'lister', makes: 'list', needed: true }, { id: 'lines', ask: 'writer', makes: 'line', each: 'list.topics' }];
const PLAN = { title: 'Red ball', materials: { red: { color: '#cc3322' } }, parts: [{ name: 'ball', base: 'ground', size: [1, 1, 1], what: 'a ball' }, { name: 'base', base: 'ground', size: [2, 1, 2], what: 'a block' }], staging: 'The ball drops.' };
const PART = [{ shape: 'ball', size: 0.5, at: [0, 0.5, 0], material: 'red' }];
const STAGE = { things: [{ id: 'base', part: 'base' }, { id: 'ball', part: 'ball', at: [0, 3, 0] }] };

/**
 * Two kinds that have nothing to do with 3D: a list of topics, and one line about a topic.
 * @param {number} tokens what a call is expected to take
 * @returns {Record<string, import('../lib/run/run').Kind>}
 */
const textKinds = (tokens) => ({
  list: { opening: '{', tokens, messages: () => [{ role: 'user', content: 'list' }], errorsIn: (raw) => (Array.isArray(Object(raw).topics) ? [] : ['topics: a list']), settle: (raw, _order, errors) => (errors.length ? undefined : raw) },
  line: { opening: '{', tokens, messages: ({ about, entry }) => [{ role: 'user', content: `${about}: ${entry?.name}` }], errorsIn: (raw) => (Object(raw).line ? [] : ['line: text']), settle: (raw) => Object(raw).line },
});

/**
 * Run the text example.
 * @param {{run?: Record<string, unknown>, tokens?: number, answer?: (role: string, asked: string, turns: number) => unknown, used?: number}} [change]
 * @returns {Promise<{outcome: import('../lib/run/run').Outcome, calls: {role: string, model: string, asked: string}[], most: number}>} most = calls open at the same time
 */
async function runText({ run = {}, tokens = 10, used = 10, answer } = {}) {
  /** @type {{role: string, model: string, asked: string}[]} */
  const calls = [];
  const open = { now: 0, most: 0 };
  const reply = answer ?? ((role, asked) => (role === 'lister' ? { topics: [{ name: 'sea' }, { name: 'sun' }, { name: 'wind' }] } : { line: asked }));
  const outcome = await runAgents({
    run: { limits: LIMITS, agents: AGENTS, steps: STEPS, ...run }, kinds: textKinds(tokens), models: ['small', 'big'], onChange: () => {},
    ask: async (role, messages, { model }) => {
      calls.push({ role, model, asked: messages[0].content });
      open.now += 1;
      open.most = Math.max(open.most, open.now);
      await new Promise((resolve) => { setTimeout(resolve, 5); });
      open.now -= 1;
      return { text: JSON.stringify(reply(role, messages[0].content, messages.length)), tokens: used };
    },
  });
  return { outcome, calls, most: open.most };
}

test('one agent per entry, at the same time, each on its own model', async () => {
  const { outcome, calls, most } = await runText();
  assert.deepEqual(outcome.results.lines, { sea: 'be brief: sea', sun: 'be brief: sun', wind: 'be brief: wind' });
  assert.deepEqual(calls.map(({ role, model }) => `${role} ${model}`), ['lister small', 'writer big', 'writer big', 'writer big']);
  assert.equal(most, 3);
  assert.deepEqual([outcome.tokens, outcome.agents], [40, 4]);
});

test('agents that start together cannot pass the token limit together', async () => {
  const { outcome, calls } = await runText({ run: { limits: { ...LIMITS, tokens: 100 } }, tokens: 40, used: 20 });
  assert.equal(calls.length, 3); // 20 spent + 40 + 40 reserved; a third writer would make 140
  assert.deepEqual(outcome.rows.map((row) => row.state), ['done', 'done', 'done', 'replaced']);
  assert.match(outcome.rows[3].note, /not started: the run's 100 tokens/);
  const few = await runText({ run: { limits: { ...LIMITS, agents: 2 } } });
  assert.equal(few.calls.length, 2);
});

test('a repair needs room for a second call', async () => {
  const wrongOnce = (/** @type {string} */ role, /** @type {string} */ _asked, /** @type {number} */ turns) => (role === 'lister' ? (turns > 1 ? { topics: [] } : { nope: 1 }) : {});
  assert.equal((await runText({ answer: wrongOnce, tokens: 40, used: 40 })).outcome.rows[0].state, 'repaired');
  await assert.rejects(runText({ answer: wrongOnce, tokens: 60, used: 60, run: { limits: { ...LIMITS, tokens: 100 } } }), /no usable list: topics/);
});

test('a step can bring its own agents and steps, once', async () => {
  const steps = [{ id: 'list', ask: 'lister', makes: 'list', needed: true, adds: true }];
  const added = { topics: [{ name: 'sea' }, { name: 'sun' }], agents: { poet: { model: 'big', about: 'rhyme' } }, steps: [{ id: 'poem', ask: 'poet', makes: 'line', each: 'list.topics', only: ['sun'] }] };
  const answer = (/** @type {Record<string, unknown>} */ plan) => (/** @type {string} */ role, /** @type {string} */ asked) => (role === 'lister' ? plan : { line: asked });
  const { outcome } = await runText({ run: { steps }, answer: answer(added) });
  assert.deepEqual(outcome.results.poem, { sun: 'rhyme: sun' });
  await assert.rejects(runText({ run: { steps }, answer: answer({ ...added, steps: [{ ...added.steps[0], adds: true }] }) }), /cannot add more/);
  await assert.rejects(runText({ run: { steps }, answer: answer({ ...added, agents: { lister: { model: 'big' } } }) }), /name is taken/);
});

test('the checker names what is wrong', () => {
  const known = { kinds: ['list', 'line'], models: ['small', 'big'] };
  assert.deepEqual(runErrors({ limits: LIMITS, agents: AGENTS, steps: STEPS }, known), []);
  const errors = runErrors({ limits: { tokens: 1e9, agents: 1, minutes: 1 }, agents: { a: { model: 'huge' } }, steps: [{ together: [{ id: 'x', ask: 'a', makes: 'list' }, { id: 'x', ask: 'b', makes: 'line', each: 'x.topics' }] }] }, known).join('\n');
  [/limits\.tokens/, /agents\.a\.model/, /own id/, /together\[1\]\.ask/, /together\[1\]\.each/].forEach((wanted) => assert.match(errors, wanted));
});

test('the engine imports only itself, so it can move', () => {
  const folder = path.join(__dirname, '..', 'lib', 'run');
  fs.readdirSync(folder).forEach((name) => {
    const used = [...fs.readFileSync(`${folder}/${name}`, 'utf8').matchAll(/require\('([^']+)'\)/g)].map((match) => match[1]);
    assert.ok(used.every((target) => /^\.\/[a-z-]+$/.test(target)), `${name}: ${used}`);
  });
});

test('the described flow makes the same scene as the fixed one', async () => {
  const ask = async (/** @type {string} */ role) => ({ text: JSON.stringify({ planner: PLAN, builder: PART, director: STAGE }[role]), tokens: 10 });
  const [fixed, described] = await Promise.all([makeScene, makeByRun].map((make) => make({ brief: 'a red ball', ask, onChange: () => {} })));
  assert.deepEqual(described.scene, fixed.scene);
  assert.deepEqual(described.steps.map((step) => [step.role, step.name, step.state]).toSorted(), fixed.steps.map((step) => [step.role, step.name, step.state]).toSorted());
});

test('a free planner names its own team; a second version builds on the first', async () => {
  const team = {
    agents: { sculptor: { model: 'coding', about: 'soft forms' }, mover: { model: 'decision' }, polisher: { model: 'cost-effective' } },
    steps: [{ together: [{ id: 'solids', ask: 'sculptor', makes: 'part', each: 'plan.parts' }, { id: 'moves', ask: 'mover', makes: 'staging' }] }, { id: 'polish', ask: 'polisher', makes: 'part', each: 'plan.parts', only: ['ball'] }],
  };
  /** @type {Record<string, string>} */
  const asked = {};
  /** @type {Record<string, unknown>[]} */
  const seen = [];
  const done = await makeByFreeRun({ brief: 'a red ball', onChange: ({ scene }) => { seen.push(structuredClone(scene)); }, ask: async (role, messages) => {
    asked[role] = messages[1].content;
    return { text: JSON.stringify({ planner: { ...PLAN, ...team }, sculptor: PART, mover: STAGE, polisher: 'no' }[role]), tokens: 10 };
  } });
  assert.match(asked.sculptor, /soft forms/);
  assert.match(asked.polisher, /first version/);
  assert.equal(done.steps.find((step) => step.role === 'polisher')?.state, 'replaced');
  assert.equal(/** @type {Record<string, {shape: string}[]>} */ (done.scene.parts).ball[0].shape, 'ball');
  [done.scene, ...seen].filter((scene) => Object.keys(scene).length).forEach((scene) => assert.deepEqual(checkScene(scene).errors, []));
  const errors = teamErrors({ ...team, steps: [{ id: 'solids', ask: 'sculptor', makes: 'part', each: 'plan.parts', only: ['ball', 'hat'] }] }, readParts());
  assert.deepEqual(errors, ['only: no part "hat"', 'steps: nobody makes the part "base"', 'steps: nobody makes the staging']);
});

test('a failed call is made once more', async () => {
  const failed = new Set();
  const done = await makeByRun({ brief: 'a red ball', onChange: () => {}, ask: async (role) => {
    if (!failed.has(role)) { failed.add(role); throw new Error('timeout'); }
    return { text: JSON.stringify({ planner: PLAN, builder: PART, director: STAGE }[role]), tokens: 10, call: { model: 'real', input: 6, cached: 0, output: 4 } };
  } });
  assert.deepEqual([...new Set(done.steps.map((step) => step.state))], ['done']);
  assert.deepEqual(done.steps[0].calls, [{ model: 'real', input: 6, cached: 0, output: 4 }]);
});

test('good agents are kept and a later planner can use them by name', async (t) => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'sculpo-'));
  t.after(() => fs.rmSync(home, { recursive: true }));
  const shelf = createShelf(home);
  shelf.keep({ sculptor: { model: 'coding', about: 'soft forms' } });
  shelf.keep(Object.fromEntries(Array.from({ length: 7 }, (_, index) => [`agent-${index}`, { model: 'decision' }])));
  shelf.keep({ sculptor: { model: 'coding', about: 'soft forms' } });
  assert.deepEqual([Object.keys(shelf.list()).length, shelf.list().sculptor.uses], [8, 2]);
  const team = { agents: { mover: { model: 'decision' } }, steps: [{ together: [{ id: 'solids', ask: 'sculptor', makes: 'part', each: 'plan.parts' }, { id: 'moves', ask: 'mover', makes: 'staging' }] }] };
  /** @type {Record<string, string>} */
  const asked = {};
  const done = await makeByFreeRun({ brief: 'a red ball', ready: { sculptor: { model: 'coding', about: 'soft forms' } }, onChange: () => {}, ask: async (role, messages) => {
    asked[role] = messages.map(({ content }) => content).join('\n');
    return { text: JSON.stringify({ planner: { ...PLAN, ...team }, sculptor: PART, mover: STAGE }[role]), tokens: 10 };
  } });
  assert.match(asked.planner, /- sculptor \(coding\): soft forms/);
  assert.match(asked.sculptor, /soft forms/);
  assert.deepEqual([done.team?.reused, Object.keys(done.team?.agents ?? {}).toSorted()], [['sculptor'], ['mover', 'sculptor']]);
});

/** @returns {import('../lib/pipeline').PlannedPart[]} */
function readParts() {
  return PLAN.parts.map(({ name, what }) => ({ name, what, base: 'ground', size: [1, 1, 1] }));
}
