/**
 * @param {Fields} given
 * @param {Place} place
 * @returns {Camera}
 */
export function camera(given: Fields, place: Place): Camera;
/**
 * What the camera is asked to frame.
 * @param {unknown} raw one name, or a list of names
 * @param {string[]} ids
 * @param {Place} place
 * @returns {string[]} the names that exist
 */
export function frame(raw: unknown, ids: string[], place: Place): string[];
/**
 * @param {unknown} raw
 * @param {Place} place
 * @returns {Light}
 */
export function light(raw: unknown, place: Place): Light;
export type Vec3 = import("../base/pose.js").Vec3;
export type Place = import("../base/read.js").Place;
export type Fields = import("../base/read.js").Fields;
export type Camera = import("../base/cue.js").CameraGoal;
export type Light = {
    sky: Vec3;
    ground: Vec3;
    sun: {
        orbit: number;
        tilt: number;
        strength: number;
    };
};
