// The language of the film: "shots" say which camera is seen until when, "filter" how the finished picture looks.
import { complain, fields, inside, list, number, refuseUnknown, word } from '../base/read.js';
import { when } from '../base/when.js';

/** @typedef {import('../base/read.js').Place} Place */
/** @typedef {import('../base/when.js').When} When */
/** @typedef {import('../contract.js').Filter} Filter */
/** @typedef {import('../contract.js').Shot} Shot */
/** @typedef {{camera: string, until: When | null, lasts: number, move: import('../contract.js').CameraMove, enter: Shot['enter'], enterFor: number, place: Place}} ShotPlan until = null and lasts = 0: a fair share of what is left */
/** @typedef {{shots: ShotPlan[], filter: Filter, fadeIn: number, fadeOut: number}} Film */

export const LIMITS = { shots: 60 };
/** @type {Filter} */
const NATURAL = { exposure: 1, contrast: 1, saturation: 1.05, warmth: 0, vignette: 0.12, grain: 0, glow: 0.25, bands: 0, outline: 0 };
/** @type {Record<string, Filter>} */
export const FILTERS = {
  natural: NATURAL,
  cartoon: { ...NATURAL, saturation: 1.25, contrast: 1.05, vignette: 0, bands: 3, outline: 1 },
  'warm film': { ...NATURAL, warmth: 0.35, contrast: 1.08, saturation: 0.95, vignette: 0.3, grain: 0.35, glow: 0.4 },
  noir: { ...NATURAL, saturation: 0, contrast: 1.35, vignette: 0.45, grain: 0.5 },
  dream: { ...NATURAL, exposure: 1.1, contrast: 0.9, saturation: 1.1, warmth: 0.1, glow: 0.9 },
  cold: { ...NATURAL, warmth: -0.35, saturation: 0.85, contrast: 1.05 },
};
/** @type {Record<string, import('../contract.js').CameraMove>} */
export const CAMERA_MOVES = {
  still: { orbit: 0, tilt: 0, distance: 1 },
  'push in': { orbit: 0, tilt: 0, distance: 0.7 },
  'pull out': { orbit: 0, tilt: 0, distance: 1.45 },
  'orbit left': { orbit: -35, tilt: 0, distance: 1 },
  'orbit right': { orbit: 35, tilt: 0, distance: 1 },
  rise: { orbit: 0, tilt: 18, distance: 1.1 },
};

/**
 * @param {unknown} raw a name, or fields with "look" as the name to start from
 * @param {Place} place
 * @returns {Filter}
 */
function filter(raw, place) {
  const given = typeof raw === 'string' ? { look: raw } : fields(raw);
  refuseUnknown(given, ['look', ...Object.keys(NATURAL)], place);
  const base = FILTERS[word(given.look, Object.keys(FILTERS), inside(place, '.look'))];
  const read = (/** @type {keyof Filter} */ name, /** @type {[number, number]} */ bounds) => number(given[name], base[name], bounds, inside(place, `.${name}`));
  return {
    exposure: read('exposure', [0.1, 5]), contrast: read('contrast', [0.3, 3]), saturation: read('saturation', [0, 3]), warmth: read('warmth', [-1, 1]), vignette: read('vignette', [0, 1]),
    grain: read('grain', [0, 1]), glow: read('glow', [0, 2]), bands: Math.round(read('bands', [0, 8])), outline: read('outline', [0, 1]),
  };
}

/**
 * @param {unknown} raw
 * @param {string[]} cameras the names that exist
 * @param {Place} place
 * @returns {ShotPlan}
 */
function shot(raw, cameras, place) {
  const given = fields(raw);
  refuseUnknown(given, ['camera', 'until', 'for', 'move', 'enter', 'enterFor'], place);
  const camera = given.camera === undefined ? cameras[0] : String(given.camera);
  if (!cameras.includes(camera)) complain(inside(place, '.camera'), `no camera ${JSON.stringify(given.camera)} (${cameras.join(', ')})`);
  if (given.until !== undefined && given.for !== undefined) complain(place, 'takes until or for, not both');
  const enter = word(given.enter, /** @type {const} */ (['cut', 'dissolve', 'fade']), inside(place, '.enter'));
  return {
    camera, until: given.until === undefined ? null : when(given.until, inside(place, '.until')), lasts: number(given.for, 0, [0.1, 180], inside(place, '.for')),
    move: CAMERA_MOVES[word(given.move, Object.keys(CAMERA_MOVES), inside(place, '.move'))], enter, enterFor: enter === 'cut' ? 0 : number(given.enterFor, 0.8, [0.1, 5], inside(place, '.enterFor')), place,
  };
}

/**
 * Check the "film" section of a scene. Without shots, the first camera is seen all the time.
 * @param {unknown} raw
 * @param {string[]} cameras the names that exist
 * @param {Place} place
 * @returns {Film}
 */
export function checkFilm(raw, cameras, place) {
  const given = fields(raw);
  refuseUnknown(given, ['shots', 'filter', 'fadeIn', 'fadeOut'], place);
  const written = given.shots === undefined ? [{}] : list(given.shots);
  if (!written.length || written.length > LIMITS.shots) complain(inside(place, '.shots'), `needs 1 to ${LIMITS.shots}`);
  const shots = written.slice(0, LIMITS.shots).map((value, index) => shot(value, cameras, inside(place, `.shots[${index}]`)));
  return { shots, filter: filter(given.filter, inside(place, '.filter')), fadeIn: number(given.fadeIn, 0, [0, 5], inside(place, '.fadeIn')), fadeOut: number(given.fadeOut, 0, [0, 5], inside(place, '.fadeOut')) };
}
