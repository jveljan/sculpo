// How far a point is from a solid: the same formulas as the ray shader, on the CPU. Building triangles asks this millions of
// times, so every solid becomes one function of three numbers that creates no arrays. Keep the formulas in step with render/rays.
import { rotate, unit } from '../base/pose.js';

/** @typedef {import('./shapes.js').Primitive} Primitive */
/** @typedef {import('../base/pose.js').Vec3} Vec3 */
/** @typedef {(x: number, y: number, z: number) => number} Distance negative inside */

/**
 * @param {number} value
 * @returns {number} within 0 and 1
 */
const share = (value) => (value < 0 ? 0 : value > 1 ? 1 : value);

/**
 * How far outside of a corner that two directions make (negative inside).
 * @param {number} a
 * @param {number} b
 * @returns {number}
 */
const corner = (a, b) => (a > 0 && b > 0 ? Math.sqrt(a * a + b * b) : Math.max(a, b));

/**
 * A flat line with corners. For a turned shape it is open at the axis; the sign counts the crossings away from the axis.
 * @param {number[][]} corners
 * @param {boolean} closed the last corner connects to the first
 * @returns {(x: number, y: number) => number}
 */
function flatLine(corners, closed) {
  const flat = Float64Array.from(corners.flatMap(([x, y]) => [x, y]));
  const count = corners.length;
  return (x, y) => {
    let [near, sign] = [Infinity, 1];
    for (let index = closed ? 0 : 1; index < count; index += 1) {
      const from = 2 * (index ? index - 1 : count - 1);
      const [ax, ay, bx, by] = [flat[from], flat[from + 1], flat[2 * index], flat[2 * index + 1]];
      const [wide, tall] = [bx - ax, by - ay];
      const along = share(((x - ax) * wide + (y - ay) * tall) / Math.max(wide * wide + tall * tall, 1e-12));
      near = Math.min(near, (x - ax - wide * along) ** 2 + (y - ay - tall * along) ** 2);
      if (ay > y !== by > y && x < wide * (y - ay) / tall + ax) sign = -sign;
    }
    return Math.sqrt(near) * sign;
  };
}

/**
 * A tube through points [x, y, z, radius].
 * @param {number[][]} line
 * @returns {Distance}
 */
function tubeLine(line) {
  const flat = Float64Array.from(line.flat());
  return (x, y, z) => {
    let near = Infinity;
    for (let at = 0; at + 7 < flat.length; at += 4) {
      const [px, py, pz] = [x - flat[at], y - flat[at + 1], z - flat[at + 2]];
      const [wide, tall, deep] = [flat[at + 4] - flat[at], flat[at + 5] - flat[at + 1], flat[at + 6] - flat[at + 2]];
      const along = share((px * wide + py * tall + pz * deep) / Math.max(wide * wide + tall * tall + deep * deep, 1e-12));
      near = Math.min(near, Math.sqrt((px - wide * along) ** 2 + (py - tall * along) ** 2 + (pz - deep * along) ** 2) - flat[at + 3] - (flat[at + 7] - flat[at + 3]) * along);
    }
    return near;
  };
}

/**
 * The cone between two radii, its middle at the origin.
 * @param {number} low radius
 * @param {number} half height
 * @param {number} high radius
 * @returns {(across: number, y: number) => number}
 */
function coneSide(low, half, high) {
  const lean = high - low;
  const long = lean * lean + 4 * half * half;
  return (across, y) => {
    const [capX, capY] = [across - Math.min(across, y < 0 ? low : high), Math.abs(y) - half];
    const along = share(((high - across) * lean + (half - y) * 2 * half) / long);
    const [sideX, sideY] = [across - high + lean * along, y - half + 2 * half * along];
    return (sideX < 0 && capY < 0 ? -1 : 1) * Math.sqrt(Math.min(capX * capX + capY * capY, sideX * sideX + sideY * sideY));
  };
}

/**
 * How round the edges of a solid can be.
 * @param {Primitive} primitive
 * @returns {number}
 */
export function edgeOf({ shape, size: [a, b, c], round }) {
  if (shape === 'box') return Math.min(round, a / 2, b / 2, c / 2);
  if (shape === 'cylinder') return Math.min(round, a, b / 2);
  if (shape === 'cone') return Math.min(round, Math.max(a, c), b / 2);
  return shape === 'outline' ? Math.min(round, c) : 0;
}

/**
 * Distance to a solid that stands at the origin.
 * @param {Primitive} primitive
 * @returns {Distance}
 */
function standing(primitive) {
  const { shape, size: [a, b, c], points } = primitive;
  const edge = edgeOf(primitive);
  if (shape === 'ball') return (x, y, z) => Math.sqrt(x * x + y * y + z * z) - a;
  if (shape === 'capsule') return (x, y, z) => Math.sqrt(x * x + Math.max(0, Math.abs(y) - b / 2) ** 2 + z * z) - a;
  if (shape === 'ring') return (x, y, z) => Math.sqrt((Math.sqrt(x * x + z * z) - a) ** 2 + y * y) - b;
  if (shape === 'tube') return tubeLine(points);
  if (shape === 'egg') {
    return (x, y, z) => {
      const near = Math.sqrt((x / a) ** 2 + (y / b) ** 2 + (z / c) ** 2);
      return near * (near - 1) / Math.max(Math.sqrt((x / a ** 2) ** 2 + (y / b ** 2) ** 2 + (z / c ** 2) ** 2), 1e-6);
    };
  }
  if (shape === 'box') {
    const [wide, tall, deep] = [a / 2 - edge, b / 2 - edge, c / 2 - edge];
    return (x, y, z) => {
      const [px, py, pz] = [Math.abs(x) - wide, Math.abs(y) - tall, Math.abs(z) - deep];
      return Math.sqrt(Math.max(px, 0) ** 2 + Math.max(py, 0) ** 2 + Math.max(pz, 0) ** 2) + Math.min(Math.max(px, py, pz), 0) - edge;
    };
  }
  if (shape === 'cylinder') return (x, y, z) => corner(Math.sqrt(x * x + z * z) - a + edge, Math.abs(y) - b / 2 + edge) - edge;
  if (shape === 'cone') {
    const side = coneSide(Math.max(a - edge, 0), b / 2 - edge, Math.max(c - edge, 0));
    return (x, y, z) => side(Math.sqrt(x * x + z * z), y) - edge;
  }
  const line = flatLine(points, shape === 'outline');
  if (shape === 'turned') return (x, y, z) => line(Math.sqrt(x * x + z * z), y);
  return (x, y, z) => corner(line(x, y) + edge, Math.abs(z) - c + edge) - edge;
}

/**
 * Distance to one placed solid, without its copies and its mirror image.
 * @param {Primitive} primitive
 * @returns {Distance}
 */
export function solidDistance(primitive) {
  const own = standing(primitive);
  const [ax, ay, az] = primitive.at;
  if (primitive.shape === 'ball') return (x, y, z) => own(x - ax, y - ay, z - az);
  const [right, up, front] = [rotate(primitive.rotation, [1, 0, 0]), rotate(primitive.rotation, [0, 1, 0]), rotate(primitive.rotation, [0, 0, 1])];
  return (x, y, z) => {
    const [px, py, pz] = [x - ax, y - ay, z - az];
    return own(px * right[0] + py * right[1] + pz * right[2], px * up[0] + py * up[1] + pz * up[2], px * front[0] + py * front[1] + pz * front[2]);
  };
}

/**
 * Two distances as one solid, melted together over `blend`.
 * @param {number} one
 * @param {number} other
 * @param {number} blend
 * @returns {number}
 */
export function melted(one, other, blend) {
  const close = blend - Math.abs(one - other);
  return Math.min(one, other) - (blend > 0 && close > 0 ? close * close / blend / 4 : 0);
}

/**
 * The direction in which a distance grows fastest: the normal of the surface.
 * @param {Distance} away
 * @param {Vec3} point
 * @param {number} step
 * @returns {Vec3}
 */
export function slopeOf(away, [x, y, z], step) {
  const [a, b, c, d] = [away(x + step, y - step, z - step), away(x - step, y - step, z + step), away(x - step, y + step, z - step), away(x + step, y + step, z + step)];
  return unit([a - b - c + d, -a - b + c + d, -a + b - c + d]);
}
