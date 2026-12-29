// The building helpers: what they stand for, checked by asking which points are inside the part.
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkScene } from '../src/scene.js';
import { packScene, rowsOf } from '../src/shape/pack.js';
import { fieldOf, solidBox } from '../src/shape/field.js';
import { resized } from '../src/shape/resize.js';
import { turnOf, rotationOf } from '../src/base/pose.js';

/** @typedef {import('../src/base/pose.js').Vec3} Vec3 */

/**
 * @param {object[]} entries as an agent writes them; material m when an entry has none
 * @returns {import('../src/scene.js').Checked}
 */
const check = (entries) => checkScene({ materials: { m: {}, n: {} }, parts: { p: entries.map((entry) => ({ material: 'm', ...entry })) } });

/**
 * @param {object[]} entries
 * @returns {import('../src/scene.js').Primitive[]}
 */
function partOf(entries) {
  const { errors, scene } = check(entries);
  assert.deepEqual(errors, []);
  return scene.parts.p;
}

/**
 * Which points are inside.
 * @param {object[]} entries
 * @param {Vec3[]} points
 * @returns {boolean[]}
 */
const inside = (entries, points) => points.map((point) => fieldOf(partOf(entries))(point) < 0);

test('from and to place a shape between two points', () => {
  assert.deepEqual(inside([{ shape: 'cylinder', size: 0.05, from: [0, 0, 0], to: [1, 2, -1] }], [[0.5, 1, -0.5], [0.95, 1.9, -0.95], [1.1, 2.2, -1.1], [0.5, 0.5, 0]]), [true, true, false, false]);
  assert.match(check([{ shape: 'ball', size: 1, from: [0, 0, 0], to: [0, 1, 0] }]).errors[0], /^parts\.p\[0\]: from and to need/);
});

test('stand puts the foot at "at", also for a turned shape', () => {
  const { middle, half } = solidBox(partOf([{ shape: 'box', size: [1, 2, 1], turn: [0, 0, 90], stand: true, at: [0, 3, 0] }]));
  assert.ok(Math.abs(middle[1] - half[1] - 3) < 0.01 && Math.abs(half[1] - 0.5) < 0.01);
});

test('a tube follows its points and gets thinner', () => {
  const pipe = [{ tube: [[0, 0, 0], [2, 0, 0], [2, 2, 0]], thick: [0.3, 0.1] }];
  assert.deepEqual(inside(pipe, [[0, 0.25, 0], [2, 1.9, 0], [2, 1.9, 0.2], [1, 1, 0]]), [true, true, false, false]);
});

test('a turned shape is solid, and hollow with a wall', () => {
  const profile = [[0.5, 0], [0.5, 1]];
  assert.deepEqual(inside([{ turned: profile }], [[0, 0.5, 0], [0.45, 0.5, 0], [0.55, 0.5, 0], [0, 1.1, 0]]), [true, true, false, false]);
  assert.deepEqual(inside([{ turned: profile, wall: 0.1 }], [[0, 0.5, 0], [0.45, 0.5, 0], [0, 0.05, 0], [0, 0.95, 0]]), [false, true, true, false]);
});

test('an outline is a flat drawing with depth, also one that turns inwards', () => {
  const corner = [[0, 0], [2, 0], [2, 1], [1, 1], [1, 2], [0, 2]];
  assert.deepEqual(inside([{ outline: corner, depth: 0.4 }], [[0.5, 1.5, 0.15], [1.5, 1.5, 0], [1.5, 0.5, -0.15], [1.5, 0.5, 0.3]]), [true, false, true, false]);
});

test('copies in a ring and along a line stand where they should, near and far', () => {
  const angles = Array.from({ length: 12 }, (_, index) => index * Math.PI / 6);
  const ring = [{ repeat: 'ring', count: 12, of: [{ shape: 'ball', size: 0.1, at: [1, 0, 0] }] }];
  assert.equal(rowsOf(partOf(ring)).length, 2, 'the GPU gets two rows, not twelve');
  assert.ok(inside(ring, angles.map((angle) => /** @type {Vec3} */ ([Math.cos(angle), 0, Math.sin(angle)]))).every(Boolean)); // three numbers
  assert.ok(!inside(ring, angles.map((angle) => /** @type {Vec3} */ ([Math.cos(angle + 0.26), 0, Math.sin(angle + 0.26)]))).some(Boolean)); // three numbers
  assert.deepEqual(inside([{ repeat: 'line', count: 5, step: [1, 0, 0], of: [{ shape: 'ball', size: 0.1 }] }], [[-1, 0, 0], [0, 0, 0], [4, 0, 0], [5, 0, 0], [0.5, 0, 0]]), [false, true, true, false, false]);
});

test('copies that reach over each other are written out', () => {
  const crossed = partOf([{ repeat: 'ring', count: 6, of: [{ shape: 'box', size: [0.1, 0.1, 3], at: [0.5, 0, 0] }] }]);
  assert.equal(crossed.length, 6);
  assert.equal(crossed.every(({ copies }) => copies === null), true);
});

test('a group moves as one, and its cuts stay inside', () => {
  const box = { shape: 'box', size: [1, 1, 1] };
  const both = [box, { group: [{ ...box }, { shape: 'box', size: [4, 0.4, 4], op: 'cut' }], at: [3, 0, 0], scale: 2 }];
  assert.deepEqual(inside(both, [[0, 0, 0], [3, 0, 0], [3, 0.8, 0], [3.9, 0.8, 0]]), [true, false, true, true]);
  assert.match(check([{ group: [{ shape: 'ball', size: 1, op: 'cut' }] }]).errors[0], /needs something solid/);
});

test('a mirrored group also shows at the other side', () => {
  assert.deepEqual(inside([{ group: [{ shape: 'ball', size: 0.2, at: [0.5, 0, 0] }], at: [1, 0, 0], turn: [0, 0, 90], mirror: true }], [[1, 0.5, 0], [-1, 0.5, 0], [1, -0.5, 0]]), [true, true, false]);
});

test('paint adds nothing solid', () => {
  assert.deepEqual(inside([{ shape: 'ball', size: 1 }, { shape: 'ball', size: 1, at: [1.5, 0, 0], op: 'paint', material: 'n' }], [[0, 0, 0], [1.5, 0, 0]]), [true, false]);
});

test('a group and a repeat hand their material down', () => {
  const { ok, scene } = checkScene({ materials: { m: {}, n: {} }, parts: { p: [{ group: [{ shape: 'ball', size: 1 }, { shape: 'ball', size: 1, material: 'n' }], material: 'm' }] } });
  assert.ok(ok);
  assert.deepEqual(scene.parts.p.map(({ material }) => material), ['m', 'n']);
});

test('things repeat too, upright or turning along', () => {
  const wheel = (/** @type {boolean} */ upright) => checkScene({ materials: { m: {} }, parts: { p: [{ shape: 'ball', size: 1, material: 'm' }] }, things: [{ repeat: 'ring', count: 4, around: 'z', upright, of: { id: 'cabin', part: 'p', at: [0, 2, 0] } }] }).scene.things;
  assert.deepEqual(wheel(true).map(({ id }) => id), ['cabin 1', 'cabin 2', 'cabin 3', 'cabin 4']);
  assert.deepEqual(wheel(true)[1].at.map(Math.round), [-2, 0, 0]);
  assert.deepEqual([wheel(true)[1].turn[2], Math.round(wheel(false)[1].turn[2])], [0, 90]);
});

test('degrees survive the way to a rotation and back', () => {
  [[10, 20, 30], [-100, 40, 170], [0, 90, 0], [0, -90, 25]].forEach((turn) => {
    const once = rotationOf(/** @type {Vec3} */ (turn)); // three numbers
    const twice = rotationOf(turnOf(once));
    assert.ok(Math.abs(Math.abs(once.reduce((sum, side, index) => sum + side * twice[index], 0)) - 1) < 1e-6, String(turn));
  });
});

test('mistakes inside helpers are named with their place', () => {
  const { errors } = check([{ repeat: 'ring', count: 4, of: [{ shape: 'ball', size: 1 }, { shape: 'box', size: 2 }] }, { repeat: 'line', count: 3, of: [{ shape: 'ball', size: 1 }] }, { tube: [[0, 0]], thick: 1 }, { shape: 'capsule' }]);
  ['parts.p[0].of[1].size', 'parts.p[1].step', 'parts.p[2].tube', 'parts.p[3].size'].forEach((place) => assert.ok(errors.some((error) => error.startsWith(place)), `${place} in ${errors.join('; ')}`));
});

test('too many solids is an error and still safe to pack', () => {
  const { ok, errors, scene } = check(Array.from({ length: 60 }, () => ({ group: [{ shape: 'ball', size: 1 }, { shape: 'box', size: [1, 1, 1], op: 'cut' }] })));
  assert.ok(!ok && errors[0].includes('at most 48 solids'));
  packScene(scene);
});

test('a part can be resized as it was written', () => {
  const entries = [{ repeat: 'ring', count: 3, of: [{ shape: 'cylinder', size: 0.1, from: [0.5, 0, 0], to: [0.5, 1, 0] }] }, { group: [{ turned: [[0.2, 0], [0.4, 0.5]], wall: 0.05 }], at: [0, 1, 0] }, { shape: 'box', size: [1, 0.2, 1], stand: true }];
  const [before, after] = [solidBox(partOf(entries)), solidBox(partOf(resized(entries, { scale: 2, lift: 1 })))];
  assert.ok(before.half.every((side, axis) => Math.abs(side * 2 - after.half[axis]) < 0.02));
  assert.ok(Math.abs(before.middle[1] * 2 + 1 - after.middle[1]) < 0.02);
});
