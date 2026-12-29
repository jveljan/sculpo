// Cues: from one second to another, something goes to a new value. Things and the camera are both moved with them.
import { mix, mixVec } from './pose.js';
import { complain, fields, inside, number, refuseUnknown, word } from './read.js';

/** @typedef {import('./read.js').Place} Place */
/** @typedef {import('./read.js').Fields} Fields */
/** @typedef {{at: import('./pose.js').Vec3, turn: import('./pose.js').Vec3, scale: number}} ThingGoal what a cue may change about a thing */
/** @typedef {{look: import('./pose.js').Vec3, orbit: number, tilt: number, distance: number, fov: number}} CameraGoal and about the camera */
/** @typedef {{who: string, at: number, for: number, ease: 'linear' | 'smooth' | 'in' | 'out' | 'back', to: Partial<ThingGoal> & Partial<CameraGoal>}} Cue */
/** @typedef {(to: Fields, place: Place) => ThingGoal | CameraGoal} Goal reads the fields to reach */

export const LIMITS = { cues: 200, seconds: 120 };
/** @type {Cue['ease'][]} */
const EASES = ['smooth', 'linear', 'in', 'out', 'back'];

/**
 * A cue keeps only the fields it names, so two cues can move different things about one thing at the same time.
 * @param {unknown} raw
 * @param {{ids: string[], thing: Goal, camera: Goal}} scene the things that exist, and who reads the goal of a thing and of the camera
 * @param {Place} place
 * @returns {Cue}
 */
export function cue(raw, { ids, thing, camera }, place) {
  const given = fields(raw);
  refuseUnknown(given, ['who', 'at', 'for', 'ease', 'to'], place);
  const who = String(given.who);
  const to = fields(given.to);
  if (who !== 'camera' && !ids.includes(who)) complain(inside(place, '.who'), `no thing ${JSON.stringify(given.who)}`);
  const whole = (who === 'camera' ? camera : thing)(to, inside(place, '.to'));
  return {
    who, at: number(given.at, 0, [0, LIMITS.seconds], inside(place, '.at')), for: number(given.for, 1, [0, LIMITS.seconds], inside(place, '.for')), ease: word(given.ease, EASES, inside(place, '.ease')),
    to: Object.fromEntries(Object.entries(whole).filter(([name]) => Object.hasOwn(to, name))),
  };
}

/** @type {Record<Cue['ease'], (share: number) => number>} */
const EASE = {
  linear: (share) => share,
  smooth: (share) => share * share * (3 - 2 * share),
  in: (share) => 1 - Math.cos(share * Math.PI / 2), // starts at rest, like something let go
  out: (share) => Math.sin(share * Math.PI / 2), // comes to rest
  back: (share) => 1 + 2.7 * (share - 1) ** 3 + 1.7 * (share - 1) ** 2,
};

/**
 * One value on its way to another.
 * @template {number | import('./pose.js').Vec3} Value
 * @param {Value} from
 * @param {Value} to
 * @param {number} share
 * @returns {Value}
 */
const between = (from, to, share) => /** @type {Value} */ (Array.isArray(from) && Array.isArray(to) ? mixVec(from, to, share) : mix(Number(from), Number(to), share)); // both sides have the type of the field

/**
 * Apply the cues that have started, in order, to the fields they name.
 * @template {Record<string, unknown>} Fields
 * @param {Fields} start
 * @param {Cue[]} cues of one thing, by start time
 * @param {number} second
 * @returns {Fields}
 */
export const played = (start, cues, second) => cues.filter((cue) => cue.at <= second).reduce((state, cue) => {
  const share = EASE[cue.ease](cue.for > 0 ? Math.min(1, (second - cue.at) / cue.for) : 1);
  return { ...state, ...Object.fromEntries(Object.entries(cue.to).map(([name, goal]) => [name, between(/** @type {number} */ (state[name]), /** @type {number} */ (goal), share)])) }; // the checker gave both the same type
}, start);
