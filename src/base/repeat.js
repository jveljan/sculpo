// "repeat": many of the same, in a ring or in a line. Parts repeat solids with it, and scenes repeat things.
import { rotate, stretch, subtract } from './pose.js';
import { complain, inside, number, vector, word } from './read.js';

/** @typedef {import('./pose.js').Vec3} Vec3 */
/** @typedef {import('./pose.js').Pose} Pose */
/** @typedef {import('./read.js').Fields} Fields */
/** @typedef {import('./read.js').Place} Place */
/** @typedef {{way: 'ring' | 'line', count: number, middle: Vec3, along: Vec3}} Copies along = the axis of the ring, or one step of the line */

const MOST = 200;

/**
 * A rotation around an axis.
 * @param {Vec3} axis of length 1
 * @param {number} angle in radians
 * @returns {import('../base/pose.js').Quat}
 */
export const around = (axis, angle) => [...stretch(axis, Math.sin(angle / 2)), Math.cos(angle / 2)];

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
 * How a repeat makes its copies.
 * @param {Fields} given
 * @param {Place} place
 * @returns {Copies}
 */
export function copiesIn(given, place) {
  const way = word(given.repeat, /** @type {const} */ (['ring', 'line']), inside(place, '.repeat'));
  const count = Math.round(number(given.count, 2, [1, MOST], inside(place, '.count')));
  if (given.count === undefined) complain(inside(place, '.count'), 'needs the number of copies');
  const axis = word(given.around, /** @type {const} */ (['y', 'x', 'z']), inside(place, '.around'));
  const step = vector(given.step, [1, 0, 0], inside(place, '.step'));
  if (way === 'line' && (given.step === undefined || !step.some(Boolean))) complain(inside(place, '.step'), 'a line needs the step from one copy to the next, [x, y, z]');
  if (way === 'ring' && given.step !== undefined) complain(inside(place, '.step'), 'only a line has a step; a ring needs count and around');
  return { way, count, middle: [0, 0, 0], along: way === 'line' ? step : [axis === 'x' ? 1 : 0, axis === 'y' ? 1 : 0, axis === 'z' ? 1 : 0] };
}
