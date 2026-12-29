import test from 'node:test';
import assert from 'node:assert/strict';
import { VERTEX } from '../../contract.js';
import { compileShape } from '../compile.js';
import { fieldOf, singles, solidsOf } from '../field.js';
import { checkShape } from '../language.js';

const MATERIALS = { m: { color: '#808080' }, red: { color: '#ff0000' } };

/**
 * @param {unknown[]} part
 * @returns {{shapes: import('../language.js').Shapes, errors: string[], data: import('../../contract.js').ShapeData}}
 */
function made(part) {
  /** @type {string[]} */
  const errors = [];
  const shapes = checkShape({ materials: MATERIALS, parts: { p: part } }, { path: 'shape', errors });
  return { shapes, errors, data: compileShape(shapes) };
}

/**
 * The volume inside triangles; it is only right when they are closed and all face outwards.
 * @param {import('../../contract.js').Mesh} mesh
 * @returns {number}
 */
function volumeOf({ vertices, triangles }) {
  let sum = 0;
  for (let index = 0; index < triangles.length; index += 3) {
    const [a, b, c] = [0, 1, 2].map((step) => vertices.subarray(triangles[index + step] * VERTEX, triangles[index + step] * VERTEX + 3));
    sum += (a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
  }
  return sum;
}

const CASES = [
  ['box', [{ shape: 'box', size: [1, 2, 3] }], 6], ['ball', [{ shape: 'ball', size: 1 }], 4.19], ['cylinder', [{ shape: 'cylinder', size: [1, 2] }], 6.28], ['cone', [{ shape: 'cone', size: [1, 2, 0] }], 2.09],
  ['capsule', [{ shape: 'capsule', size: [0.5, 1] }], 1.31], ['ring', [{ shape: 'ring', size: [1, 0.2] }], 0.79], ['egg', [{ shape: 'egg', size: [1, 0.5, 0.7] }], 1.47], ['outline', [{ outline: [[0, 0], [2, 0], [2, 1], [0, 1]], depth: 0.5 }], 1],
  ['turned', [{ turned: [[1, 0], [1, 2]] }], 6.28], ['cut', [{ shape: 'box', size: [2, 2, 2] }, { shape: 'box', size: [1, 1, 4], op: 'cut' }], 6], ['keep', [{ shape: 'box', size: [2, 2, 2] }, { shape: 'box', size: [1, 1, 4], op: 'keep' }], 2],
];

test('triangles lie on the surface, face outwards and enclose the right volume', () => {
  CASES.forEach(([name, part, volume]) => {
    const { errors, data, shapes } = made(/** @type {object[]} */ (part).map((entry) => ({ material: 'm', ...entry })));
    assert.deepEqual(errors, [], String(name));
    const mesh = data.mesh(0);
    const away = fieldOf(solidsOf(singles(shapes.parts.p)));
    for (let index = 0; index < mesh.vertices.length; index += VERTEX) assert.ok(Math.abs(away(mesh.vertices[index], mesh.vertices[index + 1], mesh.vertices[index + 2])) < 0.03, `${name} leaves its surface`);
    assert.ok(Math.abs(volumeOf(mesh) / Number(volume) - 1) < 0.04, `${name} encloses ${volumeOf(mesh)}, not ${volume}`);
  });
});

test('paint colors only what lies inside it', () => {
  const { vertices } = made([{ shape: 'ball', size: 1, material: 'm' }, { shape: 'box', size: [4, 4, 4], at: [2.3, 0, 0], op: 'paint', material: 'red' }]).data.mesh(0);
  for (let index = 0; index < vertices.length; index += VERTEX) {
    const [x, red, green] = [vertices[index], vertices[index + 6], vertices[index + 7]];
    if (x > 0.35) assert.ok(red > 0.9 && green < 0.1);
    if (x < 0.25) assert.ok(Math.abs(red - green) < 0.01);
  }
});

test('entries are placed against each other, and spots with them', () => {
  const { data, errors } = made([{ name: 'body', shape: 'box', size: [2, 1, 1], at: [0, 0.5, 0], material: 'm' }, { name: 'head', shape: 'ball', size: 0.5, next: 'body', side: 'top', sink: 0.1, material: 'm' }, { spot: 'hat', next: 'head', side: 'top' }]);
  assert.deepEqual(errors, []);
  assert.ok(Math.abs(data.parts[0].spots.hat.at[1] - 1.9) < 1e-9);
  assert.ok(Math.abs(data.parts[0].box.middle[1] + data.parts[0].box.half[1] - 1.9) < 1e-9);
});

test('mistakes are named with their place', () => {
  const { errors } = made([{ shape: 'blob', size: 1, material: 'm' }, { shape: 'ball', size: 1, material: 'gold' }, { shape: 'ball', size: 1, next: 'nobody', material: 'm' }]);
  assert.match(errors.join('\n'), /shape\.parts\.p\[0\]\.shape.*blob/);
  assert.match(errors.join('\n'), /p\[1\]\.material.*gold/);
  assert.match(errors.join('\n'), /p\[2\]\.next.*nobody/);
});

test('a body weighs what it encloses, and a plain ball stays a ball', () => {
  const ball = made([{ shape: 'ball', size: 0.5, at: [0, 0.5, 0], material: 'm' }]).data.parts[0].body();
  assert.equal(ball.ball, 0.5);
  assert.ok(Math.abs(ball.volume - 0.52) < 0.04);
  assert.deepEqual(ball.middle, [0, 0.5, 0]);
});
