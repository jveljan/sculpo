/**
 * A cue keeps only the fields it names, so two cues can move different things about one thing at the same time.
 * @param {unknown} raw
 * @param {{ids: string[], thing: Goal, camera: Goal}} scene the things that exist, and who reads the goal of a thing and of the camera
 * @param {Place} place
 * @returns {Cue}
 */
export function cue(raw: unknown, { ids, thing, camera }: {
    ids: string[];
    thing: Goal;
    camera: Goal;
}, place: Place): Cue;
export namespace LIMITS {
    let cues: number;
    let seconds: number;
}
export function played<Fields extends Record<string, unknown>>(start: Fields, cues: Cue[], second: number): Fields;
export type Place = import("./read.js").Place;
export type Fields = import("./read.js").Fields;
/**
 * what a cue may change about a thing
 */
export type ThingGoal = {
    at: import("./pose.js").Vec3;
    turn: import("./pose.js").Vec3;
    scale: number;
};
/**
 * and about the camera
 */
export type CameraGoal = {
    look: import("./pose.js").Vec3;
    orbit: number;
    tilt: number;
    distance: number;
    fov: number;
};
export type Cue = {
    who: string;
    at: number;
    for: number;
    ease: "linear" | "smooth" | "in" | "out" | "back";
    to: Partial<ThingGoal> & Partial<CameraGoal>;
};
/**
 * reads the fields to reach
 */
export type Goal = (to: Fields, place: Place) => ThingGoal | CameraGoal;
