// Copies the GPU makes itself. Instead of drawing twelve spokes, a point is turned back to the place of the first spoke, and
// only the two nearest copies are looked at. That costs the same for 5 copies and for 200.
import { add, cross, dot, rotate, stretch, subtract, unit } from './pose.js';
import { placed } from './shapes.js';

/** @typedef {import('./pose.js').Vec3} Vec3 */
/** @typedef {import('./pose.js').Pose} Pose */
/** @typedef {import('./shapes.js').Copies} Copies */
/** @typedef {import('./shapes.js').Primitive} Primitive */

/**
 * A rotation around an axis.
 * @param {Vec3} axis of length 1
 * @param {number} angle in radians
 * @returns {import('./pose.js').Quat}
 */
const around = (axis, angle) => [...stretch(axis, Math.sin(angle / 2)), Math.cos(angle / 2)];

/**
 * The direction from the axis of a ring to its first copy. For a solid on the axis any direction does; the shader takes the same.
 * @param {Copies} copies
 * @param {Vec3} at place of the first copy
 * @returns {Vec3}
 */
export function firstWay({ middle, along }, at) {
  const out = subtract(at, middle);
  const flat = subtract(out, stretch(along, dot(out, along)));
  return dot(flat, flat) > 1e-8 ? unit(flat) : unit(cross(along, Math.abs(along[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
}

/**
 * The pose of every copy, relative to the first.
 * @param {Copies} copies
 * @returns {Pose[]}
 */
export function posesOf({ way, count, middle, along }) {
  return Array.from({ length: count }, (_, index) => {
    if (way === 'line') return { at: stretch(along, index), rotation: [0, 0, 0, 1], scale: 1 };
    const rotation = around(along, index * 2 * Math.PI / count);
    return { at: subtract(middle, rotate(rotation, middle)), rotation, scale: 1 };
  });
}

/**
 * A solid with copies as single solids.
 * @param {Primitive} primitive
 * @returns {Primitive[]}
 */
export function writtenOut(primitive) {
  if (!primitive.copies) return [primitive];
  const first = { ...primitive, copies: null };
  return posesOf(primitive.copies).map((pose) => placed(first, pose));
}

/**
 * A point as the two nearest copies see it, moved to the place of the first copy.
 * @param {Copies} copies
 * @param {Vec3} at place of the first copy
 * @param {Vec3} point
 * @returns {[Vec3, Vec3]}
 */
export function nearestTwo(copies, at, point) {
  const { way, count, middle, along } = copies;
  if (way === 'line') {
    const exact = dot(subtract(point, at), along) / dot(along, along);
    const near = Math.min(count - 1, Math.max(0, Math.round(exact)));
    const next = Math.min(count - 1, Math.max(0, near + (exact < near ? -1 : 1)));
    return [subtract(point, stretch(along, near)), subtract(point, stretch(along, next))];
  }
  const out = subtract(point, middle);
  const first = firstWay(copies, at);
  const step = 2 * Math.PI / count;
  const exact = Math.atan2(dot(cross(first, out), along), dot(first, out)) / step;
  const near = Math.round(exact);
  const turned = (/** @type {number} */ index) => add(middle, rotate(around(along, -index * step), out));
  return [turned(near), turned(near + (exact < near ? -1 : 1))];
}
