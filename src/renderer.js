// Draws a checked scene with WebGL2. Every thing is a box on the GPU, and the pixels of that box walk through the distance
// field of that one part. So the cost follows the pixels covered, not the number of things times the number of solids.
// While nothing moves, frames are averaged (soft shadows, smooth edges); after STILL_FRAMES of them drawing stops.
import { stretch } from './pose.js';
import { packScene, WIDTH } from './pack.js';
import { freePicture, makePicture, makeProgram, makeShadow, setTexture, setValues } from './gpu.js';
import { BACKDROP_FRAGMENT, BOX_VERTEX, COPY_FRAGMENT, FULL_VERTEX, SHADOW_FRAGMENT, THING_FRAGMENT, withGroups } from './shaders.js';
import { atLeast, eyeOf, FLOATS, lampsOf, placeThings, scatter, sunOf } from './views.js';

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

export const STILL_FRAMES = 48;
const SHADOW_SIZE = 1024;
const NIGHT = { fill: 0.16, ground: 0.08 }; // a night is dark blue, not black: a dark ground under a dark sky would show nothing
const [SCENE_UNIT, SHADOW_UNIT, PICTURE_UNIT] = [0, 1, 2];

/**
 * @param {WebGL2RenderingContext} gl
 * @param {string} fragment
 * @returns {Boxes}
 */
function makeBoxes(gl, fragment) {
  const plain = makeProgram(gl, BOX_VERTEX, fragment);
  /** @type {{program: Program | null}} */
  const second = { program: null };
  return (grouped) => (grouped ? (second.program ??= makeProgram(gl, BOX_VERTEX, withGroups(fragment))) : plain);
}

/**
 * Point the attributes of the boxes at a thing in the bound instance buffer.
 * @param {WebGL2RenderingContext} gl
 * @param {number} first
 * @returns {void}
 */
const startAt = (gl, first) => [0, 1, 2, 3].forEach((slot) => gl.vertexAttribPointer(slot, 4, gl.FLOAT, false, FLOATS * 4, first * FLOATS * 4 + slot * 16));

/**
 * @param {HTMLCanvasElement | OffscreenCanvas} canvas
 * @returns {Stage}
 */
function makeStage(canvas) {
  const gl = /** @type {WebGL2RenderingContext | null} */ (canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' })); // asked for webgl2
  if (!gl) throw new Error('This browser has no WebGL2, so the scene cannot be drawn.');
  const half = Boolean(gl.getExtension('EXT_color_buffer_float') ?? gl.getExtension('EXT_color_buffer_half_float'));
  const [instances, boxes, empty] = [gl.createBuffer(), gl.createVertexArray(), gl.createVertexArray()];
  gl.bindVertexArray(boxes);
  gl.bindBuffer(gl.ARRAY_BUFFER, instances);
  [0, 1, 2, 3].forEach((slot) => { gl.enableVertexAttribArray(slot); gl.vertexAttribDivisor(slot, 1); });
  return {
    gl, canvas, half, instances, boxes, empty, shadow: makeShadow(gl, SHADOW_SIZE),
    things: makeBoxes(gl, THING_FRAGMENT), shadows: makeBoxes(gl, SHADOW_FRAGMENT),
    backdrop: makeProgram(gl, FULL_VERTEX, BACKDROP_FRAGMENT), copy: makeProgram(gl, FULL_VERTEX, COPY_FRAGMENT),
  };
}

/**
 * Put the solids of a scene in a float texture.
 * @param {WebGL2RenderingContext} gl
 * @param {PackedScene} packed
 * @returns {WebGLTexture}
 */
function uploadScene(gl, packed) {
  const texture = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0 + SCENE_UNIT);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, WIDTH, packed.height, 0, gl.RGBA, gl.FLOAT, packed.texels);
  [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach((side) => gl.texParameteri(gl.TEXTURE_2D, side, gl.NEAREST));
  return texture;
}

/**
 * Draw all boxes: the plain ones, then those with groups.
 * @param {WebGL2RenderingContext} gl
 * @param {Boxes} boxes
 * @param {Frame} frame
 * @param {(program: Program) => void} prepare sets the uniforms
 * @returns {void}
 */
function drawBoxes(gl, boxes, { plain, count }, prepare) {
  [{ grouped: false, first: 0, last: plain }, { grouped: true, first: plain, last: count }].filter(({ first, last }) => last > first).forEach(({ grouped, first, last }) => {
    const program = boxes(grouped);
    gl.useProgram(program.program);
    prepare(program);
    startAt(gl, first);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, last - first);
  });
}

/**
 * Point the GPU at a picture.
 * @param {WebGL2RenderingContext} gl
 * @param {Picture} picture
 * @returns {void}
 */
function aim(gl, picture) {
  gl.bindFramebuffer(gl.FRAMEBUFFER, picture.frame);
  gl.viewport(0, 0, picture.width, picture.height);
}

/**
 * The boxes as the sun sees them.
 * @param {Stage} stage
 * @param {WebGLTexture | null} texture
 * @param {Frame} frame
 * @returns {void}
 */
function drawShadow({ gl, shadow, shadows }, texture, frame) {
  gl.activeTexture(gl.TEXTURE0 + SHADOW_UNIT); gl.bindTexture(gl.TEXTURE_2D, null); // never read the shadow map while drawing it
  aim(gl, shadow);
  gl.clear(gl.DEPTH_BUFFER_BIT);
  drawBoxes(gl, shadows, frame, (program) => {
    setTexture(gl, program, 'uScene', SCENE_UNIT, texture);
    setValues(gl, program, { uView: frame.sun.view, uEye: stretch(frame.sun.sun, -1), uFlat: 1, uJitter: [0, 0] });
  });
}

/**
 * Sun, sky and lamps for a program that lights surfaces.
 * @param {Stage} stage
 * @param {Program} program
 * @param {Frame} frame
 * @returns {void}
 */
function setLight({ gl, shadow }, program, { scene, sun, lamps, turn }) {
  setTexture(gl, program, 'uShadow', SHADOW_UNIT, shadow.texture);
  setValues(gl, program, { uSunView: sun.view, uSun: sun.sun, uSky: scene.light.sky, uFill: atLeast(scene.light.sky, NIGHT.fill), uGround: atLeast(scene.light.ground, NIGHT.ground), uStrength: scene.light.sun.strength, uSpread: sun.spread, uBias: sun.bias, uTurn: turn });
  gl.uniform1i(program.at('uGlows'), lamps.count);
  gl.uniform3fv(program.at('uGlowAt'), lamps.places);
  gl.uniform3fv(program.at('uGlow'), lamps.lights);
}

/**
 * The things, then the ground and sky behind them.
 * @param {Stage} stage
 * @param {WebGLTexture | null} texture
 * @param {Picture} picture
 * @param {Frame} frame
 * @returns {void}
 */
function drawPicture(stage, texture, picture, frame) {
  const { gl, things, backdrop } = stage;
  const { eye, jitter } = frame;
  aim(gl, picture);
  gl.clear(gl.DEPTH_BUFFER_BIT);
  drawBoxes(gl, things, frame, (program) => {
    setTexture(gl, program, 'uScene', SCENE_UNIT, texture);
    setLight(stage, program, frame);
    setValues(gl, program, { uView: eye.view, uEye: eye.eye, uEyeWorld: eye.eye, uFlat: 0, uPixel: eye.pixel, uJitter: jitter });
  });
  gl.disable(gl.CULL_FACE);
  gl.bindVertexArray(stage.empty);
  gl.useProgram(backdrop.program);
  setLight(stage, backdrop, frame);
  setValues(gl, backdrop, { uView: eye.view, uEyeWorld: eye.eye, uRight: eye.right, uUp: eye.up, uForward: eye.forward, uJitter: jitter });
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.disable(gl.DEPTH_TEST);
}

/**
 * Copy a picture to the canvas.
 * @param {Stage} stage
 * @param {Picture} picture
 * @param {boolean} smooth soften stair steps
 * @returns {void}
 */
function show({ gl, canvas, copy }, picture, smooth) {
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.useProgram(copy.program);
  setValues(gl, copy, { uStep: [1 / picture.width, 1 / picture.height], uSmooth: smooth ? 1 : 0 });
  setTexture(gl, copy, 'uPicture', PICTURE_UNIT, picture.texture);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

/**
 * Mix a picture into the average of the still frames.
 * @param {Stage} stage
 * @param {Picture} picture
 * @param {Picture} sum
 * @param {number} already frames in the average
 * @returns {void}
 */
function average({ gl, copy }, picture, sum, already) {
  aim(gl, sum);
  gl.useProgram(copy.program);
  setValues(gl, copy, { uSmooth: 0 });
  setTexture(gl, copy, 'uPicture', PICTURE_UNIT, picture.texture);
  gl.enable(gl.BLEND); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA); gl.blendColor(0, 0, 0, 1 / (already + 1));
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.disable(gl.BLEND);
}

/**
 * Draw one frame. A still frame is a little off to the side each time and goes into the average.
 * @param {Stage} stage
 * @param {State} state
 * @param {Moment} moment
 * @param {boolean} still nothing moved since the last frame
 * @returns {boolean} true when the picture is finished and the next still frame would change nothing
 */
function drawFrame(stage, state, moment, still) {
  const { gl } = stage;
  const { scene, packed, frame: picture, sum } = state;
  if (!scene || !packed || !picture || !sum) return true;
  if (!still) state.still = 0;
  if (state.still >= STILL_FRAMES) return true;
  const first = state.still === 0;
  const [across, along] = first ? [0.5, 0.5] : scatter(state.still);
  const { placed, plain } = placeThings(moment, packed);
  /** @type {Frame} */
  const frame = {
    scene, plain, count: placed.length / FLOATS, lamps: lampsOf(moment, packed), turn: state.still * 2.4, eye: eyeOf(moment.camera, picture.width, picture.height),
    sun: sunOf(placed, scene.light.sun, first ? [0, 0] : [(across - 0.5) * 5, (along - 0.5) * 5]), jitter: [(across - 0.5) * 2 / picture.width, (along - 0.5) * 2 / picture.height],
  };
  gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.enable(gl.CULL_FACE); gl.cullFace(gl.FRONT);
  gl.bindBuffer(gl.ARRAY_BUFFER, stage.instances);
  gl.bufferData(gl.ARRAY_BUFFER, placed, gl.STREAM_DRAW);
  gl.bindVertexArray(stage.boxes);
  drawShadow(stage, state.texture, frame);
  drawPicture(stage, state.texture, picture, frame);
  if (!still) {
    show(stage, picture, true);
    gl.deleteSync(state.fence);
    state.fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    return false;
  }
  average(stage, picture, sum, state.still);
  show(stage, sum, first);
  state.still += 1;
  return state.still >= STILL_FRAMES;
}

/**
 * `load` takes a new or changed scene (only numbers are uploaded) and returns the milliseconds it took. `keepsUp`, asked at
 * the start of the next frame, tells whether the GPU was done with the last moving one. `finish` waits for the GPU (for measuring).
 * @param {HTMLCanvasElement | OffscreenCanvas} canvas
 * @returns {Renderer}
 */
export function createRenderer(canvas) {
  const stage = makeStage(canvas);
  const { gl, half } = stage;
  /** @type {State} */
  const state = { scene: null, packed: null, texture: null, frame: null, sum: null, still: 0, fence: null };
  return {
    load: (scene) => {
      const began = performance.now();
      const packed = packScene(scene);
      gl.deleteTexture(state.texture);
      Object.assign(state, { scene, packed, texture: uploadScene(gl, packed), still: 0 });
      return performance.now() - began;
    },
    resize: (width, height) => {
      if (state.frame?.width === width && state.frame.height === height) return;
      freePicture(gl, state.frame); freePicture(gl, state.sum);
      Object.assign(state, { frame: makePicture(gl, width, height, { half, depth: true }), sum: makePicture(gl, width, height, { half, depth: false }), still: 0 });
    },
    draw: (moment, still) => drawFrame(stage, state, moment, still),
    keepsUp: () => !state.fence || gl.getSyncParameter(state.fence, gl.SYNC_STATUS) === gl.SIGNALED,
    finish: () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)),
    dispose: () => gl.getExtension('WEBGL_lose_context')?.loseContext(),
  };
}
