// Vectors, rotations and poses. Pure functions, no DOM. A pose places something: point, rotation, one uniform scale.

/** @typedef {[number, number, number]} Vec3 */
/** @typedef {[number, number, number, number]} Quat x, y, z, w */
/** @typedef {{at: Vec3, rotation: Quat, scale: number}} Pose */

const RADIANS = Math.PI / 180;

/** @type {Pose} */
export const REST = { at: [0, 0, 0], rotation: [0, 0, 0, 1], scale: 1 };

/**
 * @param {Vec3} a
 * @param {Vec3} b
 * @returns {Vec3}
 */
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

/**
 * @param {Vec3} a
 * @param {Vec3} b
 * @returns {Vec3}
 */
export const subtract = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

/**
 * @param {Vec3} a
 * @param {number} factor
 * @returns {Vec3}
 */
export const stretch = (a, factor) => [a[0] * factor, a[1] * factor, a[2] * factor];

/**
 * @param {Vec3} a
 * @param {Vec3} b
 * @returns {number}
 */
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/**
 * @param {Vec3} a
 * @param {Vec3} b
 * @returns {Vec3}
 */
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/**
 * @param {Vec3} a
 * @returns {Vec3}
 */
export const unit = (a) => stretch(a, 1 / (Math.hypot(a[0], a[1], a[2]) || 1));

/**
 * Linear step from one number to another.
 * @param {number} from
 * @param {number} to
 * @param {number} share 0..1
 * @returns {number}
 */
export const mix = (from, to, share) => from + (to - from) * share;

/**
 * @param {Vec3} from
 * @param {Vec3} to
 * @param {number} share 0..1
 * @returns {Vec3}
 */
export const mixVec = (from, to, share) => [mix(from[0], to[0], share), mix(from[1], to[1], share), mix(from[2], to[2], share)];

/**
 * Rotation a after rotation b.
 * @param {Quat} a
 * @param {Quat} b
 * @returns {Quat}
 */
export const turnAfter = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];

/**
 * Rotation from degrees around x, then y, then z.
 * @param {Vec3} degrees
 * @returns {Quat}
 */
export function rotationOf(degrees) {
  const [x, y, z] = degrees.map((angle) => angle * RADIANS / 2);
  return turnAfter([0, 0, Math.sin(z), Math.cos(z)], turnAfter([0, Math.sin(y), 0, Math.cos(y)], [Math.sin(x), 0, 0, Math.cos(x)]));
}

/**
 * Degrees around x, then y, then z for a rotation: the opposite of rotationOf().
 * @param {Quat} rotation
 * @returns {Vec3}
 */
export function turnOf([x, y, z, w]) {
  const rise = Math.max(-1, Math.min(1, 2 * (w * y - z * x)));
  if (Math.abs(rise) > 0.999999) return [2 * Math.atan2(x, w) / RADIANS, rise > 0 ? 90 : -90, 0]; // straight up or down x and z turn the same way
  return [Math.atan2(2 * (w * x + y * z), 1 - 2 * (x * x + y * y)) / RADIANS, Math.asin(rise) / RADIANS, Math.atan2(2 * (w * z + x * y), 1 - 2 * (y * y + z * z)) / RADIANS];
}

/**
 * The rotation that turns "up" to a direction.
 * @param {Vec3} way of length 1
 * @returns {Quat}
 */
export function rotationTo([x, y, z]) {
  if (y < -0.999999) return [1, 0, 0, 0];
  const long = Math.sqrt(2 * (1 + y));
  return [z / long, 0, -x / long, long / 2];
}

/**
 * Rotate a vector.
 * @param {Quat} rotation
 * @param {Vec3} vector
 * @returns {Vec3}
 */
export function rotate(rotation, vector) {
  /** @type {Vec3} */
  const axis = [rotation[0], rotation[1], rotation[2]];
  const twice = stretch(cross(axis, vector), 2);
  return add(add(vector, stretch(twice, rotation[3])), cross(axis, twice));
}

/**
 * The pose of a child that is placed relative to its parent.
 * @param {Pose} parent
 * @param {Pose} child
 * @returns {Pose}
 */
export const within = (parent, child) => ({
  at: add(parent.at, stretch(rotate(parent.rotation, child.at), parent.scale)),
  rotation: turnAfter(parent.rotation, child.rotation),
  scale: parent.scale * child.scale,
});

/**
 * Direction from an orbit angle and a tilt above the ground, in degrees (orbit 0 looks from +z, 90 from +x).
 * @param {number} orbit
 * @param {number} tilt
 * @returns {Vec3}
 */
export const direction = (orbit, tilt) => [
  Math.sin(orbit * RADIANS) * Math.cos(tilt * RADIANS), Math.sin(tilt * RADIANS), Math.cos(orbit * RADIANS) * Math.cos(tilt * RADIANS),
];

/**
 * The smallest upright box around points.
 * @param {Vec3[]} points at least one
 * @returns {{low: Vec3, high: Vec3}}
 */
export const aroundPoints = (points) => points.reduce(({ low, high }, [x, y, z]) => ({
  low: [Math.min(low[0], x), Math.min(low[1], y), Math.min(low[2], z)], high: [Math.max(high[0], x), Math.max(high[1], y), Math.max(high[2], z)],
}), { low: /** @type {Vec3} */ ([Infinity, Infinity, Infinity]), high: /** @type {Vec3} */ ([-Infinity, -Infinity, -Infinity]) });

/**
 * Seconds spread evenly from one to another, both included.
 * @param {number} from
 * @param {number} to
 * @param {number} count at least two; one is enough when both are the same
 * @returns {number[]}
 */
export const spread = (from, to, count) => (to > from ? Array.from({ length: count }, (_, index) => from + (to - from) * index / (count - 1)) : [from]);
