'use strict';
// What the agents read, and how a part with helpers is fitted to the plan.
const test = require('node:test');
const assert = require('node:assert/strict');
const { checkScene } = require('../../src/scene.js');
const { solidBox } = require('../../src/shape/field.js');
const { GUIDE, ALONE, PLANNER, BUILDER, DIRECTOR } = require('../lib/guide.js');
const { fitToPlan, settlePart } = require('../lib/pipeline.js');

const PLAN = { title: '', materials: { m: {} }, parts: [], staging: '' };
/** @type {import('../lib/pipeline').PlannedPart} */
const POST = { name: 'post', base: 'ground', size: [1, 4, 1], what: '' };

/**
 * @param {unknown[]} part
 * @returns {{middle: number[], half: number[]}}
 */
function boxOf(part) {
  const { errors, scene } = checkScene({ materials: { m: {} }, parts: { part } });
  assert.deepEqual(errors, []);
  return solidBox(scene.parts.part);
}

test('the examples in the guide are correct scenes', () => {
  const scene = JSON.parse(GUIDE.slice(GUIDE.lastIndexOf('\n{') + 1));
  assert.deepEqual(checkScene(scene).errors, []);
  const { materials } = scene;
  const part = JSON.parse(BUILDER.slice(BUILDER.lastIndexOf(': [') + 2));
  assert.deepEqual(checkScene({ materials, parts: { part } }).errors, []);
});

test('everybody who sizes, builds or places something knows which way things face', () => {
  [ALONE, PLANNER, BUILDER].forEach((text) => assert.match(text, /Everything with a front faces \+z/));
  [ALONE, DIRECTOR].forEach((text) => assert.match(text, /To look right \(\+x\) use "turn" \[0,90,0\]/));
});

test('a part with helpers gets its planned size and stands on the ground', () => {
  const part = [{ turned: [[0.5, 1], [0.2, 3]], material: 'm' }, { repeat: 'ring', count: 6, of: [{ shape: 'cylinder', size: 0.05, from: [0.6, 1, 0], to: [0.3, 3, 0] }], material: 'm' }, { group: [{ shape: 'ball', size: 0.2 }, { shape: 'box', size: [1, 0.1, 1], op: 'cut' }], at: [0, 2.8, 0], material: 'm' }];
  const { middle, half } = boxOf(fitToPlan(part, POST));
  assert.ok(Math.abs(half[1] - 2) < 0.03 && Math.abs(middle[1] - half[1]) < 0.03, `${middle} ${half}`);
});

test('correct entries of a part stay, up to the limit of solids', () => {
  const crowd = Array.from({ length: 60 }, (_, index) => ({ group: [{ shape: 'ball', size: 1, at: [index, 0, 0] }, { shape: 'ball', size: 1, at: [index, 1, 0] }], material: index === 3 ? 'none' : 'm' }));
  assert.equal(checkScene({ materials: PLAN.materials, parts: { part: settlePart(crowd, PLAN, POST) } }).scene.parts.part.length, 48);
});
