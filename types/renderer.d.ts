/** @typedef {import('./scene.js').Scene} Scene */
/** @typedef {Omit<import('./render/drawer.js').Drawer, 'load'> & {load: (scene: Scene) => number}} Renderer */
/**
 * `load` takes a new or changed scene and returns the milliseconds it took. The rest is described in render/drawer.js.
 * @param {HTMLCanvasElement | OffscreenCanvas} canvas
 * @returns {Renderer}
 */
export function createRenderer(canvas: HTMLCanvasElement | OffscreenCanvas): Renderer;
export type Scene = import("./scene.js").Scene;
export type Renderer = Omit<import("./render/drawer.js").Drawer, "load"> & {
    load: (scene: Scene) => number;
};
