/**
 * Write out what the camera frames, at the start and in its cues. A shot lasts until a later cue sends the camera elsewhere.
 * @param {Camera} camera
 * @param {string[]} first what the camera frames at the start (empty = nothing)
 * @param {Shot[]} shots all cues, by start time
 * @param {Action} action
 * @returns {{camera: Camera, cues: Cue[]}}
 */
export function framed(camera: Camera, first: string[], shots: Shot[], { things, seconds: length, roomAt }: Action): {
    camera: Camera;
    cues: Cue[];
};
/** @typedef {import('./language.js').Camera} Camera */
/** @typedef {import('../base/cue.js').Cue} Cue */
/** @typedef {import('../base/pose.js').Vec3} Vec3 */
/** @typedef {{step: Cue, frame: string[]}} Shot a cue, and what the camera frames at its end (empty = nothing) */
/** @typedef {{orbit: number, tilt: number, fov: number}} View */
/** @typedef {{id: string, on: string}} Named a thing, and the one it rides on */
/** @typedef {{thing: Named, corners: Vec3[]}} Room the corners of the box around a thing at one moment */
/** @typedef {{things: Named[], seconds: number, roomAt: (second: number) => Room[]}} Action what the stage has to know about the things: who they are, how long they are worth looking at, and where they are at a second */
export const ALL: "all";
export const FRAMES: 12;
export type Camera = import("./language.js").Camera;
export type Cue = import("../base/cue.js").Cue;
export type Vec3 = import("../base/pose.js").Vec3;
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
/**
 * a thing, and the one it rides on
 */
export type Named = {
    id: string;
    on: string;
};
/**
 * the corners of the box around a thing at one moment
 */
export type Room = {
    thing: Named;
    corners: Vec3[];
};
/**
 * what the stage has to know about the things: who they are, how long they are worth looking at, and where they are at a second
 */
export type Action = {
    things: Named[];
    seconds: number;
    roomAt: (second: number) => Room[];
};
