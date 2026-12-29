// One moment of a scene: the motion module says where the things are, the stage module where the camera is.
import { placesAt } from './motion/places.js';
import { cameraAt } from './stage/camera.js';

/** @typedef {import('./motion/places.js').Placed} Placed */
/** @typedef {{things: Placed[], camera: import('./stage/language.js').Camera}} Moment */

/**
 * Where every thing and the camera are at one second.
 * @param {import('./scene.js').Scene} scene
 * @param {number} second
 * @returns {Moment}
 */
export const momentAt = (scene, second) => ({ things: placesAt(scene.things, scene.cues, second), camera: cameraAt(scene.camera, scene.cues, second) });
