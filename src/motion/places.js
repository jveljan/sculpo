// Where every thing is at one moment. Pure: the same things, cues and second always give the same answer, so a scene can be
// scrubbed, paused or drawn as a still without playing it.
import { add, stretch, rotationOf, within, REST } from '../base/pose.js';
import { played } from '../base/cue.js';

/** @typedef {import('./language.js').Thing} Thing */
/** @typedef {import('../base/cue.js').Cue} Cue */
/** @typedef {import('../base/pose.js').Pose} Pose */
/** @typedef {{part: string, pose: Pose}} Placed */

/**
 * @param {Thing[]} things
 * @param {Cue[]} cues by start time; those of the camera are left alone
 * @param {number} second
 * @returns {Placed[]} the things that can be seen, in their order
 */
export function placesAt(things, cues, second) {
  const cuesOf = Map.groupBy(cues, (cue) => cue.who);
  /** @type {Map<string, Pose>} */
  const poses = new Map([['', REST]]);
  return things.map((thing) => {
    const now = played({ at: thing.at, turn: thing.turn, scale: thing.scale }, cuesOf.get(thing.id) ?? [], second);
    const own = { at: now.at, rotation: rotationOf(add(now.turn, stretch(thing.spin, second))), scale: now.scale };
    const pose = within(poses.get(thing.on) ?? REST, own);
    poses.set(thing.id, pose);
    return { part: thing.part, pose };
  }).filter((placed) => placed.part);
}
