// The scene language: its types, limits and checker. A scene is plain JSON data, never code.
// `parts` say what a thing is; `things`, `camera` and `cues` say where it is, and when.
import { add, rotate, rotationOf, turnAfter, turnOf } from './pose.js';
import { copiesIn, entries } from './part.js';
import { posesOf } from './copies.js';
import { SHAPES } from './shapes.js';
import { ALL, FRAMES, framed } from './frame.js';
import { color, complain, fields, inside, list, number, refuseUnknown, vector, word } from './read.js';

/** @typedef {import('./pose.js').Vec3} Vec3 */
/** @typedef {import('./shapes.js').Primitive} Primitive */
/** @typedef {import('./read.js').Place} Place */
/** @typedef {import('./read.js').Fields} Fields */
/** @typedef {{color: Vec3, rough: number, metal: number, glow: number}} Material color is linear light, 0..1 */
/** @typedef {{id: string, part: string, on: string, at: Vec3, turn: Vec3, scale: number, spin: Vec3}} Thing */
/** @typedef {{look: Vec3, orbit: number, tilt: number, distance: number, fov: number, wide?: number}} Camera wide = the distance in a wide picture, only when something is framed (frame.js) */
/** @typedef {{who: string, at: number, for: number, ease: 'linear' | 'smooth' | 'in' | 'out' | 'back', to: Partial<Omit<Thing, 'id' | 'part' | 'on'>> & Partial<Camera>}} Cue */
/** @typedef {{sky: Vec3, ground: Vec3, sun: {orbit: number, tilt: number, strength: number}}} Light */
/** @typedef {{light: Light, materials: Record<string, Material>, parts: Record<string, Primitive[]>, things: Thing[], camera: Camera, cues: Cue[], length: number}} Scene */
/** @typedef {{ok: boolean, scene: Scene, errors: string[]}} Checked */
/** @typedef {{given: Fields, place: Place}} Written one thing as it was written, or a copy of it */

export const LIMITS = { solids: 48, parts: 64, things: 512, cues: 200, seconds: 120 };
export { SHAPES };
/** @type {Cue['ease'][]} */
const EASES = ['smooth', 'linear', 'in', 'out', 'back'];

/**
 * @param {unknown} raw
 * @param {Place} place
 * @returns {Material}
 */
function material(raw, place) {
  const given = fields(raw);
  refuseUnknown(given, ['color', 'rough', 'metal', 'glow'], place);
  return {
    color: color(given.color, '#b8b8b8', inside(place, '.color')), rough: number(given.rough, 0.5, [0, 1], inside(place, '.rough')),
    metal: number(given.metal, 0, [0, 1], inside(place, '.metal')), glow: number(given.glow, 0, [0, 20], inside(place, '.glow')),
  };
}

/**
 * Write out the things that repeat: "of" is one thing, its copies get a number after its id. Around a ring they turn along,
 * unless "upright".
 * @param {unknown} raw
 * @param {Place} place
 * @returns {Written[]}
 */
function writtenThings(raw, place) {
  const given = fields(raw);
  if (!Object.hasOwn(given, 'repeat')) return [{ given, place }];
  refuseUnknown(given, ['repeat', 'count', 'around', 'step', 'upright', 'of'], place);
  const copies = copiesIn(given, place);
  const one = fields(given.of);
  const [at, turn] = [vector(one.at, [0, 0, 0], inside(place, '.of.at')), vector(one.turn, [0, 0, 0], inside(place, '.of.turn'))];
  return posesOf(copies).map((pose, index) => ({
    given: { ...one, id: `${one.id ?? ''} ${index + 1}`, at: add(pose.at, rotate(pose.rotation, at)), turn: given.upright === true ? turn : turnOf(turnAfter(pose.rotation, rotationOf(turn))) },
    place: inside(place, '.of'),
  }));
}

/**
 * @param {Written} written
 * @param {{parts: string[], earlier: string[]}} names parts that exist, and the things listed before this one
 * @returns {Thing}
 */
function thing({ given, place }, names) {
  refuseUnknown(given, ['id', 'part', 'on', 'at', 'turn', 'scale', 'spin'], place);
  const id = typeof given.id === 'string' ? given.id : '';
  if (!id || id === 'camera' || names.earlier.includes(id)) complain(inside(place, '.id'), `needs its own name (not "camera"), got ${JSON.stringify(given.id)}`);
  if (given.part !== undefined && !names.parts.includes(String(given.part))) complain(inside(place, '.part'), `no part ${JSON.stringify(given.part)}`);
  if (given.on !== undefined && !names.earlier.includes(String(given.on))) complain(inside(place, '.on'), `${JSON.stringify(given.on)} must be a thing listed before this one`);
  return { id, part: typeof given.part === 'string' ? given.part : '', on: typeof given.on === 'string' ? given.on : '', ...pose(given, place), spin: vector(given.spin, [0, 0, 0], inside(place, '.spin')) };
}

/**
 * The fields of a thing that a cue may change too.
 * @param {Fields} given
 * @param {Place} place
 * @returns {{at: Vec3, turn: Vec3, scale: number}}
 */
const pose = (given, place) => ({ at: vector(given.at, [0, 0, 0], inside(place, '.at')), turn: vector(given.turn, [0, 0, 0], inside(place, '.turn')), scale: number(given.scale, 1, [0.001, 1000], inside(place, '.scale')) });

/** @type {Camera} */
const CAMERA = { look: [0, 1, 0], orbit: 30, tilt: 18, distance: 8, fov: 35 };

/**
 * @param {Fields} given
 * @param {Place} place
 * @returns {Camera}
 */
function camera(given, place) {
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
function frame(raw, ids, place) {
  if (raw === undefined) return [];
  const names = Array.isArray(raw) ? raw : [raw];
  if (!names.length) complain(place, `needs the id of a thing, a list of ids, or "${ALL}"`);
  names.filter((name) => name !== ALL && !ids.includes(name)).forEach((name) => complain(place, `no thing ${JSON.stringify(name)} (the id of a thing, a list of ids, or "${ALL}")`));
  return names.filter((name) => name === ALL || ids.includes(name));
}

/**
 * A cue keeps only the fields it names, so two cues can move different things about one thing at the same time.
 * @param {unknown} raw
 * @param {string[]} ids
 * @param {Place} place
 * @returns {Cue}
 */
function cue(raw, ids, place) {
  const given = fields(raw);
  refuseUnknown(given, ['who', 'at', 'for', 'ease', 'to'], place);
  const who = String(given.who);
  const to = fields(given.to);
  if (who !== 'camera' && !ids.includes(who)) complain(inside(place, '.who'), `no thing ${JSON.stringify(given.who)}`);
  if (who !== 'camera') refuseUnknown(to, ['at', 'turn', 'scale'], inside(place, '.to'));
  const whole = who === 'camera' ? camera(to, inside(place, '.to')) : pose(to, inside(place, '.to'));
  return {
    who, at: number(given.at, 0, [0, LIMITS.seconds], inside(place, '.at')), for: number(given.for, 1, [0, LIMITS.seconds], inside(place, '.for')), ease: word(given.ease, EASES, inside(place, '.ease')),
    to: Object.fromEntries(Object.entries(whole).filter(([name]) => Object.hasOwn(to, name))),
  };
}

/**
 * @param {unknown} raw
 * @param {Place} place
 * @returns {Light}
 */
function light(raw, place) {
  const given = fields(raw);
  const [sun, sunPlace] = [fields(given.sun), inside(place, '.sun')];
  refuseUnknown(given, ['sky', 'ground', 'sun'], place);
  refuseUnknown(sun, ['orbit', 'tilt', 'strength'], sunPlace);
  return {
    sky: color(given.sky, '#dfe6ee', inside(place, '.sky')), ground: color(given.ground, '#d8d5cf', inside(place, '.ground')),
    sun: { orbit: number(sun.orbit, -40, [-360, 360], inside(sunPlace, '.orbit')), tilt: number(sun.tilt, 50, [10, 90], inside(sunPlace, '.tilt')), strength: number(sun.strength, 2.6, [0, 20], inside(sunPlace, '.strength')) },
  };
}

/**
 * One part, as the solids the GPU draws.
 * @param {unknown} raw
 * @param {string[]} materials
 * @param {Place} place
 * @returns {Primitive[]}
 */
function part(raw, materials, place) {
  const solids = entries(raw, { materials, material: '' }, place);
  if (solids.length > LIMITS.solids) complain(place, `at most ${LIMITS.solids} solids, has ${solids.length}${Array.isArray(raw) && raw.length < solids.length ? ' (copies that overlap in a repeat count one by one)' : ''}`);
  return solids.length > LIMITS.solids ? solids.slice(0, LIMITS.solids).filter(({ op }) => op !== 'open' && op !== 'close') : solids;
}

/**
 * Check a raw scene and fill in the defaults. The scene in the answer is always safe to draw; use it only when ok.
 * @param {unknown} raw parsed JSON
 * @returns {Checked}
 */
export function checkScene(raw) {
  /** @type {string[]} */
  const errors = [];
  const given = fields(raw);
  const at = (/** @type {string} */ path) => ({ path, errors });
  refuseUnknown(given, ['light', 'materials', 'parts', 'things', 'camera', 'cues'], at('scene'));
  const materials = Object.fromEntries(Object.entries(fields(given.materials)).map(([name, value]) => [name, material(value, at(`materials.${name}`))]));
  const parts = Object.fromEntries(Object.entries(fields(given.parts)).slice(0, LIMITS.parts).map(([name, value]) => [name, part(value, Object.keys(materials), at(`parts.${name}`))]));
  const written = list(given.things).flatMap((value, index) => writtenThings(value, at(`things[${index}]`)));
  const counts = { parts: Object.keys(fields(given.parts)).length, things: written.length, cues: list(given.cues).length };
  Object.entries(counts).filter(([name, count]) => count > LIMITS[/** @type {keyof typeof counts} */ (name)]).forEach(([name, count]) => complain(at(name), `at most ${LIMITS[/** @type {keyof typeof counts} */ (name)]}, got ${count}`)); // the keys of counts
  const ids = written.map((one) => String(one.given.id));
  const things = written.slice(0, LIMITS.things).map((one, index) => thing(one, { parts: Object.keys(parts), earlier: ids.slice(0, index) }));
  const shots = list(given.cues).slice(0, LIMITS.cues).map((value, index) => {
    const step = cue(value, ids, at(`cues[${index}]`));
    return { step, frame: step.who === 'camera' ? frame(fields(fields(value).to).frame, ids, at(`cues[${index}].to.frame`)) : [] };
  }).toSorted((one, other) => one.step.at - other.step.at);
  if (shots.filter((shot) => shot.frame.length).length > FRAMES) complain(at('cues'), `at most ${FRAMES} of them with frame`);
  const cues = shots.map(({ step }) => step);
  const first = frame(fields(given.camera).frame, ids, at('camera.frame'));
  const scene = { light: light(given.light, at('light')), materials, parts, things, camera: camera(fields(given.camera), at('camera')), cues, length: Math.max(0, ...cues.map((step) => step.at + step.for)) };
  return { ok: errors.length === 0, scene: errors.length ? scene : framed(scene, first, shots), errors };
}
