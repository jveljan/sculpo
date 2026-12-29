'use strict';
// Sculpo's agents with a scripted model: order, repair, and what is shown when an agent fails.
const test = require('node:test');
const assert = require('node:assert/strict');
const { makeScene, jsonIn, readPlan, fitToPlan } = require('../lib/pipeline.js');
const { checkScene } = require('../../src/scene.js');

const PLAN = { title: 'Red ball', materials: { red: { color: '#cc3322' } }, parts: [{ name: 'ball', size: [1, 1, 1], what: 'a ball' }, { name: 'base', size: [2, 0.2, 2], what: 'a plate' }], staging: 'The ball drops.' };
const PART = [{ shape: 'ball', size: 0.5, at: [0, 0.5, 0], material: 'red' }];
const { boxAround } = require('../../src/shape/pack.js');
const STAGE = { things: [{ id: 'base', part: 'base' }, { id: 'ball', part: 'ball', at: [0, 3, 0] }], cues: [{ who: 'ball', at: 0, for: 1, to: { at: [0, 0.2, 0] } }] };

/**
 * A model that answers by role and call number.
 * @param {(role: string, call: number, asked: string) => unknown} answer
 * @returns {{ask: (role: string, messages: {role: string, content: string}[]) => Promise<{text: string, tokens: number}>, calls: string[]}}
 */
function model(answer) {
  /** @type {string[]} */
  const calls = [];
  return { calls, ask: async (role, messages) => {
    calls.push(role);
    const reply = answer(role, messages.length > 2 ? 2 : 1, messages[1].content);
    return { text: typeof reply === 'string' ? reply : JSON.stringify(reply), tokens: 10 };
  } };
}

/**
 * @param {ReturnType<typeof model>} script
 * @returns {Promise<{done: {title: string, scene: Record<string, unknown>, steps: {name: string, state: string, note: string}[]}, seen: Record<string, unknown>[]}>}
 */
async function run(script) {
  /** @type {Record<string, unknown>[]} */
  const seen = [];
  const done = await makeScene({ brief: 'a red ball', ask: script.ask, onChange: (/** @type {{scene: Record<string, unknown>}} */ { scene }) => seen.push(structuredClone(scene)) });
  return { done, seen };
}

test('plan, then parts and staging; every picture on the way can be drawn', async () => {
  const script = model((role) => ({ planner: `Sure!\n\`\`\`json\n${JSON.stringify(PLAN)}\n\`\`\``, builder: PART, director: STAGE })[role]);
  const { done, seen } = await run(script);
  assert.deepEqual(script.calls.toSorted(), ['builder', 'builder', 'director', 'planner']);
  assert.equal(script.calls[0], 'planner');
  seen.filter((scene) => Object.keys(scene).length).forEach((scene) => assert.deepEqual(checkScene(scene).errors, []));
  assert.equal(done.title, 'Red ball');
  assert.deepEqual({ ...done.scene, parts: null }, { materials: PLAN.materials, parts: null, ...STAGE });
  assert.deepEqual(Object.keys(Object(done.scene.parts)), ['ball', 'base']);
  assert.ok(done.steps.every((step) => step.state === 'done'));
});

test('a wrong answer gets the mistakes back once', async () => {
  const script = model((role, call) => ({ planner: PLAN, builder: PART, director: call === 1 ? { things: [{ id: 'x', part: 'nope' }] } : STAGE })[role]);
  const { done } = await run(script);
  assert.equal(script.calls.filter((role) => role === 'director').length, 2);
  assert.equal(done.steps.find((step) => step.name === 'staging')?.state, 'repaired');
  assert.deepEqual(done.scene.things, STAGE.things);
});

test('a correct answer with warnings is asked for once more, and the better one stays', async () => {
  const floating = [...PART, { shape: 'ball', size: 0.4, at: [0, 1.5, 0], material: 'red' }];
  const fixed = [...PART, { shape: 'ball', size: 0.4, at: [0, 1.3, 0], material: 'red' }];
  const build = async (/** @type {unknown} */ second) => {
    const { done } = await run(model((role, call, asked) => ({ planner: PLAN, director: STAGE, builder: !asked.includes('part: "ball"') ? PART : call === 1 ? floating : second })[role]));
    return { ...done.steps.find((step) => step.name === 'ball'), solids: Object(done.scene.parts).ball.length };
  };
  const good = await build(fixed);
  assert.equal(good.state, 'repaired');
  assert.match(String(good.note), /parts\.part\[1\]: touches nothing\. It is 0\.1 above/);
  const [same, broken] = [await build(floating), await build('I like it so')];
  assert.deepEqual([same.state, same.solids, broken.state, broken.solids], ['done', 2, 'done', 2]);
});

test('a builder that fails twice keeps its correct pieces, or leaves a block', async () => {
  const wrong = { shape: 'blob', size: 1 };
  const script = model((role, _, asked) => ({ planner: PLAN, director: STAGE, builder: asked.includes('part: "ball"') ? [...PART, wrong] : 'I cannot do that' })[role]);
  const { done } = await run(script);
  const parts = /** @type {Record<string, {shape: string}[]>} */ (done.scene.parts);
  assert.deepEqual(parts.ball.map((primitive) => primitive.shape), ['ball']);
  assert.equal(parts.base[0].shape, 'box');
  assert.deepEqual(checkScene(done.scene).errors, []);
  assert.deepEqual(done.steps.filter((step) => step.state === 'replaced').map((step) => step.name).toSorted(), ['ball', 'base']);
});

test('a model that stops answering costs only its own step; without a plan there is no scene', async () => {
  const broken = (/** @type {string} */ silent) => model((role) => { if (role === silent) throw new Error('no budget'); return { planner: PLAN, builder: PART, director: STAGE }[role]; });
  const { done } = await run(broken('director'));
  assert.equal(done.steps.find((step) => step.name === 'staging')?.note, 'no budget');
  assert.deepEqual(checkScene(done.scene).errors, []);
  await assert.rejects(run(broken('planner')), /no budget/);
  await assert.rejects(run(model(() => 'no')), /no usable plan/);
});

test('a built part gets its planned height and its base at zero', () => {
  const tower = [{ shape: 'cylinder', size: [0.5, 2], at: [0, 1.5, 0], material: 'red' }, { shape: 'box', size: [2, 0.4, 2], at: [0, 1, 0], op: 'cut' }];
  const bounds = (/** @type {'ground' | 'middle'} */ base) => {
    const fitted = fitToPlan(tower, { name: 'tower', base, size: [1, 3, 1], what: '' });
    const { middle, half } = boxAround(checkScene({ materials: { red: {} }, parts: { tower: fitted } }).scene.parts.tower);
    return [middle[1] - half[1], middle[1] + half[1]].map((value) => Math.round(value * 50) / 50 + 0);
  };
  assert.deepEqual(bounds('ground'), [0, 3]);
  assert.deepEqual(bounds('middle'), [-1.5, 1.5]);
});

test('a part that is cut off at the ground stays on the ground, at its own size', () => {
  const hill = [{ shape: 'ball', size: 2, material: 'red' }, { shape: 'box', size: [6, 4, 6], at: [0, -2, 0], op: 'cut' }];
  const [ball] = fitToPlan(hill, { base: 'ground', size: [4, 2, 4] });
  assert.ok(Math.abs(ball.at[1]) < 0.06, `lifted by ${ball.at[1]}`);
  assert.ok(Math.abs([ball.size].flat()[0] - 2) < 0.06, `scaled to ${ball.size}`);
});

test('reading answers', () => {
  assert.deepEqual(jsonIn('text [1, 2] more', '['), [1, 2]);
  assert.equal(jsonIn('nothing', '{'), undefined);
  assert.ok(readPlan({ ...PLAN, parts: [PLAN.parts[0], PLAN.parts[0]] }).errors[0].includes('own name'));
});
