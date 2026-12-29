// Placing in words: beside, on top of, as tall as. The sizes come from the shapes, so the agent never has to know them.
import { add, rotate, rotationOf, turnAfter } from '../base/pose.js';
import { complain, inside, number, word } from '../base/read.js';
import { gap, long } from '../base/far.js';

/** @typedef {import('../base/pose.js').Vec3} Vec3 */
/** @typedef {import('../base/pose.js').Quat} Quat */
/** @typedef {import('../base/read.js').Fields} Fields */
/** @typedef {import('../base/read.js').Place} Place */
/** @typedef {import('../contract.js').Box} Box */
/** @typedef {'right' | 'left' | 'front' | 'behind' | 'top'} Side */
/** @typedef {{near: string, side: Side, gap: import('../base/far.js').Gap, tall: number, as: string}} Placing near = '' for a plain place; tall = height in units, or times the height of `as`; 0 = as the part was made */
/** @typedef {{at: Vec3, rotation: Quat, scale: number}} Own */

export const PLACING = ['near', 'side', 'gap', 'tall', 'as'];
/** @type {Side[]} */
const SIDES = ['right', 'left', 'front', 'behind', 'top'];
/** @type {Record<Side, Vec3>} */
const WAYS = { right: [1, 0, 0], left: [-1, 0, 0], front: [0, 0, 1], behind: [0, 0, -1], top: [0, 1, 0] };

/**
 * @param {Fields} given a thing as it was written
 * @param {(id: string) => boolean} earlier whether this thing was listed before, on the same carrier
 * @param {Place} place
 * @returns {Placing}
 */
export function placing(given, earlier, place) {
  const known = (/** @type {string} */ name) => {
    if (given[name] === undefined) return '';
    if (typeof given[name] === 'string' && earlier(given[name])) return given[name];
    complain(inside(place, `.${name}`), `${JSON.stringify(given[name])} must be a thing listed before this one, with the same "on"`);
    return '';
  };
  const as = known('as');
  return { near: known('near'), side: word(given.side, SIDES, inside(place, '.side')), gap: gap(given.gap, given.side === 'top' ? 'touching' : 'close', inside(place, '.gap')), tall: number(given.tall, as ? 1 : 0, [0.001, 1000], inside(place, '.tall')), as };
}

/**
 * The box of a placed part, along the axes around it.
 * @param {Own} own
 * @param {Box} box
 * @returns {Box}
 */
export function boxAt({ at, rotation, scale }, { middle, half }) {
  const columns = [rotate(rotation, [half[0], 0, 0]), rotate(rotation, [0, half[1], 0]), rotate(rotation, [0, 0, half[2]])];
  const side = (/** @type {number} */ axis) => scale * columns.reduce((sum, column) => sum + Math.abs(column[axis]), 0);
  const [x, y, z] = rotate(rotation, middle);
  return { middle: add(at, [x * scale, y * scale, z * scale]), half: [side(0), side(1), side(2)] };
}

/**
 * Where a thing starts. Its `at` is added to where the words put it.
 * @param {{at: Vec3, turn: Vec3, scale: number, placing: Placing}} thing
 * @param {Box} box of its part
 * @param {(id: string) => Box} other the box of another thing
 * @param {{at: Vec3, turn: Vec3}} [spot] of what it rides on
 * @returns {Own}
 */
export function placeOf({ at, turn, scale, placing: { near, side, gap: wide, tall, as } }, box, other, spot) {
  const rotation = rotationOf(turn);
  const height = as ? tall * 2 * other(as).half[1] : tall;
  const size = height ? height / Math.max(1e-6, 2 * boxAt({ at: [0, 0, 0], rotation, scale: 1 }, box).half[1]) : scale;
  if (spot) return { at: add(spot.at, rotate(rotationOf(spot.turn), at)), rotation: turnAfter(rotationOf(spot.turn), rotation), scale: size };
  if (!near) return { at, rotation, scale: size };
  const [goal, own, way] = [other(near), boxAt({ at: [0, 0, 0], rotation, scale: size }, box), WAYS[side]];
  const space = long(wide, way.reduce((sum, part, axis) => sum + Math.abs(part) * (goal.half[axis] + own.half[axis]), 0));
  const middle = /** @type {Vec3} */ (way.map((part, axis) => {
    if (part) return goal.middle[axis] + part * (goal.half[axis] + own.half[axis] + space);
    return axis === 1 ? goal.middle[1] - goal.half[1] + own.half[1] : goal.middle[axis]; // beside something: on the same floor
  })); // three numbers
  return { at: /** @type {Vec3} */ (middle.map((part, axis) => part - own.middle[axis] + at[axis])), rotation, scale: size }; // three numbers
}
