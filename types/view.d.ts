/** @typedef {{orbit: number, tilt: number, zoom: number, held: boolean, moved: boolean}} Look degrees added to the scene's camera; moved = changed since the last frame */
/** @typedef {import('./timeline.js').Moment} Moment */
/**
 * @param {HTMLCanvasElement} canvas
 * @param {boolean} wheel take the wheel for zooming; leave it off where the page around the canvas scrolls
 * @returns {Look}
 */
export function lookAround(canvas: HTMLCanvasElement, wheel: boolean): Look;
/**
 * A moment, seen from where the person turned the camera to.
 * @param {Moment} moment
 * @param {Look} look
 * @returns {Moment}
 */
export function seenFrom(moment: Moment, look: Look): Moment;
/**
 * degrees added to the scene's camera; moved = changed since the last frame
 */
export type Look = {
    orbit: number;
    tilt: number;
    zoom: number;
    held: boolean;
    moved: boolean;
};
export type Moment = import("./timeline.js").Moment;
