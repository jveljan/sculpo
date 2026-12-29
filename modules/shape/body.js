// What physics needs to know about a part, all from its distance field: the same field that draws it decides what it touches, so
// a ball can lie in a bowl and roll through a pipe.
import { stretch, subtract } from '../base/pose.js';
import { VERTEX } from '../contract.js';
import { slopeOf } from './distance.js';
import { fieldOf, singles, solidBox, solidsOf } from './field.js';

/** @typedef {import('../base/pose.js').Vec3} Vec3 */

const POINTS = 30; // on the surface; corners come first
const GRID = 14; // along each side, to weigh it

/**
 * Points that lie as far from each other as they can.
 * @param {Vec3[]} all
 * @param {Vec3} middle
 * @returns {Vec3[]}
 */
function spreadOut(all, middle) {
  const far = all.map(([x, y, z]) => (x - middle[0]) ** 2 + (y - middle[1]) ** 2 + (z - middle[2]) ** 2);
  /** @type {Vec3[]} */
  const chosen = [];
  let next = far.indexOf(Math.max(...far));
  const near = all.map(() => Infinity);
  while (chosen.length < Math.min(POINTS, all.length)) {
    const [px, py, pz] = all[next];
    chosen.push(all[next]);
    let best = 0;
    all.forEach(([x, y, z], index) => { near[index] = Math.min(near[index], (x - px) ** 2 + (y - py) ** 2 + (z - pz) ** 2); if (near[index] > near[best]) best = index; });
    if (near[best] < 1e-8) break;
    next = best;
  }
  return chosen;
}

/**
 * @param {import('./shapes.js').Primitive[]} primitives
 * @param {import('../contract.js').Mesh} mesh of the same part
 * @returns {import('../contract.js').Body}
 */
export function bodyOf(primitives, { vertices }) {
  const every = singles(primitives);
  const away = fieldOf(solidsOf(every));
  const { middle: center, half } = solidBox(primitives);
  const cell = half.map((side) => 2 * side / GRID);
  const inside = Array.from({ length: GRID ** 3 }, (_, index) => /** @type {Vec3} */ ([index % GRID, Math.floor(index / GRID) % GRID, Math.floor(index / GRID ** 2)].map((step, axis) => center[axis] - half[axis] + (step + 0.5) * cell[axis]))).filter((point) => away(...point) < 0); // three numbers each
  const points = inside.length ? inside : [center];
  const middle = /** @type {Vec3} */ ([0, 1, 2].map((axis) => points.reduce((sum, point) => sum + point[axis], 0) / points.length)); // three numbers
  const wide = [0, 1, 2].map((axis) => points.reduce((sum, point) => sum + (point[axis] - middle[axis]) ** 2, 0) / points.length + cell[axis] ** 2 / 12);
  const single = every.length === 1 && every[0].shape === 'ball' && every[0].op === 'add' ? every[0] : null;
  const step = Math.max(1, Math.floor(vertices.length / VERTEX / 2500)); // a few thousand candidates are plenty
  const corners = Array.from({ length: Math.floor(vertices.length / VERTEX / step) }, (_, index) => /** @type {Vec3} */ ([0, 1, 2].map((axis) => vertices[index * step * VERTEX + axis]))).filter((point) => Math.abs(away(...point)) < 0.01 * Math.max(...half)); // three numbers; what lies inside another solid is left out
  const skin = Math.min(...half) * 0.08;
  // At the very edge of a box it is unclear which way another box should be pushed; a little further in it is not.
  const under = (/** @type {Vec3} */ point) => Array.from({ length: 5 }).reduce((/** @type {Vec3} */ at) => { const deep = away(...at) + skin; return deep > 0 ? subtract(at, stretch(slopeOf(away, at, skin * 0.05), deep)) : at; }, point);
  return {
    ball: single ? single.size[0] : 0, points: single ? [] : spreadOut(corners, middle).map(under), skin, away, middle: single ? single.at : middle,
    volume: points.length * cell[0] * cell[1] * cell[2], spin: [wide[1] + wide[2], wide[0] + wide[2], wide[0] + wide[1]],
  };
}
