// The distance field of a whole part on the CPU, and what follows from it: how large a part is after its cuts, and whether
// copies may be left to the GPU.
import { boxOf, extentOf } from './shapes.js';
import { copyDistance, melted, solidDistance } from './distance.js';
import { writtenOut } from './copies.js';
import { boxAround, reachOf, rowsOf } from './pack.js';

/** @typedef {import('./shapes.js').Primitive} Primitive */
/** @typedef {import('./shapes.js').Extent} Extent */
/** @typedef {import('./shapes.js').Box} Box */
/** @typedef {import('../base/pose.js').Vec3} Vec3 */
/** @typedef {import('./distance.js').Distance} Distance */
/** @typedef {{distance: number, held: number}} Walk held = the distance outside of an open group */

const SAMPLES = 14; // points along each side of a solid that a cut may have changed
const FAR = 1e9;

/**
 * One step of the walk over the solids of a part.
 * @param {Walk} walk
 * @param {{primitive: Primitive, away: Distance}} solid
 * @param {Vec3} point
 * @returns {Walk}
 */
function step({ distance, held }, { primitive: { op, blend }, away }, point) {
  if (op === 'paint') return { distance, held };
  if (op === 'open') return { distance: FAR, held: distance };
  if (op === 'close') return { distance: melted(held, distance, blend), held: FAR };
  if (op === 'add') return { distance: melted(distance, away(point), blend), held };
  return { distance: -melted(-distance, op === 'cut' ? away(point) : -away(point), blend), held };
}

/**
 * @param {Primitive[]} primitives
 * @returns {Distance} distance to the part, negative inside
 */
export function fieldOf(primitives) {
  const solids = rowsOf(primitives).map(({ primitive, second }) => ({ primitive, away: copyDistance(primitive, second) }));
  return (point) => solids.reduce((walk, solid) => step(walk, solid, point), { distance: FAR, held: FAR }).distance;
}

/**
 * An even grid of points in a box.
 * @param {Box} box
 * @param {number} count points along each side
 * @returns {Vec3[]}
 */
function gridIn({ middle, half }, count) {
  const steps = Array.from({ length: count }, (_, index) => (index + 0.5) / count * 2 - 1);
  return steps.flatMap((x) => steps.flatMap((y) => steps.map((z) => /** @type {Vec3} */ ([middle[0] + half[0] * x, middle[1] + half[1] * y, middle[2] + half[2] * z])))); // three numbers
}

/**
 * Whether the two nearest copies are enough for this solid. Copies that reach over each other or lie off their own line can
 * need more; then they are written out one by one. Blends are left out: copies melt with their nearest neighbor only.
 * @param {Primitive} primitive with copies
 * @returns {boolean}
 */
export function foldsWell(primitive) {
  if (!primitive.copies || primitive.copies.count < 4) return false;
  const [first, second] = [copyDistance(primitive, false), copyDistance(primitive, true)];
  const every = writtenOut(primitive).map(solidDistance);
  const { middle, half } = boxOf([extentOf(primitive)]);
  const wide = Math.max(...half);
  const around = { middle, half: /** @type {Vec3} */ (half.map((side) => side + wide * 0.4)) }; // three sides
  return gridIn(around, 7).every((point) => {
    const exact = Math.min(...every.map((away) => away(point)));
    return Math.abs(Math.min(first(point), second(point)) - exact) <= 0.05 * Math.abs(exact) + 0.004 * wide;
  });
}

/**
 * What is left of one solid in the finished part. A point inside the part has at least its own distance of solid around it.
 * @param {Distance} field
 * @param {Extent} reach
 * @returns {Extent[]} empty when nothing is left
 */
function leftOf(field, reach) {
  const deepest = gridIn(boxOf([reach]), SAMPLES).map((point) => ({ point, deep: -field(point) })).filter(({ deep }) => deep > 0);
  if (!deepest.length) return [];
  const low = (/** @type {number} */ axis) => Math.max(reach.low[axis], deepest.reduce((least, { point, deep }) => Math.min(least, point[axis] - deep), Infinity));
  const high = (/** @type {number} */ axis) => Math.min(reach.high[axis], deepest.reduce((most, { point, deep }) => Math.max(most, point[axis] + deep), -Infinity));
  return [{ low: [low(0), low(1), low(2)], high: [high(0), high(1), high(2)] }];
}

/**
 * The box around what is really left of a part. boxAround() is fast but counts what a cut takes away: a hill that is cut off
 * at the ground would seem to reach below it.
 * @param {Primitive[]} primitives
 * @returns {Box}
 */
export function solidBox(primitives) {
  const removes = (/** @type {Primitive} */ { op }) => op === 'cut' || op === 'keep';
  if (!primitives.some(removes)) return boxAround(primitives);
  const field = fieldOf(primitives);
  const extents = primitives.flatMap((primitive, index) => {
    if (primitive.op !== 'add') return [];
    const single = writtenOut(primitive).flatMap(reachOf);
    return primitives.slice(index + 1).some(removes) ? single.flatMap((reach) => leftOf(field, reach)) : single;
  });
  return extents.length ? boxOf(extents) : boxAround(primitives);
}
