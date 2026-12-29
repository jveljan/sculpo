import test from 'node:test';
import assert from 'node:assert/strict';
import { placeAt } from '../../base/track.js';
import { compileMotion } from '../compile.js';
import { checkMotion } from '../language.js';

/** @typedef {import('../../contract.js').PartFacts} PartFacts */

/**
 * A part made up for the tests, so no shapes are needed: a box or a ball that stands on the ground.
 * @param {string} name
 * @param {[number, number, number]} half
 * @param {number} [ball] radius
 * @returns {PartFacts}
 */
function part(name, half, ball = 0) {
  const [x, y, z] = half;
  const away = (/** @type {number} */ px, /** @type {number} */ py, /** @type {number} */ pz) => {
    if (ball) return Math.hypot(px, py - y, pz) - ball;
    const out = [Math.abs(px) - x, Math.abs(py - y) - y, Math.abs(pz) - z];
    return Math.hypot(...out.map((side) => Math.max(side, 0))) + Math.min(Math.max(...out), 0);
  };
  const skin = 0.08 * Math.min(...half);
  const points = [0, 1, 2, 3, 4, 5, 6, 7].map((corner) => /** @type {[number, number, number]} */ ([(corner & 1 ? 1 : -1) * (x - skin), y + (corner & 2 ? 1 : -1) * (y - skin), (corner & 4 ? 1 : -1) * (z - skin)])); // three numbers
  return { name, box: { middle: [0, y, 0], half }, glows: [], spots: { seat: { at: [0, 2 * y, 0], turn: [0, 0, 0] } }, body: () => ({ ball, skin, points: ball ? [] : points, away, middle: [0, y, 0], volume: 8 * x * y * z, spin: [(y * y + z * z) / 3, (x * x + z * z) / 3, (x * x + y * y) / 3] }) };
}
const PARTS = [part('box', [0.5, 0.5, 0.5]), part('brick', [0.2, 0.1, 0.1]), part('ball', [0.3, 0.3, 0.3], 0.3), part('pin', [0.06, 0.4, 0.06])];

/**
 * @param {object} raw
 * @returns {{errors: string[], motion: import('../../contract.js').MotionData, at: (id: string, second?: number) => number[]}}
 */
function play(raw) {
  /** @type {string[]} */
  const errors = [];
  const place = { path: 'motion', errors };
  const motion = compileMotion(checkMotion(raw, PARTS.map(({ name }) => name), place), PARTS, place);
  return { errors, motion, at: (id, second = Infinity) => placeAt(motion.tracks.find((track) => track.id === id)?.rows ?? new Float32Array(10), Math.min(second, motion.length)).at };
}
const near = (/** @type {number[]} */ got, /** @type {number[]} */ wanted, far = 0.03) => assert.ok(got.every((side, axis) => Math.abs(side - wanted[axis]) <= far), `${got} is not ${wanted}`);

test('things are placed in words', () => {
  const { at, motion, errors } = play({ things: [{ id: 'a', part: 'box' }, { id: 'b', part: 'box', near: 'a', side: 'left', gap: 'touching' }, { id: 'c', part: 'box', near: 'a', side: 'top', tall: 0.5, as: 'a' }, { id: 'd', part: 'brick', on: 'a', spot: 'seat' }] });
  assert.deepEqual(errors, []);
  near(at('b'), [-1, 0, 0]); near(at('c'), [0, 1, 0]); near(at('d'), [0, 1, 0]);
  assert.ok(Math.abs(motion.tracks[2].rows[7] - 0.5) < 1e-6);
});

test('moves follow each other, and start when something happens', () => {
  const { at, motion, errors } = play({ things: [{ id: 'a', part: 'box' }, { id: 'b', part: 'box', at: [-6, 0, 0] }], moves: [{ who: 'b', do: 'moveNear', target: 'a' }, { who: 'a', do: 'hop', when: 'b.arrives + 0.5' }, { who: 'b', do: 'moveAway', target: 'a' }] });
  assert.deepEqual(errors, []);
  assert.ok(Math.abs(motion.events['a.starts'] - motion.events['b.arrives'] - 0.5) < 0.02);
  near(at('b', motion.events['b.arrives']), [-1, 0, 0]);
  assert.ok(at('b')[0] < -3);
});

test('a move that waits for nothing is an error', () => {
  const { errors } = play({ things: [{ id: 'a', part: 'box' }], moves: [{ who: 'a', do: 'hop', when: 'b.arrives' }] });
  assert.match(errors[0], /moves\[0\]\.when.*b\.arrives.*never happens/);
});

test('wheels turn as far as they go', () => {
  const { motion, at } = play({ things: [{ id: 'w', part: 'ball', rolls: true }], moves: [{ who: 'w', do: 'moveTo', to: [0, 0, 3 * Math.PI * 0.3], ease: 'linear' }] });
  near(at('w'), [0, 0, 2.827]);
  const { rotation } = placeAt(motion.tracks[0].rows, motion.length);
  assert.ok(Math.abs(Math.abs(rotation[0]) - 1) < 0.02, 'one and a half turns');
});

test('bodies fall, stack and are knocked over', () => {
  const tower = Array.from({ length: 6 }, (_, index) => ({ id: `b${index}`, part: 'brick', at: [0, index * 0.2, 0], body: 'solid' }));
  near(play({ things: tower, length: 4 }).at('b5'), [0, 1, 0]);
  const fall = play({ things: [{ id: 'x', part: 'ball', at: [0, 3, 0], body: 'solid', bounce: 0 }] });
  near(fall.at('x'), [0, 0, 0]);
  const hit = play({ things: [{ id: 'pin', part: 'pin', body: 'solid' }, { id: 'ball', part: 'ball', at: [0, 0, 3], body: 'heavy' }], moves: [{ who: 'ball', do: 'push', target: 'pin', speed: 'fast' }] });
  assert.ok(hit.motion.events['pin.falls'] >= hit.motion.events['ball.hits']);
});

test('one thing attracts another', () => {
  const { at, motion } = play({ things: [{ id: 'apple', part: 'ball' }, { id: 'lemon', part: 'ball', at: [3, 0, 0] }], moves: [{ who: 'apple', do: 'attract', target: 'lemon' }] });
  assert.ok(motion.events['lemon.hits'] > 0);
  assert.ok(at('lemon')[0] < 0.75);
});

test('the same scene always gives the same numbers', () => {
  const scene = { things: [{ id: 'a', part: 'ball', at: [0.1, 2, 0], body: 'solid' }, { id: 'b', part: 'brick', body: 'solid' }] };
  assert.deepEqual(play(scene).motion, play(scene).motion);
});
