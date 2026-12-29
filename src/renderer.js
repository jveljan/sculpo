// Draws a checked scene: the shape module packs its parts into numbers, and the render module draws them.
import { packScene } from './shape/pack.js';
import { createDrawer } from './render/drawer.js';

/** @typedef {import('./scene.js').Scene} Scene */
/** @typedef {Omit<import('./render/drawer.js').Drawer, 'load'> & {load: (scene: Scene) => number}} Renderer */

/**
 * `load` takes a new or changed scene and returns the milliseconds it took. The rest is described in render/drawer.js.
 * @param {HTMLCanvasElement | OffscreenCanvas} canvas
 * @returns {Renderer}
 */
export function createRenderer(canvas) {
  const drawer = createDrawer(canvas);
  return {
    ...drawer,
    load: (scene) => {
      const began = performance.now();
      drawer.load(packScene(scene), scene.light);
      return performance.now() - began;
    },
  };
}
