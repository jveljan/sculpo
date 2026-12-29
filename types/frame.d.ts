/**
 * How far away the camera stands in a picture of this shape. Between the two shapes that were measured this is never too close:
 * what one point needs grows evenly with height by width, and the largest of such lines never rises above the line between two of its points.
 * @param {Camera} camera
 * @param {number} shape width by height
 * @returns {number}
 */
export function distanceIn({ distance, wide }: Camera, shape: number): number;
/**
 * Write out what the camera frames, at the start and in its cues. A shot lasts until a later cue sends the camera elsewhere.
 * @param {Scene} scene with the cues of the shots, by start time
 * @param {string[]} first what the camera frames at the start (empty = nothing)
 * @param {Shot[]} shots
 * @returns {Scene}
 */
export function framed(scene: Scene, first: string[], shots: Shot[]): Scene;
/** @typedef {import('./scene.js').Scene} Scene */
/** @typedef {import('./scene.js').Camera} Camera */
/** @typedef {import('./scene.js').Cue} Cue */
/** @typedef {import('./pose.js').Vec3} Vec3 */
/** @typedef {{step: Cue, frame: string[]}} Shot a cue, and what the camera frames at its end (empty = nothing) */
/** @typedef {{orbit: number, tilt: number, fov: number}} View */
export const ALL: "all";
export const FRAMES: 12;
export type Scene = import("./scene.js").Scene;
export type Camera = import("./scene.js").Camera;
export type Cue = import("./scene.js").Cue;
export type Vec3 = import("./pose.js").Vec3;
/**
 * a cue, and what the camera frames at its end (empty = nothing)
 */
export type Shot = {
    step: Cue;
    frame: string[];
};
export type View = {
    orbit: number;
    tilt: number;
    fov: number;
};
