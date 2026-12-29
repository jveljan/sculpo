// The camera that frames itself, and the review that measures what the checker cannot say.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { checkScene } from '../src/scene.js';
import { reviewScene } from '../src/review.js';
import { boxesOf, filledAt } from '../src/extent.js';
import { eyeOf } from '../src/views.js';
import { momentAt } from '../src/timeline.js';

const EXAMPLES = path.join(import.meta.dirname, '..', 'examples');
const box = (/** @type {number[]} */ size, /** @type {number[]} */ at) => ({ shape: 'box', size, at, material: 'm' });
const CAR = [box([1, 0.6, 2.4], [0, 0.3, 0])];
const near = { orbit: 20, tilt: 15, frame: 'all' };

/**
 * @param {Record<string, unknown>} more
 * @returns {Record<string, unknown>}
 */
const sceneOf = (more) => ({ materials: { m: {} }, parts: { car: CAR }, things: [{ id: 'car', part: 'car' }], camera: near, ...more });

/**
 * How far out the corners of a thing are drawn, at worst (1 = the edge of the picture).
 * @param {unknown} raw
 * @param {{id: string, second: number, width: number, height: number}} view
 * @returns {number}
 */
function reachOf(raw, { id, second, width, height }) {
  const { scene, errors } = checkScene(raw);
  assert.deepEqual(errors, []);
  const { view } = eyeOf(momentAt(scene, second).camera, width, height);
  const { corners } = filledAt(scene, boxesOf(scene.parts), second).filter(({ thing }) => thing.id === id)[0];
  return Math.max(...corners.flatMap(([x, y, z]) => {
    const row = (/** @type {number} */ line) => view[line] * x + view[line + 4] * y + view[line + 8] * z + view[line + 12];
    return [Math.abs(row(0) / row(3)), Math.abs(row(1) / row(3))];
  }));
}

test('frame: the thing fills the picture and stays in it, on wide and upright screens', () => {
  const drive = sceneOf({ camera: { ...near, frame: 'car' }, cues: [{ who: 'car', at: 0, for: 4, to: { at: [0, 0, 6] } }, { who: 'camera', at: 1, for: 3, to: { orbit: 60 } }] });
  const reaches = [[900, 600], [400, 800], [1600, 600]].flatMap(([width, height]) => [0, 1.3, 2.6, 4].map((second) => reachOf(drive, { id: 'car', second, width, height })));
  assert.ok(Math.max(...reaches) <= 1, String(reaches));
  assert.ok(Math.max(...reaches) > 0.6, `too far away: ${reaches}`);
});

test('frame: a wide scene uses the width of a wide screen, also halfway to another shot', () => {
  const row = sceneOf({ things: [{ id: 'left', part: 'car', at: [-9, 0, 0] }, { id: 'right', part: 'car', at: [9, 0, 0] }], camera: { orbit: 0, tilt: 15, frame: 'all' }, cues: [{ who: 'camera', at: 2, for: 2, to: { distance: 40 } }] });
  const at = (/** @type {number} */ width, second = 0) => Math.max(...['left', 'right'].map((id) => reachOf(row, { id, second, width, height: 600 })));
  assert.deepEqual([450, 750, 900, 1067, 1200].filter((width) => at(width) > 0.81 || at(width) < 0.7), []);
  assert.ok(at(1067, 3) < at(1067) && Math.abs(at(1067, 4) / at(750, 4) - 750 / 1067) < 0.01); // a distance written by hand is the same in every picture
});

test('frame: a cue can frame another thing, and riders come along', () => {
  const raw = sceneOf({ things: [{ id: 'car', part: 'car' }, { id: 'far', at: [9, 0, 0] }, { id: 'rider', part: 'car', on: 'far', at: [0, 1, 0] }], camera: { ...near, frame: ['car'] }, cues: [{ who: 'camera', at: 1, for: 2, to: { frame: 'far' } }] });
  const { scene } = checkScene(raw);
  assert.ok(Math.abs(scene.camera.look[0]) < 0.01 && Math.abs(Number(scene.cues[0].to.look?.[0]) - 9) < 0.01);
  assert.ok(reachOf(raw, { id: 'rider', second: 3, width: 900, height: 600 }) <= 1);
});

test('frame: mistakes are named', () => {
  const errors = checkScene(sceneOf({ camera: { frame: 'bus', distance: 3 }, cues: [{ who: 'camera', to: { frame: [] } }, { who: 'car', to: { frame: 'car' } }] })).errors.join('\n');
  [/camera\.frame: no thing "bus"/, /camera: frame already sets/, /cues\[0\]\.to\.frame: needs/, /cues\[1\]\.to: unknown field "frame"/].forEach((wanted) => assert.match(errors, wanted));
  assert.match(checkScene(sceneOf({ cues: Array.from({ length: 13 }, (_, at) => ({ who: 'camera', at, to: { frame: 'all' } })) })).errors.join(), /at most 12/);
});

test('review: a head without a neck; far smoke, feet and blended pieces are fine', () => {
  const body = box([0.7, 1, 0.6], [0, 0.8, 0]);
  const legs = { ...box([0.2, 0.3, 0.2], [0.2, 0.15, 0]), mirror: true };
  const warnings = (/** @type {unknown[]} */ ...more) => reviewScene({ materials: { m: {} }, parts: { robot: [legs, body, ...more] } });
  const head = box([0.5, 0.5, 0.5], [0, 1.67, 0]);
  assert.match(warnings(head)[0], /^parts\.robot\[2\]: touches nothing\. It is 0\.12 above parts\.robot\[1\]/);
  assert.deepEqual(warnings(head, { shape: 'cylinder', size: [0.1, 0.4], at: [0, 1.4, 0], material: 'm' }), []);
  assert.deepEqual(warnings({ ...head, blend: 0.3 }), []);
  assert.deepEqual(warnings({ shape: 'ball', size: 0.2, at: [0, 2.5, 0], material: 'm' }), []);
  assert.deepEqual(warnings({ tube: [[0.3, 1, 0], [0.8, 1, 0], [0.8, 0.5, 0]], thick: 0.05, material: 'm' }), []);
});

test('review: things that slide sideways, and wheels on the wrong axle', () => {
  const moves = (/** @type {Record<string, unknown>} */ thing, /** @type {number[]} */ to, /** @type {unknown[]} */ part = CAR) => reviewScene(sceneOf({ parts: { car: part }, things: [{ id: 'car', part: 'car', ...thing }], cues: [{ who: 'car', at: 0, for: 4, to: { at: to } }] }));
  assert.match(moves({}, [6, 0, 0])[0], /thing "car": moves along its short side/);
  assert.deepEqual(moves({}, [0, 0, 6]), []);
  assert.deepEqual(moves({ turn: [0, 90, 0] }, [6, 0, 0]), []);
  assert.deepEqual(moves({ at: [0, 3, 0] }, [6, 3, 0]), [], 'wings are wide');
  const wheel = (/** @type {number[]} */ turn) => [{ shape: 'cylinder', size: [0.4, 0.15], turn, material: 'm' }];
  assert.deepEqual(moves({ at: [0, 0.4, 0], spin: [300, 0, 0] }, [0, 0.4, 6], wheel([0, 0, 90])), []);
  assert.match(moves({ at: [0, 0.4, 0], spin: [300, 0, 0] }, [0, 0.4, 6], wheel([90, 0, 0]))[0], /like a coin/);
});

test('review: under the ground, just above it, and too far away', () => {
  const at = (/** @type {number} */ y) => reviewScene(sceneOf({ things: [{ id: 'car', part: 'car', at: [0, y, 0] }] }));
  assert.match(at(-0.5)[0], /0\.5 of its height 0\.6 is always under the ground/);
  assert.match(at(0.1)[0], /hangs 0\.1 above the ground/);
  assert.deepEqual([at(0), at(3)], [[], []]);
  assert.match(reviewScene(sceneOf({ camera: { distance: 40 } }))[0], /camera: everything together takes only /);
  assert.match(reviewScene(sceneOf({ camera: { look: [0, 1, 80], distance: 5 } }))[0], /nothing is in the picture/);
});

test('review: the examples are fine, but for one basket; junk and errors give nothing', () => {
  const found = fs.readdirSync(EXAMPLES).flatMap((name) => reviewScene(JSON.parse(fs.readFileSync(path.join(EXAMPLES, name), 'utf8'))).map((warning) => `${name} ${warning.split(':')[0]}`));
  assert.deepEqual(found, ['bicycle.json parts.frame[14]']);
  [null, 4, [], { things: [null] }, { parts: { a: 3 } }].forEach((junk) => assert.deepEqual(reviewScene(junk), []));
});

test('a crowded scene is checked and measured in a moment', () => {
  const crowd = sceneOf({ things: Array.from({ length: 512 }, (_, index) => ({ id: `t${index}`, part: 'car', at: [index, 0, 0], spin: [0, 9, 0] })), cues: Array.from({ length: 12 }, (_, index) => ({ who: 'camera', at: index * 9, to: { frame: 'all' } })) });
  const began = performance.now();
  reviewScene(crowd);
  assert.ok(performance.now() - began < 8000, `${performance.now() - began} ms`);
});
