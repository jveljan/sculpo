/**
 * `load` takes a new or changed scene (only numbers are uploaded) and returns the milliseconds it took. `keepsUp`, asked at
 * the start of the next frame, tells whether the GPU was done with the last moving one. `finish` waits for the GPU (for measuring).
 * @param {HTMLCanvasElement | OffscreenCanvas} canvas
 * @returns {Renderer}
 */
export function createRenderer(canvas: HTMLCanvasElement | OffscreenCanvas): Renderer;
/** @typedef {import('./scene.js').Scene} Scene */
/** @typedef {import('./timeline.js').Moment} Moment */
/** @typedef {import('./pack.js').PackedScene} PackedScene */
/** @typedef {import('./gpu.js').Program} Program */
/** @typedef {import('./gpu.js').Picture} Picture */
/** @typedef {{scene: Scene, eye: import('./views.js').Eye, sun: import('./views.js').Sun, lamps: import('./views.js').Lamps, count: number, plain: number, jitter: [number, number], turn: number}} Frame one frame as numbers; plain = the first things, without groups */
/** @typedef {(grouped: boolean) => Program} Boxes the program for a kind of part, compiled when it is first needed */
/** @typedef {{gl: WebGL2RenderingContext, canvas: HTMLCanvasElement | OffscreenCanvas, half: boolean, things: Boxes, shadows: Boxes, backdrop: Program, copy: Program, shadow: Picture, instances: WebGLBuffer, boxes: WebGLVertexArrayObject, empty: WebGLVertexArrayObject}} Stage what stays the same */
/** @typedef {{scene: Scene | null, packed: PackedScene | null, texture: WebGLTexture | null, frame: Picture | null, sum: Picture | null, still: number, fence: WebGLSync | null}} State what changes */
/** @typedef {{load: (scene: Scene) => number, resize: (width: number, height: number) => void, draw: (moment: Moment, still: boolean) => boolean, keepsUp: () => boolean, finish: () => void, dispose: () => void}} Renderer */
export const STILL_FRAMES: 48;
export type Scene = import("./scene.js").Scene;
export type Moment = import("./timeline.js").Moment;
export type PackedScene = import("./pack.js").PackedScene;
export type Program = import("./gpu.js").Program;
export type Picture = import("./gpu.js").Picture;
/**
 * one frame as numbers; plain = the first things, without groups
 */
export type Frame = {
    scene: Scene;
    eye: import("./views.js").Eye;
    sun: import("./views.js").Sun;
    lamps: import("./views.js").Lamps;
    count: number;
    plain: number;
    jitter: [number, number];
    turn: number;
};
/**
 * the program for a kind of part, compiled when it is first needed
 */
export type Boxes = (grouped: boolean) => Program;
/**
 * what stays the same
 */
export type Stage = {
    gl: WebGL2RenderingContext;
    canvas: HTMLCanvasElement | OffscreenCanvas;
    half: boolean;
    things: Boxes;
    shadows: Boxes;
    backdrop: Program;
    copy: Program;
    shadow: Picture;
    instances: WebGLBuffer;
    boxes: WebGLVertexArrayObject;
    empty: WebGLVertexArrayObject;
};
/**
 * what changes
 */
export type State = {
    scene: Scene | null;
    packed: PackedScene | null;
    texture: WebGLTexture | null;
    frame: Picture | null;
    sum: Picture | null;
    still: number;
    fence: WebGLSync | null;
};
export type Renderer = {
    load: (scene: Scene) => number;
    resize: (width: number, height: number) => void;
    draw: (moment: Moment, still: boolean) => boolean;
    keepsUp: () => boolean;
    finish: () => void;
    dispose: () => void;
};
