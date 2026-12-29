// Turns one moment of a scene into the numbers of a frame: the camera, the sun's view, where each box stands and which
// glowing things light the scene. Pure, no WebGL.
import { add, cross, direction, dot, rotate, stretch, subtract, unit } from './pose.js';
import { distanceIn } from './frame.js';

/** @typedef {import('./pose.js').Vec3} Vec3 */
/** @typedef {import('./timeline.js').Moment} Moment */
/** @typedef {import('./pack.js').PackedScene} PackedScene */
/** @typedef {{view: number[], eye: Vec3, right: Vec3, up: Vec3, forward: Vec3, pixel: number}} Eye view = world to screen, by column */
/** @typedef {{view: number[], sun: Vec3, spread: number, bias: number}} Sun */
/** @typedef {{count: number, places: Float32Array, lights: Float32Array}} Lamps */

export const FLOATS = 16; // numbers per thing in the instance buffer
export const LAMPS = 8; // the strongest glowing things light the others; the shader has room for this many
const NEAR = 0.05;
const FAR = 1000;

/**
 * @param {import('./scene.js').Camera} camera
 * @param {number} width
 * @param {number} height
 * @returns {Eye}
 */
export function eyeOf(camera, width, height) {
  const [x, y, z] = add(camera.look, stretch(direction(camera.orbit, camera.tilt), distanceIn(camera, width / height)));
  /** @type {Vec3} */
  const eye = [x, Math.max(y, 0.05), z];
  const forward = unit(subtract(camera.look, eye));
  const right = unit(cross(forward, [0, 1, 0]));
  const up = cross(right, forward);
  const tall = Math.tan(camera.fov * Math.PI / 360) * Math.max(1, 1.25 * height / width); // an upright phone still sees the whole width
  const wide = tall * width / height;
  const [across, upward] = [stretch(right, 1 / wide), stretch(up, 1 / tall)];
  const push = (FAR + NEAR) / (FAR - NEAR);
  const view = [
    ...[0, 1, 2].flatMap((axis) => [across[axis], upward[axis], forward[axis] * push, forward[axis]]),
    -dot(across, eye), -dot(upward, eye), -dot(forward, eye) * push - 2 * FAR * NEAR / (FAR - NEAR), -dot(forward, eye),
  ];
  return { view, eye, right: stretch(right, wide), up: stretch(up, tall), forward, pixel: 2 * tall / height };
}

/**
 * The sun's view, fitted around everything that can throw a shadow.
 * @param {Float32Array} placed instance numbers
 * @param {import('./scene.js').Light['sun']} light
 * @param {[number, number]} sway degrees off the true direction (soft shadows over many frames)
 * @returns {Sun}
 */
export function sunOf(placed, light, sway) {
  const balls = Array.from({ length: placed.length / FLOATS }, (_, index) => {
    const row = placed.subarray(index * FLOATS, index * FLOATS + FLOATS);
    return { at: [row[0], row[1], row[2]], reach: row[3] * (Math.hypot(row[8], row[9], row[10]) + Math.hypot(row[12], row[13], row[14])) };
  });
  const low = [0, 1, 2].map((axis) => Math.min(0, ...balls.map((ball) => ball.at[axis] - ball.reach)));
  const high = [0, 1, 2].map((axis) => Math.max(0, ...balls.map((ball) => ball.at[axis] + ball.reach)));
  /** @type {Vec3} */
  const middle = [(low[0] + high[0]) / 2, (low[1] + high[1]) / 2, (low[2] + high[2]) / 2];
  const reach = Math.max(0.5, Math.hypot(high[0] - low[0], high[1] - low[1], high[2] - low[2]) / 2);
  const sun = direction(light.orbit + sway[0], Math.min(89.5, light.tilt + sway[1]));
  const right = unit(cross([0, 1, 0], sun));
  const deep = reach + (middle[1] + reach) / sun[1]; // far enough to reach the ground
  const span = deep + reach;
  const [across, upward, away] = [stretch(right, 1 / reach), stretch(cross(sun, right), 1 / reach), stretch(sun, -2 / span)];
  const view = [
    ...[0, 1, 2].flatMap((axis) => [across[axis], upward[axis], away[axis], 0]),
    -dot(across, middle), -dot(upward, middle), -dot(away, middle) + (reach - deep) / span, 1,
  ];
  return { view, sun, spread: 0.035 / reach, bias: 0.012 / span };
}

/**
 * A color made as bright as `least`, when it is darker, with the same tint.
 * @param {Vec3} color linear light
 * @param {number} least
 * @returns {Vec3}
 */
export const atLeast = (color, least) => stretch(color, Math.max(1, least / Math.max(1e-4, dot(color, [0.21, 0.72, 0.07]))));

/**
 * Numbers per thing: place + scale, rotation, box middle + first row, half box + number of rows. Grouped parts come last.
 * @param {Moment} moment
 * @param {PackedScene} packed
 * @returns {{placed: Float32Array<ArrayBuffer>, plain: number}} plain = things before the first grouped one
 */
export function placeThings(moment, packed) {
  const drawn = moment.things.flatMap(({ part, pose }) => { const own = packed.parts.get(part); return own ? [{ own, pose }] : []; });
  const [plain, grouped] = [drawn.filter(({ own }) => !own.grouped), drawn.filter(({ own }) => own.grouped)];
  const rows = [...plain, ...grouped].flatMap(({ own, pose }) => [...pose.at, pose.scale, ...pose.rotation, ...own.middle, own.first, ...own.half, own.count]);
  return { placed: new Float32Array(rows), plain: plain.length };
}

/**
 * The strongest glowing solids of the moment, in world space.
 * @param {Moment} moment
 * @param {PackedScene} packed
 * @returns {Lamps}
 */
export function lampsOf(moment, packed) {
  const strongest = moment.things.flatMap(({ part, pose }) => (packed.parts.get(part)?.glows ?? []).map((glow) => ({
    at: add(pose.at, stretch(rotate(pose.rotation, glow.at), pose.scale)), light: stretch(glow.light, pose.scale ** 2), power: glow.power * pose.scale ** 2,
  }))).toSorted((one, other) => other.power - one.power).slice(0, LAMPS);
  const filled = [...strongest, ...Array.from({ length: LAMPS - strongest.length }, () => ({ at: [0, 0, 0], light: [0, 0, 0] }))]; // the shader always gets LAMPS rows
  return { count: strongest.length, places: Float32Array.from(filled.flatMap((lamp) => lamp.at)), lights: Float32Array.from(filled.flatMap((lamp) => lamp.light)) };
}

/**
 * Low-discrepancy numbers from 0 to 1, for offsets that fill a pixel evenly.
 * @param {number} index
 * @returns {[number, number]}
 */
export const scatter = (index) => [(0.5 + index * 0.7548776662) % 1, (0.5 + index * 0.5698402910) % 1];
