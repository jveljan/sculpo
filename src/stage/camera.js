// Where the camera is at one moment.
import { played } from '../base/cue.js';

/** @typedef {import('./language.js').Camera} Camera */

/**
 * @param {Camera} camera at the start
 * @param {import('../base/cue.js').Cue[]} cues by start time; those of things are left alone
 * @param {number} second
 * @returns {Camera}
 */
export const cameraAt = (camera, cues, second) => played(camera, cues.filter(({ who }) => who === 'camera'), second);
