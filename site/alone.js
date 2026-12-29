// Scenes around a piece of one: a part alone, or an example from the documents.
import { checkScene } from '../src/scene.js';
import { solidBox } from '../src/shape/field.js';

/** The materials that the examples in the documents name. */
export const MATERIALS = { red: { color: '#e2674c', rough: 0.4 }, blue: { color: '#3f7fb5', rough: 0.4 }, white: { color: '#f6ead2', rough: 0.45 }, wood: { color: '#a9744a', rough: 0.6 }, steel: { color: '#dfe4ea', rough: 0.25, metal: 1 }, gold: { color: '#e3aa3c', rough: 0.3 }, clay: { color: '#c9764f', rough: 0.55 } };
/** The parts that the examples with things name. */
export const PARTS = { wheel: [{ shape: 'ring', size: [2, 0.06], turn: [90, 0, 0], material: 'steel' }, { repeat: 'ring', count: 10, around: 'z', of: [{ shape: 'cylinder', size: 0.03, from: [0, 0, 0], to: [0, 2, 0], material: 'steel' }] }], cabin: [{ shape: 'box', size: [0.5, 0.45, 0.4], round: 0.08, at: [0, -0.3, 0], material: 'red' }] };

/**
 * One part alone, seen from a distance that fits its size.
 * @param {Record<string, Record<string, unknown>>} data a scene, or its materials and parts
 * @param {string} name
 * @returns {object}
 */
export function partAlone({ materials, parts }, name) {
  const alone = { materials, parts: { [name]: parts[name] }, things: [{ id: 'part', part: name }] };
  const { middle, half } = solidBox(checkScene(alone).scene.parts[name]);
  const lift = Math.max(0, half[1] - middle[1]); // a wheel is built around its middle; stand it on the ground
  return { ...alone, things: [{ id: 'part', part: name, at: [0, lift, 0] }], camera: { look: [middle[0], middle[1] + lift, middle[2]], orbit: 28, tilt: 14, distance: Math.max(0.6, Math.hypot(...half) * 4), fov: 34 } };
}

/**
 * A whole scene from a JSON block of the documents, which is a scene, a list of entries of a part, or a list of things.
 * @param {unknown} given
 * @returns {unknown}
 */
export function sceneFrom(given) {
  if (!Array.isArray(given)) return given;
  if (given.some((entry) => entry?.id || entry?.of?.id)) return { materials: MATERIALS, parts: PARTS, things: given, camera: { look: [0, 2.5, 0], orbit: 20, tilt: 8, distance: 10, fov: 34 } };
  const loose = { materials: MATERIALS, parts: { part: given } };
  return checkScene(loose).ok ? partAlone(loose, 'part') : loose; // a mistake is named by whoever shows it
}
