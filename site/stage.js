// A place for one scene: a still picture until someone presses Play, then the engine. So a page with two of them starts no
// graphics work by itself.
import { checkScene } from '../src/scene.js';
import { createPlayer } from '../src/player.js';

/** @typedef {{show: (raw: unknown, still?: string) => string[], start: () => void}} Stage show gives back the mistakes; with a still picture it does not start the engine */

/**
 * @template {Element} Kind
 * @param {ParentNode} place
 * @param {string} selector
 * @param {new () => Kind} kind
 * @returns {Kind}
 */
export function find(place, selector, kind) {
  const found = place.querySelector(selector);
  if (!(found instanceof kind)) throw new Error(`the page has no ${selector}`);
  return found;
}

/**
 * @param {HTMLElement} box holds a canvas, an image and a button
 * @returns {Stage}
 */
export function createStage(box) {
  const [canvas, image, button] = [find(box, 'canvas', HTMLCanvasElement), find(box, 'img', HTMLImageElement), find(box, 'button', HTMLButtonElement)];
  /** @type {{player: import('../src/player.js').Player | null, scene: import('../src/scene.js').Scene | null}} */
  const state = { player: null, scene: null };
  const label = () => { button.textContent = state.player?.report().playing ? 'Pause' : 'Play'; };
  const start = () => {
    if (state.player || !state.scene) return;
    try {
      state.player = createPlayer(canvas, { wheel: false });
      state.player.show(state.scene);
      image.hidden = true;
    } catch (problem) { button.disabled = true; button.textContent = problem instanceof Error ? problem.message : String(problem); }
  };
  button.addEventListener('click', () => {
    if (!state.player) { start(); if (state.player) label(); return; }
    if (state.player.report().playing) state.player.pause(); else state.player.play();
    label();
  });
  return {
    start: () => { start(); if (state.player) label(); },
    show: (raw, still) => {
      const { ok, scene, errors } = checkScene(raw);
      if (!ok) return errors;
      state.scene = scene;
      if (state.player) { if (still) state.player.seek(0); state.player.show(scene); } else if (still) image.src = still;
      return [];
    },
  };
}
