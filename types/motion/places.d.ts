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
export function placesAt(things: Thing[], cues: Cue[], second: number): Placed[];
export type Thing = import("./language.js").Thing;
export type Cue = import("../base/cue.js").Cue;
export type Pose = import("../base/pose.js").Pose;
export type Placed = {
    part: string;
    pose: Pose;
};
