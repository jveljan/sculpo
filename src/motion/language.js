// The language of motion: "things" say where the parts stand, and cues (base/cue.js) say when they go elsewhere.
import { add, rotate, rotationOf, turnAfter, turnOf } from '../base/pose.js';
import { complain, fields, inside, list, number, refuseUnknown, vector } from '../base/read.js';
import { copiesIn, posesOf } from '../base/repeat.js';

/** @typedef {import('../base/pose.js').Vec3} Vec3 */
/** @typedef {import('../base/read.js').Place} Place */
/** @typedef {import('../base/read.js').Fields} Fields */
/** @typedef {{id: string, part: string, on: string, at: Vec3, turn: Vec3, scale: number, spin: Vec3}} Thing */
/** @typedef {{given: Fields, place: Place}} Written one thing as it was written, or a copy of it */

export const LIMITS = { things: 512 };

/**
 * Write out the things that repeat: "of" is one thing, its copies get a number after its id. Around a ring they turn along,
 * unless "upright".
 * @param {unknown} raw
 * @param {Place} place
 * @returns {Written[]}
 */
function copied(raw, place) {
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
 * All things as they were written, with the copies written out.
 * @param {unknown} raw
 * @param {Place} place
 * @returns {Written[]}
 */
export const writtenThings = (raw, place) => list(raw).flatMap((value, index) => copied(value, inside(place, `[${index}]`)));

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

/**
 * What a cue may change about a thing.
 * @param {Fields} to
 * @param {Place} place
 * @returns {{at: Vec3, turn: Vec3, scale: number}}
 */
export function goal(to, place) {
  refuseUnknown(to, ['at', 'turn', 'scale'], place);
  return pose(to, place);
}

/**
 * @param {Written[]} written
 * @param {string[]} parts the names that exist
 * @returns {Thing[]}
 */
export function readThings(written, parts) {
  const ids = written.map(idOf);
  return written.slice(0, LIMITS.things).map((one, index) => thing(one, { parts, earlier: ids.slice(0, index) }));
}

/**
 * @param {Written} written
 * @returns {string}
 */
export const idOf = ({ given }) => String(given.id);
