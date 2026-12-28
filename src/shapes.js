// The solids: their sizes, the boxes around them, and moving them about. Pure numbers.
import { add, rotate, stretch, turnAfter } from './pose.js';

/** @typedef {import('./pose.js').Vec3} Vec3 */
/** @typedef {import('./pose.js').Quat} Quat */
/** @typedef {'add' | 'cut' | 'keep' | 'paint' | 'open' | 'close'} Op open and close stand around a group whose cuts stay inside it */
/** @typedef {{way: 'ring' | 'line', count: number, middle: Vec3, along: Vec3}} Copies copies that the GPU makes itself; along = the axis of the ring, or one step of the line */
/**
 * One solid of a checked part. For the shapes with points, `size` is half of the box around them and `points` are relative to its middle.
 * @typedef {{shape: string, size: number[], points: number[][], round: number, at: Vec3, rotation: Quat, mirror: boolean, op: Op, blend: number, material: string, copies: Copies | null}} Primitive
 */
/** @typedef {{low: Vec3, high: Vec3}} Extent */
/** @typedef {{middle: Vec3, half: Vec3}} Box */

/** How many sizes each simple shape takes, and what they mean (this text goes to the agents). */
export const SHAPES = {
  box: ['width', 'height', 'depth'],
  ball: ['radius'],
  cylinder: ['radius', 'height'],
  cone: ['bottom radius', 'height', 'top radius'],
  capsule: ['radius', 'height without caps'],
  ring: ['ring radius', 'tube radius'],
  egg: ['x radius', 'y radius', 'z radius'],
};
export const POINT_SHAPES = ['turned', 'tube', 'outline'];
export const SHAPE_CODE = [...Object.keys(SHAPES), ...POINT_SHAPES];
/** @type {Op[]} */
export const OP_CODE = ['add', 'cut', 'keep', 'paint', 'open', 'close'];
/** @type {Primitive} */
export const PLAIN = { shape: 'box', size: [1, 1, 1], points: [], round: 0, at: [0, 0, 0], rotation: [0, 0, 0, 1], mirror: false, op: 'add', blend: 0, material: '', copies: null };

/**
 * Half the size of the box around an unrotated solid.
 * @param {Primitive} primitive
 * @returns {Vec3}
 */
export function halfSize({ shape, size: [a, b, c] }) {
  if (shape === 'box') return [a / 2, b / 2, c / 2];
  if (shape === 'ball') return [a, a, a];
  if (shape === 'cylinder') return [a, b / 2, a];
  if (shape === 'cone') return [Math.max(a, c), b / 2, Math.max(a, c)];
  if (shape === 'capsule') return [a, b / 2 + a, a];
  if (shape === 'ring') return [a + b, b, a + b];
  return [a, b, c];
}

/**
 * Low and high corner of one solid in part space, without its mirror image and its copies.
 * @param {Primitive} primitive
 * @returns {Extent}
 */
export function extentOf(primitive) {
  const half = halfSize(primitive);
  const columns = [rotate(primitive.rotation, [half[0], 0, 0]), rotate(primitive.rotation, [0, half[1], 0]), rotate(primitive.rotation, [0, 0, half[2]])];
  const side = (/** @type {number} */ axis) => {
    const [across, along, deep] = columns.map((column) => Math.abs(column[axis]));
    if (['box', 'tube', 'outline'].includes(primitive.shape)) return across + along + deep;
    return primitive.shape === 'ball' || primitive.shape === 'egg' ? Math.hypot(across, along, deep) : along + Math.hypot(across, deep); // the others are round around y
  };
  const [x, y, z] = primitive.at;
  return { low: [x - side(0), y - side(1), z - side(2)], high: [x + side(0), y + side(1), z + side(2)] };
}

/**
 * The mirror image of a solid, at the other side of x = 0.
 * @param {Primitive} primitive
 * @returns {Primitive}
 */
export function reflected(primitive) {
  /** @type {(vector: Vec3) => Vec3} */
  const flip = ([across, up, deep]) => [-across, up, deep];
  const [x, y, z, w] = primitive.rotation;
  const { copies } = primitive;
  return {
    ...primitive, at: flip(primitive.at), rotation: [x, -y, -z, w],
    points: primitive.shape === 'turned' ? primitive.points : primitive.points.map(([first, ...others]) => [-first, ...others]),
    copies: copies && { ...copies, middle: flip(copies.middle), along: flip(copies.along) },
  };
}

/**
 * A mirrored solid as two plain ones.
 * @param {Primitive} primitive
 * @returns {Primitive[]}
 */
export function bothSides(primitive) {
  if (!primitive.mirror) return [primitive];
  const single = { ...primitive, mirror: false };
  return [single, reflected(single)];
}

/**
 * Move, turn and scale a solid.
 * @param {Primitive} primitive without mirror, unless the pose keeps x = 0 in its place
 * @param {import('./pose.js').Pose} pose
 * @returns {Primitive}
 */
export function placed(primitive, { at, rotation, scale }) {
  const { copies } = primitive;
  return {
    ...primitive, at: add(at, stretch(rotate(rotation, primitive.at), scale)), rotation: turnAfter(rotation, primitive.rotation),
    size: primitive.size.map((side) => side * scale), points: primitive.points.map((point) => point.map((side) => side * scale)),
    round: primitive.round * scale, blend: primitive.blend * scale,
    copies: copies && { ...copies, middle: add(at, stretch(rotate(rotation, copies.middle), scale)), along: stretch(rotate(rotation, copies.along), copies.way === 'line' ? scale : 1) },
  };
}

/**
 * The box around several corners.
 * @param {Extent[]} extents
 * @returns {Box}
 */
export function boxOf(extents) {
  if (!extents.length) return { middle: [0, 0, 0], half: [0, 0, 0] };
  const low = (/** @type {number} */ axis) => Math.min(...extents.map((extent) => extent.low[axis]));
  const high = (/** @type {number} */ axis) => Math.max(...extents.map((extent) => extent.high[axis]));
  return {
    middle: [(low(0) + high(0)) / 2, (low(1) + high(1)) / 2, (low(2) + high(2)) / 2],
    half: [(high(0) - low(0)) / 2, (high(1) - low(1)) / 2, (high(2) - low(2)) / 2],
  };
}
