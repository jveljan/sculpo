import test from 'node:test';
import assert from 'node:assert/strict';
import { rowAt } from '../../base/track.js';
import { RATE, VIEW } from '../../contract.js';
import { compileStage } from '../compile.js';
import { checkStage } from '../language.js';

const PARTS = [{ name: 'box', box: { middle: /** @type {[number, number, number]} */ ([0, 0.5, 0]), half: /** @type {[number, number, number]} */ ([0.5, 0.5, 0.5]) }, glows: [], spots: {}, body: () => { throw new Error('the stage needs no bodies'); } }];
const still = { id: 'a', part: 0, on: '', rows: Float32Array.of(0, 0, 0, 0, 0, 0, 1, 1, 1, 1) };
const mover = { id: 'b', part: 0, on: '', rows: Float32Array.from(Array.from({ length: 4 * RATE }, (_, row) => [row / RATE * 2, 0, 0, 0, 0, 0, 1, 1, 1, 1]).flat()) };

/**
 * @param {object} raw
 * @returns {{errors: string[], stage: import('../../contract.js').StageData}}
 */
function set(raw) {
  /** @type {string[]} */
  const errors = [];
  return { stage: compileStage(checkStage(raw, ['a', 'b'], { path: 'stage', errors }), { parts: PARTS, tracks: [still, mover], length: 4 }), errors };
}

test('a camera frames a thing that stands still, and stands still too', () => {
  const { stage, errors } = set({ cameras: { close: { frame: 'a' } } });
  assert.deepEqual(errors, []);
  assert.equal(stage.cameras[0].rows.length, VIEW);
  assert.ok(Math.abs(stage.cameras[0].rows[1] - 0.5) < 0.1 && stage.cameras[0].rows[5] > 1.5);
});

test('a camera follows a thing that moves, and "all" shows the whole way', () => {
  const { stage } = set({ cameras: { follow: { frame: 'b' }, all: { frame: 'all' } } });
  assert.ok(Math.abs(rowAt(stage.cameras[0].rows, VIEW, 2)[0] - 4) < 0.3);
  assert.equal(stage.cameras[1].rows.length, VIEW);
  assert.ok(stage.cameras[1].rows[5] > stage.cameras[0].rows[5]);
});

test('mistakes are named with their place', () => {
  assert.match(set({ cameras: { x: { frame: 'nobody' } } }).errors[0], /stage\.cameras\.x\.frame.*nobody/);
  assert.match(set({ light: { look: 'disco' } }).errors[0], /stage\.light\.look.*disco/);
});
