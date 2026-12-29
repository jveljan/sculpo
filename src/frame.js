// The camera that frames itself: from "show me the train" to where to look and from how far.
import { add, cross, direction, dot, mix, stretch, subtract, unit } from './pose.js';
import { momentAt } from './timeline.js';
import { aroundPoints, boxesOf, filledAt, secondsOf, spread } from './extent.js';

/** @typedef {import('./scene.js').Scene} Scene */
/** @typedef {import('./scene.js').Camera} Camera */
/** @typedef {import('./scene.js').Cue} Cue */
/** @typedef {import('./pose.js').Vec3} Vec3 */
/** @typedef {{step: Cue, frame: string[]}} Shot a cue, and what the camera frames at its end (empty = nothing) */
/** @typedef {{orbit: number, tilt: number, fov: number}} View */

export const ALL = 'all'; // frame everything
const FILL = 0.8; // share of the picture that the framed things take at most
const NARROW = 1.25; // width by height: what the distance is for. An upright picture is opened up to this (views.js)
const WIDE = 2; // and what the closer distance of a wide picture is for
const LOOKS = 25; // moments of a shot that are measured, fewer in a crowded scene
const EFFORT = 40000; // things times moments in one scene; it keeps a server quick
export const FRAMES = 12; // framed shots in one scene

/**
 * The things with these names, and everything that rides on them.
 * @param {Scene} scene
 * @param {string[]} names
 * @returns {Set<string>}
 */
function withRiders({ things }, names) {
  const every = names.includes(ALL) && !things.some(({ id }) => id === ALL);
  return things.reduce((found, { id, on }) => (every || names.includes(id) || found.has(on) ? found.add(id) : found), /** @type {Set<string>} */ (new Set()));
}

/**
 * How far away the camera has to be for one point to stay in the picture.
 * @param {Vec3} point relative to where the camera looks
 * @param {View} view
 * @param {number} shape width by height of the picture
 * @returns {number}
 */
function distanceFor(point, { orbit, tilt, fov }, shape) {
  const back = direction(orbit, tilt);
  const right = unit(cross([0, 1, 0], back));
  const tall = Math.tan(fov * Math.PI / 360) * FILL;
  return dot(point, back) + Math.max(Math.abs(dot(point, right)) / shape, Math.abs(dot(point, cross(back, right)))) / tall;
}

/**
 * Look and distances that keep some things in the picture from one second to another, wherever they and the camera go.
 * @param {Scene} scene
 * @param {import('./extent.js').Filled[][]} moments the things at every one of the seconds
 * @param {number[]} seconds
 * @returns {{look: Vec3, distance: number, wide: number}}
 */
function fitted(scene, moments, seconds) {
  const seen = moments.map((filled) => filled.flatMap(({ corners }) => corners.map(([x, y, z]) => /** @type {Vec3} */ ([x, Math.max(0, y), z])))); // nobody sees what is under the ground
  const { low, high } = aroundPoints(seen.flat());
  const look = stretch(add(low, high), 0.5);
  const cameras = seconds.map((second) => momentAt(scene, second).camera);
  const far = (/** @type {number} */ shape) => Math.min(500, Math.max(0.1, ...seen.map((points, index) => Math.max(...points.map((point) => distanceFor(subtract(point, look), cameras[index], shape))))));
  return { look, distance: far(NARROW), wide: far(WIDE) };
}

/**
 * How far away the camera stands in a picture of this shape. Between the two shapes that were measured this is never too close:
 * what one point needs grows evenly with height by width, and the largest of such lines never rises above the line between two of its points.
 * @param {Camera} camera
 * @param {number} shape width by height
 * @returns {number}
 */
export function distanceIn({ distance, wide = distance }, shape) {
  const share = (1 / NARROW - 1 / shape) / (1 / NARROW - 1 / WIDE);
  return mix(distance, wide, Math.min(1, Math.max(0, share)));
}

/**
 * Write out what the camera frames, at the start and in its cues. A shot lasts until a later cue sends the camera elsewhere.
 * @param {Scene} scene with the cues of the shots, by start time
 * @param {string[]} first what the camera frames at the start (empty = nothing)
 * @param {Shot[]} shots
 * @returns {Scene}
 */
export function framed(scene, first, shots) {
  if (!first.length && !shots.some(({ frame }) => frame.length)) return scene;
  const boxes = boxesOf(scene.parts);
  const count = Math.min(LOOKS, Math.max(3, Math.floor(EFFORT / scene.things.length / (1 + shots.filter(({ frame }) => frame.length).length))));
  const aims = (/** @type {Shot} */ { step, frame }) => step.who === 'camera' && (frame.length > 0 || step.to.look !== undefined || step.to.distance !== undefined);
  const aim = (/** @type {string[]} */ names, /** @type {number} */ from, /** @type {Shot[]} */ later) => {
    const chosen = withRiders(scene, names);
    const seconds = spread(from, Math.max(from, later.find(aims)?.step.at ?? secondsOf(scene)), count);
    const moments = seconds.map((second) => filledAt(scene, boxes, second).filter(({ thing }) => chosen.has(thing.id)));
    return moments[0].length ? fitted(scene, moments, seconds) : {}; // only invisible handles: the camera stays
  };
  return {
    ...scene, camera: { ...scene.camera, wide: scene.camera.distance, ...(first.length ? aim(first, 0, shots) : {}) },
    cues: shots.map(({ step, frame }, index) => {
      if (frame.length) return { ...step, to: { ...step.to, ...aim(frame, step.at + step.for, shots.slice(index + 1)) } };
      return step.who === 'camera' && step.to.distance !== undefined ? { ...step, to: { ...step.to, wide: step.to.distance } } : step; // written by hand: the same in every picture
    }),
  };
}
