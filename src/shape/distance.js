// How far a point is from a solid: the same formulas as the shader, on the CPU. They answer what the GPU cannot, such as how
// large a part really is after its cuts. Keep every formula here in step with render/shaders.js; test/engine.test.js compares results.
import { rotate, subtract } from '../base/pose.js';
import { nearestTwo } from './copies.js';

/** @typedef {import('./shapes.js').Primitive} Primitive */
/** @typedef {import('../base/pose.js').Vec3} Vec3 */
/** @typedef {(point: Vec3) => number} Distance negative inside */

/**
 * How far outside of a rectangle around the origin (negative inside).
 * @param {number[]} outside per axis, distance beyond the side
 * @returns {number}
 */
const corner = (outside) => Math.hypot(...outside.map((side) => Math.max(side, 0))) + Math.min(Math.max(...outside), 0);

/**
 * @param {number} value
 * @returns {number} within 0 and 1
 */
const share = (value) => Math.min(1, Math.max(0, value));

/**
 * A cone with its middle at the origin, between two radii.
 * @param {number} across
 * @param {number} y
 * @param {[number, number, number]} size low radius, half height, high radius
 * @returns {number}
 */
function coneDistance(across, y, [low, half, high]) {
  const cap = [across - Math.min(across, y < 0 ? low : high), Math.abs(y) - half];
  const slope = [high - low, 2 * half];
  const along = share(((high - across) * slope[0] + (half - y) * slope[1]) / (slope[0] ** 2 + slope[1] ** 2));
  const side = [across - high + slope[0] * along, y - half + slope[1] * along];
  return (side[0] < 0 && cap[1] < 0 ? -1 : 1) * Math.min(Math.hypot(...cap), Math.hypot(...side));
}

/**
 * A flat shape with corners. For a turned shape the line is open at the axis; the sign counts the crossings away from the axis.
 * @param {number[][]} corners
 * @param {number} x
 * @param {number} y
 * @param {boolean} closed the last corner connects to the first
 * @returns {number}
 */
function flatDistance(corners, x, y, closed) {
  const sides = corners.flatMap((to, index) => (index || closed ? [[corners[(index || corners.length) - 1], to]] : []));
  const found = sides.reduce((state, [[ax, ay], [bx, by]]) => {
    const [wide, tall] = [bx - ax, by - ay];
    const along = share(((x - ax) * wide + (y - ay) * tall) / Math.max(wide * wide + tall * tall, 1e-12));
    const crosses = ay > y !== by > y && x < wide * (y - ay) / tall + ax;
    return { near: Math.min(state.near, Math.hypot(x - ax - wide * along, y - ay - tall * along)), sign: crosses ? -state.sign : state.sign };
  }, { near: Infinity, sign: 1 });
  return found.near * found.sign;
}

/**
 * A tube through points [x, y, z, radius].
 * @param {number[][]} line
 * @param {Vec3} point
 * @returns {number}
 */
const tubeDistance = (line, [x, y, z]) => Math.min(...line.slice(1).map(([bx, by, bz, last], index) => {
  const [ax, ay, az, first] = line[index];
  const [wide, tall, deep] = [bx - ax, by - ay, bz - az];
  const along = share(((x - ax) * wide + (y - ay) * tall + (z - az) * deep) / Math.max(wide * wide + tall * tall + deep * deep, 1e-12));
  return Math.hypot(x - ax - wide * along, y - ay - tall * along, z - az - deep * along) - first - (last - first) * along;
}));

/**
 * Distance to a solid that stands at the origin.
 * @param {Primitive} primitive
 * @param {Vec3} point
 * @returns {number}
 */
function shapeDistance({ shape, size: [a, b, c], points, round }, [x, y, z]) {
  const across = Math.hypot(x, z);
  if (shape === 'ball') return Math.hypot(x, y, z) - a;
  if (shape === 'capsule') return Math.hypot(x, y - Math.min(b / 2, Math.max(-b / 2, y)), z) - a;
  if (shape === 'ring') return Math.hypot(across - a, y) - b;
  if (shape === 'tube') return tubeDistance(points, [x, y, z]);
  if (shape === 'turned') return flatDistance(points, across, y, false);
  if (shape === 'egg') {
    const [near, steep] = [Math.hypot(x / a, y / b, z / c), Math.hypot(x / a ** 2, y / b ** 2, z / c ** 2)];
    return near * (near - 1) / Math.max(steep, 1e-6);
  }
  const edge = Math.min(round, ...(shape === 'box' ? [a / 2, b / 2, c / 2] : shape === 'cylinder' ? [a, b / 2] : shape === 'outline' ? [c] : [Math.max(a, c), b / 2]));
  if (shape === 'box') return corner([Math.abs(x) - a / 2 + edge, Math.abs(y) - b / 2 + edge, Math.abs(z) - c / 2 + edge]) - edge;
  if (shape === 'cylinder') return corner([across - a + edge, Math.abs(y) - b / 2 + edge]) - edge;
  if (shape === 'outline') return corner([flatDistance(points, x, y, true) + edge, Math.abs(z) - c + edge]) - edge;
  return coneDistance(across, y, [Math.max(a - edge, 0), b / 2 - edge, Math.max(c - edge, 0)]) - edge;
}

/**
 * Two distances as one solid, melted together over `blend`.
 * @param {number} one
 * @param {number} other
 * @param {number} blend
 * @returns {number}
 */
export const melted = (one, other, blend) => Math.min(one, other) - (blend > 0 ? Math.max(blend - Math.abs(one - other), 0) ** 2 / blend / 4 : 0);

/**
 * Distance to one placed solid, without its copies.
 * @param {Primitive} primitive
 * @returns {Distance}
 */
export function solidDistance(primitive) {
  const [x, y, z, w] = primitive.rotation;
  return (point) => shapeDistance(primitive, rotate([-x, -y, -z, w], subtract([primitive.mirror ? Math.abs(point[0]) : point[0], point[1], point[2]], primitive.at)));
}

/**
 * Distance to the nearest copy of a repeated solid, or to the neighbor of that one. A solid without copies is its own nearest.
 * @param {Primitive} primitive
 * @param {boolean} second
 * @returns {Distance}
 */
export function copyDistance(primitive, second) {
  const alone = solidDistance(primitive);
  const { copies, at } = primitive;
  return copies ? (point) => alone(nearestTwo(copies, at, point)[second ? 1 : 0]) : alone;
}
