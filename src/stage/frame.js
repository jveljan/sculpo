// The camera that frames itself: from "show me the train" to where to look and from how far.
import { add, aroundPoints, cross, direction, dot, spread, stretch, subtract, unit } from '../base/pose.js';
import { cameraAt } from './camera.js';

/** @typedef {import('./language.js').Camera} Camera */
/** @typedef {import('../base/cue.js').Cue} Cue */
/** @typedef {import('../base/pose.js').Vec3} Vec3 */
/** @typedef {{step: Cue, frame: string[]}} Shot a cue, and what the camera frames at its end (empty = nothing) */
/** @typedef {{orbit: number, tilt: number, fov: number}} View */
/** @typedef {{id: string, on: string}} Named a thing, and the one it rides on */
/** @typedef {{thing: Named, corners: Vec3[]}} Room the corners of the box around a thing at one moment */
/** @typedef {{things: Named[], seconds: number, roomAt: (second: number) => Room[]}} Action what the stage has to know about the things: who they are, how long they are worth looking at, and where they are at a second */

export const ALL = 'all'; // frame everything
const FILL = 0.8; // share of the picture that the framed things take at most
const NARROW = 1.25; // width by height that always fits: an upright picture is opened up to this (views.js)
const LOOKS = 25; // moments of a shot that are measured, fewer in a crowded scene
const EFFORT = 40000; // things times moments in one scene; it keeps a server quick
export const FRAMES = 12; // framed shots in one scene

/**
 * The things with these names, and everything that rides on them.
 * @param {Named[]} things
 * @param {string[]} names
 * @returns {Set<string>}
 */
function withRiders(things, names) {
  const every = names.includes(ALL) && !things.some(({ id }) => id === ALL);
  return things.reduce((found, { id, on }) => (every || names.includes(id) || found.has(on) ? found.add(id) : found), /** @type {Set<string>} */ (new Set()));
}

/**
 * How far away the camera has to be for one point to stay in the picture.
 * @param {Vec3} point relative to where the camera looks
 * @param {View} view
 * @returns {number}
 */
function distanceFor(point, { orbit, tilt, fov }) {
  const back = direction(orbit, tilt);
  const right = unit(cross([0, 1, 0], back));
  const tall = Math.tan(fov * Math.PI / 360) * FILL;
  return dot(point, back) + Math.max(Math.abs(dot(point, right)) / NARROW, Math.abs(dot(point, cross(back, right)))) / tall;
}

/**
 * Look and distance that keep some things in the picture from one second to another, wherever they and the camera go.
 * @param {(second: number) => Camera} seenFrom where the camera is at a second
 * @param {Room[][]} moments the things at every one of the seconds
 * @param {number[]} seconds
 * @returns {{look: Vec3, distance: number}}
 */
function fitted(seenFrom, moments, seconds) {
  const seen = moments.map((filled) => filled.flatMap(({ corners }) => corners.map(([x, y, z]) => /** @type {Vec3} */ ([x, Math.max(0, y), z])))); // nobody sees what is under the ground
  const { low, high } = aroundPoints(seen.flat());
  const look = stretch(add(low, high), 0.5);
  const far = seen.map((points, index) => { const camera = seenFrom(seconds[index]); return Math.max(...points.map((point) => distanceFor(subtract(point, look), camera))); });
  return { look, distance: Math.min(500, Math.max(0.1, ...far)) };
}

/**
 * Write out what the camera frames, at the start and in its cues. A shot lasts until a later cue sends the camera elsewhere.
 * @param {Camera} camera
 * @param {string[]} first what the camera frames at the start (empty = nothing)
 * @param {Shot[]} shots all cues, by start time
 * @param {Action} action
 * @returns {{camera: Camera, cues: Cue[]}}
 */
export function framed(camera, first, shots, { things, seconds: length, roomAt }) {
  const count = Math.min(LOOKS, Math.max(3, Math.floor(EFFORT / things.length / (1 + shots.filter(({ frame }) => frame.length).length))));
  const written = shots.map(({ step }) => step);
  const aims = (/** @type {Shot} */ { step, frame }) => step.who === 'camera' && (frame.length > 0 || step.to.look !== undefined || step.to.distance !== undefined);
  const aim = (/** @type {string[]} */ names, /** @type {number} */ from, /** @type {Shot[]} */ later) => {
    const chosen = withRiders(things, names);
    const seconds = spread(from, Math.max(from, later.find(aims)?.step.at ?? length), count);
    const moments = seconds.map((second) => roomAt(second).filter(({ thing }) => chosen.has(thing.id)));
    return moments[0].length ? fitted((second) => cameraAt(camera, written, second), moments, seconds) : {}; // only invisible handles: the camera stays
  };
  return {
    camera: { ...camera, ...(first.length ? aim(first, 0, shots) : {}) },
    cues: shots.map(({ step, frame }, index) => (frame.length ? { ...step, to: { ...step.to, ...aim(frame, step.at + step.for, shots.slice(index + 1)) } } : step)),
  };
}
