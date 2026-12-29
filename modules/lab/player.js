// Plays one scene on a canvas and shows how quick it is. When a device cannot keep up, the picture gets coarser, never slower.
import { makeMovie } from '../scene.js';
import { createRenderer } from '../render/renderer.js';

/** @typedef {import('../contract.js').Movie} Movie */
/** @typedef {import('../render/renderer.js').Kind} Kind */
/** @typedef {{second: number, length: number, frames: number, sharp: number, ready: boolean}} Shown frames = per second; sharp = share of the screen's own pixels */
/** @typedef {{show: (raw: unknown, kind: Kind) => Promise<string[]>, play: (on: boolean) => void, seek: (second: number) => void, playing: () => boolean}} Player */

const [LEAST, MOST] = [0.4, 1];

/**
 * @param {HTMLCanvasElement} canvas
 * @param {(shown: Shown) => void} tell called with every frame
 * @returns {Player}
 */
export function createPlayer(canvas, tell) {
  const renderer = createRenderer(canvas);
  /** @type {{movie: Movie | null, ready: boolean, playing: boolean, second: number, before: number, sharp: number, slow: number, quick: number, frames: number[], turn: number}} */
  const state = { movie: null, ready: false, playing: true, second: 0, before: 0, sharp: MOST, slow: 0, quick: 0, frames: [], turn: 0 };
  const fit = () => {
    const share = Math.min(devicePixelRatio, 2) * state.sharp;
    const [width, height] = [Math.round(canvas.clientWidth * share), Math.round(canvas.clientHeight * share)];
    if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
    renderer.resize(width, height);
  };
  const adapt = (/** @type {number} */ took) => {
    state.slow = took > 24 ? state.slow + 1 : Math.max(0, state.slow - 0.5);
    state.quick = took < 17.5 ? state.quick + 1 : 0;
    if (state.slow > 12 && state.sharp > LEAST) { state.sharp = Math.max(LEAST, state.sharp * 0.8); state.slow = 0; }
    if (state.quick > 400 && state.sharp < MOST) { state.sharp = Math.min(MOST, state.sharp * 1.15); state.quick = 0; }
  };
  const frame = (/** @type {number} */ now) => {
    requestAnimationFrame(frame);
    const took = now - state.before;
    state.before = now;
    if (!state.movie || !state.ready || !canvas.clientWidth) return;
    if (state.playing) {
      state.second = (state.second + Math.min(took, 100) / 1000) % state.movie.film.length;
      state.frames = [...state.frames.slice(-59), took];
      adapt(took);
    }
    fit();
    renderer.draw(state.second, !state.playing);
    tell({ second: state.second, length: state.movie.film.length, frames: 1000 * state.frames.length / Math.max(1, state.frames.reduce((sum, one) => sum + one, 0)), sharp: state.sharp, ready: true });
  };
  requestAnimationFrame(frame);
  return {
    play: (on) => { state.playing = on; },
    playing: () => state.playing,
    seek: (second) => { state.second = second; },
    show: async (raw, kind) => {
      const turn = state.turn += 1;
      state.ready = false;
      const awake = () => new Promise((resolve) => { setTimeout(resolve, 0); });
      await awake();
      const { movie, errors } = makeMovie(raw);
      if (!movie) return errors;
      renderer.load(movie, kind);
      Object.assign(state, { movie, second: 0, frames: [], sharp: MOST, slow: 0, quick: 0 });
      while (state.turn === turn && !renderer.prepare()) await awake(); // one part at a time
      if (state.turn === turn) state.ready = true;
      return [];
    },
  };
}
