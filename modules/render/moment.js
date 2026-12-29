// One moment of a movie as plain numbers: where everything stands, what the camera sees, how dark a fade is. Pure: the same second
// always gives the same answer, so a movie can be played, scrubbed or drawn as stills.
import { rowAt, placeAt } from '../base/track.js';
import { VIEW } from '../contract.js';

/** @typedef {import('../contract.js').Movie} Movie */
/** @typedef {import('../contract.js').Camera} Camera */
/** @typedef {import('../contract.js').Shot} Shot */
/** @typedef {{part: number, place: import('../base/track.js').Place}} Placed */
/** @typedef {{things: Placed[], views: {camera: Camera, share: number}[], fade: number}} Moment views: usually one; two while one shot dissolves into the next */

/**
 * @param {Movie} movie
 * @param {Shot} shot
 * @param {number} second
 * @returns {Camera}
 */
function cameraIn({ stage }, shot, second) {
  const [x, y, z, orbit, tilt, distance, fov] = rowAt(stage.cameras[shot.camera].rows, VIEW, second);
  const share = Math.max(0, Math.min(1, (second - shot.from) / Math.max(shot.to - shot.from, 1e-3)));
  const eased = share * share * (3 - 2 * share);
  return { look: [x, y, z], orbit: orbit + shot.move.orbit * eased, tilt: Math.min(88, tilt + shot.move.tilt * eased), distance: distance * (1 + (shot.move.distance - 1) * eased), fov };
}

/**
 * @param {Movie} movie
 * @param {number} second
 * @returns {Moment}
 */
export function momentAt(movie, second) {
  const { shots, length, fadeIn, fadeOut } = movie.film;
  const index = Math.max(0, shots.findLastIndex(({ from }) => from <= second));
  const shot = shots[index];
  const into = second - shot.from;
  const next = shots[index + 1];
  const dark = [fadeIn ? second / fadeIn : 1, fadeOut ? (length - second) / fadeOut : 1, shot.enter === 'fade' ? into / shot.enterFor * 2 : 1, next?.enter === 'fade' ? (shot.to - second) / next.enterFor * 2 : 1];
  const share = shot.enter === 'dissolve' && into < shot.enterFor ? into / shot.enterFor : 1;
  const view = { camera: cameraIn(movie, shot, second), share: 1 };
  return {
    things: movie.motion.tracks.flatMap(({ part, rows }) => (part < 0 ? [] : [{ part, place: placeAt(rows, second) }])),
    views: share < 1 ? [{ camera: cameraIn(movie, shots[index - 1], second), share: 1 }, { ...view, share }] : [view],
    fade: Math.max(0, Math.min(1, ...dark)),
  };
}
