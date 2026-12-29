// The engine without a GPU: checking, timeline, packing, camera and lamps.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as shaders from '../src/render/shaders.js';
import { checkScene } from '../src/scene.js';
import { momentAt } from '../src/timeline.js';
import { packScene, unfolded, TEXELS, WIDTH } from '../src/shape/pack.js';
import { fieldOf, solidBox } from '../src/shape/field.js';
import { eyeOf, lampsOf, LAMPS } from '../src/render/views.js';

const SOURCE = path.join(import.meta.dirname, '..', 'src');
const EXAMPLES = path.join(import.meta.dirname, '..', 'examples');
const BALL = { shape: 'ball', size: 1, material: 'm' };

test('every example passes the check and shows something', () => {
  const names = fs.readdirSync(EXAMPLES);
  assert.ok(names.includes('robot.json') && names.includes('planets.json'));
  names.forEach((name) => {
    const { errors, scene } = checkScene(JSON.parse(fs.readFileSync(path.join(EXAMPLES, name), 'utf8')));
    assert.deepEqual(errors, [], name);
    assert.ok(momentAt(scene, 1).things.length > 0, name);
  });
});

const MODULES = ['base', 'shape', 'motion', 'stage', 'render'];

test('the engine imports nothing but itself, and a module only itself and the base', () => {
  const names = fs.readdirSync(SOURCE, { recursive: true, encoding: 'utf8' }).map((name) => name.replaceAll('\\', '/')).filter((name) => name.endsWith('.js'));
  assert.deepEqual([...new Set(names.filter((name) => name.includes('/')).map((name) => name.split('/')[0]))].toSorted(), MODULES.toSorted());
  names.forEach((name) => {
    const [folder, inside] = [path.posix.dirname(name), name.includes('/')];
    [...fs.readFileSync(path.join(SOURCE, name), 'utf8').matchAll(/^(?:import|export)\b[^'"]*?\bfrom\s+['"]([^'"]+)['"]|^import\s+['"]([^'"]+)['"]/gm)].forEach(([, from, bare]) => {
      const target = path.posix.join(folder, from ?? bare);
      assert.match(from ?? bare, /^\.{1,2}\//, name);
      assert.ok(names.includes(target), `${name} imports ${target}`);
      if (inside) assert.ok([folder, 'base'].includes(path.posix.dirname(target)), `${name} may not import ${target}`);
    });
  });
});

test('mistakes are named with their place', () => {
  const { ok, errors } = checkScene({
    materials: { red: { color: 'red' } },
    parts: { cup: [{ shape: 'tube', size: 1, material: 'red' }, { shape: 'box', size: [1, 2], material: 'blue' }] },
    things: [{ id: 'a', part: 'cap', on: 'b' }, { id: 'b', colour: 1 }], cues: [{ who: 'c', to: { orbit: 1 } }],
  });
  assert.equal(ok, false);
  ['materials.red.color', 'parts.cup[0].shape', 'parts.cup[1].size', 'parts.cup[1].material', 'things[0].part', 'things[0].on', 'things[1]: unknown field "colour"', 'cues[0].who', 'cues[0].to: unknown field "orbit"']
    .forEach((expected) => assert.ok(errors.some((/** @type {string} */ error) => error.startsWith(expected)), `${expected} in\n${errors.join('\n')}`));
});

test('junk never throws', () => {
  [null, 4, 'scene', [], { parts: [] }, { parts: { a: 3 } }, { things: [null] }, { cues: [7], light: 3 }].forEach((junk) => assert.equal(typeof checkScene(junk).ok, 'boolean'));
});

test('a child moves with its parent, and cues end where they say', () => {
  const { scene } = checkScene({
    materials: { m: {} }, parts: { p: [BALL] },
    things: [{ id: 'car', turn: [0, 90, 0] }, { id: 'wheel', part: 'p', on: 'car', at: [0, 0, 2] }],
    cues: [{ who: 'car', at: 1, for: 2, to: { at: [10, 0, 0] } }],
  });
  const place = (/** @type {number} */ second) => momentAt(scene, second).things[0].pose.at.map((/** @type {number} */ value) => Math.round(value * 1000) / 1000);
  assert.deepEqual([place(0), place(2), place(9)], [[2, 0, 0], [7, 0, 0], [12, 0, 0]]);
});

test('a part is packed into rows with a box that holds it', () => {
  const { scene } = checkScene({ materials: { m: {} }, parts: { a: [BALL], b: [{ shape: 'box', size: [2, 4, 6], at: [3, 0, 0], mirror: true, material: 'm' }] } });
  const packed = packScene(scene);
  const box = packed.parts.get('b');
  assert.equal(packed.texels.length, WIDTH * 4);
  assert.equal(box.first, 1);
  assert.equal(packed.texels[TEXELS * 4], 128);
  assert.ok(box.half[0] >= 4 && box.half[1] >= 2 && box.half[2] >= 3 && Math.abs(box.middle[0]) < 1e-9);
});

/**
 * @param {object[]} entries as an agent writes them, material m
 * @returns {import('../src/scene.js').Primitive[]}
 */
const partOf = (entries) => checkScene({ materials: { m: {} }, parts: { p: entries.map((entry) => ({ material: 'm', ...entry })) } }).scene.parts.p;

test('what a cut takes away does not count for the size of a part', () => {
  const hill = partOf([{ shape: 'ball', size: 2 }, { shape: 'box', size: [6, 4, 6], at: [0, -2, 0], op: 'cut' }]);
  const { middle, half } = solidBox(hill);
  assert.ok(Math.abs(middle[1] - half[1]) < 0.05, `bottom at ${middle[1] - half[1]}`);
  assert.ok(Math.abs(middle[1] + half[1] - 2) < 0.05, `top at ${middle[1] + half[1]}`);
});

test('a mirrored solid shows on both sides, wherever it was written', () => {
  const left = fieldOf(partOf([{ shape: 'ball', size: 0.3, at: [-0.6, 0, 0], mirror: true }]));
  assert.ok(left([0.6, 0, 0]) < 0 && left([-0.6, 0, 0]) < 0);
  const across = partOf([{ shape: 'box', size: [1.2, 0.2, 0.2], at: [0.3, 0, 0], turn: [0, 0, 35], mirror: true }]);
  assert.equal(unfolded(across).length, 2, 'a turned one that reaches over the middle is written out');
  const end = [0.3 - Math.cos(35 * Math.PI / 180) * 0.5, -Math.sin(35 * Math.PI / 180) * 0.5, 0];
  assert.ok(fieldOf(across)(end) < 0 && fieldOf(across)([-end[0], end[1], 0]) < 0, 'and keeps its far end');
});

test('the strongest glowing things become lamps, where the thing stands', () => {
  const { scene } = checkScene({
    materials: { m: {}, lamp: { color: '#ffffff', glow: 2 } }, parts: { dull: [BALL], lamp: [{ shape: 'ball', size: 0.5, at: [1, 0, 0], mirror: true, material: 'lamp' }] },
    things: [{ id: 'dull', part: 'dull' }, { id: 'big', part: 'lamp', at: [0, 5, 0], scale: 2 }, ...Array.from({ length: 10 }, (_, index) => ({ id: `small ${index}`, part: 'lamp', at: [index, 0, 0] }))],
  });
  const lamps = lampsOf(momentAt(scene, 0), packScene(scene));
  assert.equal(lamps.count, LAMPS);
  assert.deepEqual([...lamps.places.slice(0, 6)], [2, 5, 0, -2, 5, 0]);
  assert.ok(lamps.lights[0] > lamps.lights[6] * 3);
});

test('the camera looks at its point: that point lands in the middle of the screen', () => {
  const { view } = eyeOf({ look: [1, 2, 3], orbit: 30, tilt: 20, distance: 7, fov: 38 }, 1600, 900);
  const at = [0, 1, 3].map((row) => view[row] * 1 + view[4 + row] * 2 + view[8 + row] * 3 + view[12 + row]);
  assert.ok(Math.abs(at[0]) < 1e-9 && Math.abs(at[1]) < 1e-9 && Math.abs(at[2] - 7) < 1e-9, at.join(' '));
});

test('the shaders look nothing up in a constant table: Chrome on an Adreno 840 loses every thing in a large picture then', () => {
  Object.entries(shaders).forEach(([name, source]) => { if (typeof source === 'string') assert.doesNotMatch(source, /const \w+ \w+\[/, name); });
});
