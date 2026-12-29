// The scene language as a whole. A scene is plain JSON data, never code. Every module reads its own sections of it; this file
// joins them, and is the only place that knows them all: shape (materials, parts), motion (things), stage (light, camera).
// Cues move both things and the camera, so they are read here with the help of motion and stage.
import { cue, LIMITS as CUE_LIMITS } from './base/cue.js';
import { complain, fields, inside, list, refuseUnknown } from './base/read.js';
import { LIMITS as SHAPE_LIMITS, readMaterials, readParts } from './shape/language.js';
import { SHAPES } from './shape/shapes.js';
import { goal, idOf, LIMITS as MOTION_LIMITS, readThings, writtenThings } from './motion/language.js';
import { camera, frame, light } from './stage/language.js';
import { framed, FRAMES } from './stage/frame.js';
import { boxesOf, filledAt, secondsOf } from './extent.js';

/** @typedef {import('./shape/shapes.js').Primitive} Primitive */
/** @typedef {import('./shape/language.js').Material} Material */
/** @typedef {import('./motion/language.js').Thing} Thing */
/** @typedef {import('./stage/language.js').Camera} Camera */
/** @typedef {import('./stage/language.js').Light} Light */
/** @typedef {import('./base/cue.js').Cue} Cue */
/** @typedef {{light: Light, materials: Record<string, Material>, parts: Record<string, Primitive[]>, things: Thing[], camera: Camera, cues: Cue[], length: number}} Scene */
/** @typedef {{ok: boolean, scene: Scene, errors: string[]}} Checked */

export const LIMITS = { ...SHAPE_LIMITS, ...MOTION_LIMITS, ...CUE_LIMITS };
export { SHAPES };

/**
 * Work out the camera where it frames things: the stage asks where they are, shape and motion know it.
 * @param {Scene} scene
 * @param {string[]} first what the camera frames at the start (empty = nothing)
 * @param {import('./stage/frame.js').Shot[]} shots
 * @returns {Scene}
 */
function withFrames(scene, first, shots) {
  if (!first.length && !shots.some((shot) => shot.frame.length)) return scene;
  const boxes = boxesOf(scene.parts);
  return { ...scene, ...framed(scene.camera, first, shots, { things: scene.things, seconds: secondsOf(scene), roomAt: (second) => filledAt(scene, boxes, second) }) };
}

/**
 * Check a raw scene and fill in the defaults. The scene in the answer is always safe to draw; use it only when ok.
 * @param {unknown} raw parsed JSON
 * @returns {Checked}
 */
export function checkScene(raw) {
  /** @type {string[]} */
  const errors = [];
  const given = fields(raw);
  const at = (/** @type {string} */ path) => ({ path, errors });
  refuseUnknown(given, ['light', 'materials', 'parts', 'things', 'camera', 'cues'], at('scene'));
  const materials = readMaterials(given.materials, at('materials'));
  const parts = readParts(given.parts, Object.keys(materials), at('parts'));
  const written = writtenThings(given.things, at('things'));
  const counts = { parts: Object.keys(fields(given.parts)).length, things: written.length, cues: list(given.cues).length };
  Object.entries(counts).filter(([name, count]) => count > LIMITS[/** @type {keyof typeof counts} */ (name)]).forEach(([name, count]) => complain(at(name), `at most ${LIMITS[/** @type {keyof typeof counts} */ (name)]}, got ${count}`)); // the keys of counts
  const ids = written.map(idOf);
  const things = readThings(written, Object.keys(parts));
  const shots = list(given.cues).slice(0, LIMITS.cues).map((value, index) => {
    const place = at(`cues[${index}]`);
    const step = cue(value, { ids, thing: goal, camera }, place);
    return { step, frame: step.who === 'camera' ? frame(fields(fields(value).to).frame, ids, inside(place, '.to.frame')) : [] };
  }).toSorted((one, other) => one.step.at - other.step.at);
  if (shots.filter((shot) => shot.frame.length).length > FRAMES) complain(at('cues'), `at most ${FRAMES} of them with frame`);
  const cues = shots.map(({ step }) => step);
  const first = frame(fields(given.camera).frame, ids, at('camera.frame'));
  const scene = { light: light(given.light, at('light')), materials, parts, things, camera: camera(fields(given.camera), at('camera')), cues, length: Math.max(0, ...cues.map((step) => step.at + step.for)) };
  return { ok: errors.length === 0, scene: errors.length ? scene : withFrames(scene, first, shots), errors };
}
