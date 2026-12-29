// How much room the things of a scene take, and when. For programs that judge a scene or frame it, not for drawing.
import { add, rotate, stretch } from './pose.js';
import { momentAt } from './timeline.js';
import { boxAround } from './pack.js';
import { solidBox } from './field.js';

/** @typedef {import('./scene.js').Scene} Scene */
/** @typedef {import('./scene.js').Thing} Thing */
/** @typedef {import('./shapes.js').Box} Box */
/** @typedef {import('./shapes.js').Primitive} Primitive */
/** @typedef {import('./pose.js').Vec3} Vec3 */
/** @typedef {import('./pose.js').Pose} Pose */
/** @typedef {{thing: Thing, pose: Pose, corners: Vec3[], low: Vec3, high: Vec3}} Filled the room one thing takes at one moment; corners = of its turned box */

const EFFORT = 1500; // how many solids times solids are measured exactly in one scene; it keeps a server quick
const ENDLESS = 12; // seconds to look at when things only spin

/**
 * The boxes around the parts. A part with cuts is measured exactly while the effort lasts; after that cuts are not subtracted.
 * @param {Record<string, Primitive[]>} parts
 * @returns {Map<string, Box>}
 */
export function boxesOf(parts) {
  return Object.entries(parts).reduce(({ boxes, left }, [name, primitives]) => {
    const effort = primitives.some(({ op }) => op === 'cut' || op === 'keep') ? primitives.length ** 2 : 0;
    boxes.set(name, effort > left ? boxAround(primitives) : solidBox(primitives));
    return { boxes, left: effort > left ? left : left - effort };
  }, { boxes: /** @type {Map<string, Box>} */ (new Map()), left: EFFORT }).boxes;
}

/**
 * The smallest upright box around points.
 * @param {Vec3[]} points at least one
 * @returns {{low: Vec3, high: Vec3}}
 */
export const aroundPoints = (points) => points.reduce(({ low, high }, [x, y, z]) => ({
  low: [Math.min(low[0], x), Math.min(low[1], y), Math.min(low[2], z)], high: [Math.max(high[0], x), Math.max(high[1], y), Math.max(high[2], z)],
}), { low: /** @type {Vec3} */ ([Infinity, Infinity, Infinity]), high: /** @type {Vec3} */ ([-Infinity, -Infinity, -Infinity]) });

/**
 * @param {Box} box
 * @param {Pose} pose
 * @returns {Vec3[]} its eight corners in the scene
 */
const cornersOf = ({ middle, half }, pose) => Array.from({ length: 8 }, (_, corner) => {
  const side = (/** @type {number} */ axis) => middle[axis] + ((corner >> axis) & 1 ? half[axis] : -half[axis]);
  return add(pose.at, stretch(rotate(pose.rotation, [side(0), side(1), side(2)]), pose.scale));
});

/**
 * Where every visible thing is at one second, with the room it takes.
 * @param {Scene} scene
 * @param {Map<string, Box>} boxes
 * @param {number} second
 * @returns {Filled[]} in the order of the scene
 */
export function filledAt(scene, boxes, second) {
  const seen = scene.things.filter(({ part }) => part);
  return momentAt(scene, second).things.map(({ part, pose }, index) => {
    const corners = cornersOf(boxes.get(part) ?? { middle: [0, 0, 0], half: [0, 0, 0] }, pose);
    return { thing: seen[index], pose, corners, ...aroundPoints(corners) };
  });
}

/**
 * @param {Scene} scene
 * @returns {number} how many seconds of it are worth looking at; 0 when nothing moves
 */
export const secondsOf = (scene) => scene.length || (scene.things.some(({ spin }) => spin.some(Boolean)) ? ENDLESS : 0);

/**
 * Seconds spread evenly from one to another, both included.
 * @param {number} from
 * @param {number} to
 * @param {number} count at least two; one is enough when both are the same
 * @returns {number[]}
 */
export const spread = (from, to, count) => (to > from ? Array.from({ length: count }, (_, index) => from + (to - from) * index / (count - 1)) : [from]);
