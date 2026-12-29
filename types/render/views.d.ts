/**
 * @param {import('../stage/language.js').Camera} camera
 * @param {number} width
 * @param {number} height
 * @returns {Eye}
 */
export function eyeOf(camera: import("../stage/language.js").Camera, width: number, height: number): Eye;
/**
 * The sun's view, fitted around everything that can throw a shadow.
 * @param {Float32Array} placed instance numbers
 * @param {import('../stage/language.js').Light['sun']} light
 * @param {[number, number]} sway degrees off the true direction (soft shadows over many frames)
 * @returns {Sun}
 */
export function sunOf(placed: Float32Array, light: import("../stage/language.js").Light["sun"], sway: [number, number]): Sun;
/**
 * Numbers per thing: place + scale, rotation, box middle + first row, half box + number of rows. Grouped parts come last.
 * @param {Moment} moment
 * @param {PackedScene} packed
 * @returns {{placed: Float32Array<ArrayBuffer>, plain: number}} plain = things before the first grouped one
 */
export function placeThings(moment: Moment, packed: PackedScene): {
    placed: Float32Array<ArrayBuffer>;
    plain: number;
};
/**
 * The strongest glowing solids of the moment, in world space.
 * @param {Moment} moment
 * @param {PackedScene} packed
 * @returns {Lamps}
 */
export function lampsOf(moment: Moment, packed: PackedScene): Lamps;
/** @typedef {import('../base/pose.js').Vec3} Vec3 */
/** @typedef {import('../timeline.js').Moment} Moment */
/** @typedef {import('../shape/pack.js').PackedScene} PackedScene */
/** @typedef {{view: number[], eye: Vec3, right: Vec3, up: Vec3, forward: Vec3, pixel: number}} Eye view = world to screen, by column */
/** @typedef {{view: number[], sun: Vec3, spread: number, bias: number}} Sun */
/** @typedef {{count: number, places: Float32Array, lights: Float32Array}} Lamps */
export const FLOATS: 16;
export const LAMPS: 8;
export function atLeast(color: Vec3, least: number): Vec3;
export function scatter(index: number): [number, number];
export type Vec3 = import("../base/pose.js").Vec3;
export type Moment = import("../timeline.js").Moment;
export type PackedScene = import("../shape/pack.js").PackedScene;
/**
 * view = world to screen, by column
 */
export type Eye = {
    view: number[];
    eye: Vec3;
    right: Vec3;
    up: Vec3;
    forward: Vec3;
    pixel: number;
};
export type Sun = {
    view: number[];
    sun: Vec3;
    spread: number;
    bias: number;
};
export type Lamps = {
    count: number;
    places: Float32Array;
    lights: Float32Array;
};
