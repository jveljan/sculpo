// The director's side: where everything is at one moment. Pure: the same scene and second always give the same answer,
// so a scene can be scrubbed, paused or drawn as a still without playing it.
import { add, mix, mixVec, stretch, rotationOf, within, REST } from './pose.js';

/** @typedef {import('./scene.js').Scene} Scene */
/** @typedef {import('./scene.js').Cue} Cue */
/** @typedef {import('./scene.js').Camera} Camera */
/** @typedef {import('./pose.js').Pose} Pose */
/** @typedef {{part: string, pose: Pose}} Placed */
/** @typedef {{things: Placed[], camera: Camera}} Moment */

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
const played = (start, cues, second) => cues.filter((cue) => cue.at <= second).reduce((state, cue) => {
  const share = EASE[cue.ease](cue.for > 0 ? Math.min(1, (second - cue.at) / cue.for) : 1);
  return { ...state, ...Object.fromEntries(Object.entries(cue.to).map(([name, goal]) => [name, between(/** @type {number} */ (state[name]), /** @type {number} */ (goal), share)])) }; // the checker gave both the same type
}, start);

/**
 * Where every thing and the camera are at one second.
 * @param {Scene} scene
 * @param {number} second
 * @returns {Moment}
 */
export function momentAt(scene, second) {
  const cuesOf = Map.groupBy(scene.cues, (cue) => cue.who);
  /** @type {Map<string, Pose>} */
  const poses = new Map([['', REST]]);
  const things = scene.things.map((thing) => {
    const now = played({ at: thing.at, turn: thing.turn, scale: thing.scale }, cuesOf.get(thing.id) ?? [], second);
    const own = { at: now.at, rotation: rotationOf(add(now.turn, stretch(thing.spin, second))), scale: now.scale };
    const pose = within(poses.get(thing.on) ?? REST, own);
    poses.set(thing.id, pose);
    return { part: thing.part, pose };
  });
  return { things: things.filter((placed) => placed.part), camera: played(scene.camera, cuesOf.get('camera') ?? [], second) };
}
