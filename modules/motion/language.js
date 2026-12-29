// The language of motion: "things" say where the parts stand, "moves" say what they do and when.
import { add, rotate, rotationOf, turnAfter, turnOf } from '../base/pose.js';
import { complain, fields, inside, list, number, refuseUnknown, vector, word } from '../base/read.js';
import { copiesIn, posesOf } from '../base/repeat.js';
import { SECONDS, when } from '../base/when.js';
import { placing, PLACING } from './placing.js';
import { VERBS } from './verbs.js';

/** @typedef {import('../base/pose.js').Vec3} Vec3 */
/** @typedef {import('../base/read.js').Place} Place */
/** @typedef {import('../base/read.js').Fields} Fields */
/** @typedef {{id: string, part: string, on: string, at: Vec3, turn: Vec3, scale: number, rolls: number, spot: string, body: BodyPlan | null, placing: import('./placing.js').Placing}} Thing rolls = radius of a wheel that turns by itself as it goes; 0 = no, -1 = take the size of the part */
/** @typedef {{weight: number, bounce: number, grip: number}} BodyPlan weight = times that of wood; 0 = it stands fixed */
/** @typedef {{who: string, name: string, when: import('../base/when.js').When | null, start: ReturnType<import('./verbs.js').Verb['read']>, place: Place}} Move when = null: after the move before it */
/** @typedef {{things: Thing[], moves: Move[], length: number, gravity: number}} Motion length 0 = as long as the moves take */
/** @typedef {{given: Fields, place: Place}} Written one thing as it was written, or a copy of it */

/** @type {Record<string, number>} */
const GRAVITY = { earth: 9.8, moon: 1.6, none: 0 };
export const LIMITS = { things: 512, moves: 400 };

/**
 * Write out the things that repeat: "of" is one thing, its copies get a number after its id. Around a ring they turn along, unless "upright".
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

/** @type {Record<string, number>} */
const WEIGHTS = { solid: 1, light: 0.25, heavy: 6, fixed: 0 };

/**
 * What physics does with a thing.
 * @param {Fields} given
 * @param {Place} place
 * @returns {BodyPlan | null} null = nothing: others go through it
 */
function body(given, place) {
  const own = { weight: WEIGHTS[word(given.body, Object.keys(WEIGHTS), inside(place, '.body'))], bounce: number(given.bounce, 0.2, [0, 0.95], inside(place, '.bounce')), grip: number(given.grip, 0.6, [0, 2], inside(place, '.grip')) };
  if (given.body === undefined && (given.bounce !== undefined || given.grip !== undefined)) complain(place, 'bounce and grip need a body');
  if (own.weight && given.body !== undefined && given.on !== undefined) complain(inside(place, '.body'), 'what rides on another thing can only be "fixed" to it');
  return given.body === undefined ? null : own;
}

/**
 * @param {Written} written
 * @param {{parts: string[], earlier: Map<string, string>}} names parts that exist, and the things listed before this one with what they ride on
 * @returns {Thing}
 */
function thing({ given, place }, { parts, earlier }) {
  refuseUnknown(given, ['id', 'part', 'on', 'at', 'turn', 'scale', 'rolls', 'spot', 'body', 'bounce', 'grip', ...PLACING], place);
  const id = typeof given.id === 'string' ? given.id : '';
  if (!id || earlier.has(id)) complain(inside(place, '.id'), `needs its own name, got ${JSON.stringify(given.id)}`);
  if (given.part !== undefined && !parts.includes(String(given.part))) complain(inside(place, '.part'), `no part ${JSON.stringify(given.part)}`);
  if (given.on !== undefined && !earlier.has(String(given.on))) complain(inside(place, '.on'), `${JSON.stringify(given.on)} must be a thing listed before this one`);
  return {
    id, part: typeof given.part === 'string' ? given.part : '', on: typeof given.on === 'string' ? given.on : '',
    at: vector(given.at, [0, 0, 0], inside(place, '.at')), turn: vector(given.turn, [0, 0, 0], inside(place, '.turn')), scale: number(given.scale, 1, [0.001, 1000], inside(place, '.scale')),
    rolls: given.rolls === true ? -1 : given.rolls === false ? 0 : number(given.rolls, 0, [0.001, 1000], inside(place, '.rolls')),
    spot: given.spot === undefined ? '' : String(given.spot), body: body(given, place),
    placing: placing(given, (other) => earlier.get(other) === (typeof given.on === 'string' ? given.on : ''), place),
  };
}

/**
 * A move for one thing, or for each of a list of things.
 * @param {unknown} raw
 * @param {string[]} ids
 * @param {Place} place
 * @returns {Move[]}
 */
function move(raw, ids, place) {
  const given = fields(raw);
  const named = list(Array.isArray(given.who) ? given.who : [given.who]).map(String);
  named.filter((who) => !ids.includes(who)).forEach((who) => complain(inside(place, '.who'), `no thing ${JSON.stringify(who)}`));
  const verb = Object.hasOwn(VERBS, String(given.do)) ? VERBS[String(given.do)] : null;
  if (!verb) { complain(inside(place, '.do'), `expected ${Object.keys(VERBS).join(' | ')}, got ${JSON.stringify(given.do)}`); return []; }
  refuseUnknown(given, ['who', 'do', 'name', 'when', 'for', 'stagger', ...verb.needs], place);
  const start = verb.read(given, place, ids);
  const time = given.when === undefined ? null : when(given.when, inside(place, '.when'));
  const later = number(given.stagger, 0, [0, 60], inside(place, '.stagger')); // seconds between one of the list and the next
  return named.filter((who) => ids.includes(who)).map((who, index) => ({ who, name: typeof given.name === 'string' ? given.name : '', when: time ? { ...time, after: time.after + index * later } : later ? { event: '', after: index * later } : null, start, place }));
}

/**
 * Check the "motion" section of a scene.
 * @param {unknown} raw
 * @param {string[]} parts the names that exist
 * @param {Place} place
 * @returns {Motion}
 */
export function checkMotion(raw, parts, place) {
  const given = fields(raw);
  refuseUnknown(given, ['things', 'moves', 'length', 'gravity'], place);
  const [thingsPlace, movesPlace] = [inside(place, '.things'), inside(place, '.moves')];
  const written = list(given.things).flatMap((value, index) => copied(value, inside(thingsPlace, `[${index}]`)));
  if (written.length > LIMITS.things) complain(thingsPlace, `at most ${LIMITS.things}, got ${written.length}`);
  /** @type {Map<string, string>} */
  const earlier = new Map();
  const things = written.slice(0, LIMITS.things).map((one) => { const made = thing(one, { parts, earlier }); earlier.set(made.id, made.on); return made; });
  const moves = list(given.moves).flatMap((value, index) => move(value, [...earlier.keys()], inside(movesPlace, `[${index}]`)));
  if (moves.length > LIMITS.moves) complain(movesPlace, `at most ${LIMITS.moves}, got ${moves.length}`);
  return { things, moves: moves.slice(0, LIMITS.moves), length: number(given.length, 0, [0.5, SECONDS], inside(place, '.length')), gravity: typeof given.gravity === 'number' ? number(given.gravity, 9.8, [-100, 100], inside(place, '.gravity')) : GRAVITY[word(given.gravity, Object.keys(GRAVITY), inside(place, '.gravity'))] };
}
