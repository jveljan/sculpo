// From the JSON of a scene to a movie. The only file that knows all modules: it hands each one its section, and gives the
// data of one to the next. No model takes part in this, and the same scene always gives the same movie.
import { complain, fields, refuseUnknown } from './base/read.js';
import { checkShape } from './shape/language.js';
import { compileShape } from './shape/compile.js';
import { checkMotion } from './motion/language.js';
import { compileMotion } from './motion/compile.js';
import { checkStage } from './stage/language.js';
import { compileStage } from './stage/compile.js';
import { checkFilm } from './film/language.js';
import { compileFilm } from './film/compile.js';

/**
 * @param {unknown} raw parsed JSON: {"shape", "motion", "stage", "film"}
 * @returns {{ok: boolean, movie: import('./contract.js').Movie | null, errors: string[]}} movie = null when something is wrong
 */
export function makeMovie(raw) {
  /** @type {string[]} */
  const errors = [];
  const place = (/** @type {string} */ path) => ({ path, errors });
  const given = fields(raw);
  refuseUnknown(given, ['shape', 'motion', 'stage', 'film'], place('scene'));
  const shapes = checkShape(given.shape, place('shape'));
  if (!Object.keys(shapes.parts).length) complain(place('shape.parts'), 'needs at least one part');
  const motion = checkMotion(given.motion, Object.keys(shapes.parts), place('motion'));
  if (!motion.things.length) complain(place('motion.things'), 'needs at least one thing');
  const stage = checkStage(given.stage, motion.things.map(({ id }) => id), place('stage'));
  const film = checkFilm(given.film, stage.cameras.map(({ name }) => name), place('film'));
  if (errors.length) return { ok: false, movie: null, errors };
  const shapeData = compileShape(shapes);
  const motionData = compileMotion(motion, shapeData.parts, place('motion'));
  const stageData = compileStage(stage, { parts: shapeData.parts, tracks: motionData.tracks, length: motionData.length });
  const filmData = compileFilm(film, { cameras: stage.cameras.map(({ name }) => name), events: motionData.events, length: motionData.length });
  return { ok: errors.length === 0, movie: errors.length ? null : { shape: shapeData, motion: motionData, stage: stageData, film: filmData }, errors };
}
