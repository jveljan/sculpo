// The language of the stage: "light" and "camera".
import { color, complain, fields, inside, number, refuseUnknown, vector } from '../base/read.js';
import { ALL } from './frame.js';

/** @typedef {import('../base/pose.js').Vec3} Vec3 */
/** @typedef {import('../base/read.js').Place} Place */
/** @typedef {import('../base/read.js').Fields} Fields */
/** @typedef {import('../base/cue.js').CameraGoal} Camera */
/** @typedef {{sky: Vec3, ground: Vec3, sun: {orbit: number, tilt: number, strength: number}}} Light */

/** @type {Camera} */
const CAMERA = { look: [0, 1, 0], orbit: 30, tilt: 18, distance: 8, fov: 35 };

/**
 * @param {Fields} given
 * @param {Place} place
 * @returns {Camera}
 */
export function camera(given, place) {
  refuseUnknown(given, [...Object.keys(CAMERA), 'frame'], place);
  if (given.frame !== undefined && (given.look !== undefined || given.distance !== undefined)) complain(place, 'frame already sets look and distance: leave them out');
  return {
    look: vector(given.look, CAMERA.look, inside(place, '.look')),
    orbit: number(given.orbit, CAMERA.orbit, [-3600, 3600], inside(place, '.orbit')), tilt: number(given.tilt, CAMERA.tilt, [-5, 89], inside(place, '.tilt')),
    distance: number(given.distance, CAMERA.distance, [0.1, 500], inside(place, '.distance')), fov: number(given.fov, CAMERA.fov, [10, 100], inside(place, '.fov')),
  };
}

/**
 * What the camera is asked to frame.
 * @param {unknown} raw one name, or a list of names
 * @param {string[]} ids
 * @param {Place} place
 * @returns {string[]} the names that exist
 */
export function frame(raw, ids, place) {
  if (raw === undefined) return [];
  const names = Array.isArray(raw) ? raw : [raw];
  if (!names.length) complain(place, `needs the id of a thing, a list of ids, or "${ALL}"`);
  names.filter((name) => name !== ALL && !ids.includes(name)).forEach((name) => complain(place, `no thing ${JSON.stringify(name)} (the id of a thing, a list of ids, or "${ALL}")`));
  return names.filter((name) => name === ALL || ids.includes(name));
}

/**
 * @param {unknown} raw
 * @param {Place} place
 * @returns {Light}
 */
export function light(raw, place) {
  const given = fields(raw);
  const [sun, sunPlace] = [fields(given.sun), inside(place, '.sun')];
  refuseUnknown(given, ['sky', 'ground', 'sun'], place);
  refuseUnknown(sun, ['orbit', 'tilt', 'strength'], sunPlace);
  return {
    sky: color(given.sky, '#dfe6ee', inside(place, '.sky')), ground: color(given.ground, '#d8d5cf', inside(place, '.ground')),
    sun: { orbit: number(sun.orbit, -40, [-360, 360], inside(sunPlace, '.orbit')), tilt: number(sun.tilt, 50, [10, 90], inside(sunPlace, '.tilt')), strength: number(sun.strength, 2.6, [0, 20], inside(sunPlace, '.strength')) },
  };
}
