// The renderer: takes a movie and draws any second of it. The steps are always the same: the shadow map, the things and the
// ground, glow, and the filter. How the things themselves are drawn is up to a drawer: triangles (meshes.js) or rays (rays.js).
import { stretch } from '../base/pose.js';
import { blendPicture, freePicture, makePicture, makeProgram, makeShadow, setTexture, setValues, settlePicture } from './gpu.js';
import { COPY_FRAGMENT, FINISH_FRAGMENT, GLOW_FRAGMENT } from './finishShaders.js';
import { BACKDROP_FRAGMENT, FULL_VERTEX } from './light.js';
import { createMeshes } from './meshes.js';
import { createRays } from './rays.js';
import { momentAt } from './moment.js';
import { atLeast, ballsOf, eyeOf, lampsOf, scatter, sunOf } from './views.js';

/** @typedef {import('../contract.js').Movie} Movie */
/** @typedef {import('./moment.js').Moment} Moment */
/** @typedef {import('./gpu.js').Program} Program */
/** @typedef {import('./gpu.js').Picture} Picture */
/** @typedef {import('./rays.js').Drawer} Drawer */
/** @typedef {'triangles' | 'rays'} Kind */
/** @typedef {{sun: import('./views.js').Sun, lamps: import('./views.js').Lamps, turn: number, jitter: [number, number]}} Lit what all views of a frame share; jitter in pixels */
/** @typedef {{drawn: Picture, light: Picture, sum: Picture, small: [Picture, Picture], ready: Picture}} Pictures drawn = with several samples per pixel; light = one, before the filter; ready = after it */
/** @typedef {{load: (movie: Movie, kind?: Kind) => void, prepare: () => boolean, resize: (width: number, height: number) => void, draw: (second: number, still: boolean) => boolean, keepsUp: () => boolean, finish: () => void, dispose: () => void}} Renderer */

export const STILL_FRAMES = 32; // while nothing moves this many frames are averaged: soft shadows, smooth edges
const SHADOW_SIZE = 2048;
const NIGHT = { fill: 0.16, ground: 0.08 }; // a night is dark blue, not black: a dark ground under a dark sky would show nothing
const [SHADOW_UNIT, PICTURE_UNIT, GLOW_UNIT] = [1, 2, 3];

/**
 * `load` takes a movie; `prepare` is called until it answers true (one part at a time, so a page can show that it works).
 * `draw` answers true when a still picture is finished. `keepsUp`, asked at the start of the next frame, tells whether the
 * GPU was done with the last one. `finish` waits for the GPU (for measuring).
 * @param {HTMLCanvasElement | OffscreenCanvas} canvas
 * @returns {Renderer}
 */
export function createRenderer(canvas) {
  const gl = /** @type {WebGL2RenderingContext | null} */ (canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' })); // asked for webgl2
  if (!gl) throw new Error('This browser has no WebGL2, so the scene cannot be drawn.');
  if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) throw new Error('This device cannot draw into pictures with more than 8 bits per color.');
  gl.getExtension('OES_texture_float_linear');
  const full = (/** @type {string} */ fragment) => makeProgram(gl, FULL_VERTEX, fragment);
  const [backdrop, glowing, finishing, copy] = [full(BACKDROP_FRAGMENT), full(GLOW_FRAGMENT), full(FINISH_FRAGMENT), full(COPY_FRAGMENT)];
  const [shadow, empty] = [makeShadow(gl, SHADOW_SIZE), gl.createVertexArray()];
  /** @type {{movie: Movie | null, drawer: Drawer | null, ready: boolean, pictures: Pictures | null, still: number, fence: WebGLSync | null, size: [number, number]}} */
  const state = { movie: null, drawer: null, ready: false, pictures: null, still: 0, fence: null, size: [1, 1] };

  const aim = (/** @type {Picture} */ picture) => { gl.bindFramebuffer(gl.FRAMEBUFFER, picture.frame); gl.viewport(0, 0, picture.width, picture.height); };
  const cover = (/** @type {Program} */ program, /** @type {() => void} */ prepare) => { gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.bindVertexArray(empty); gl.useProgram(program.program); prepare(); gl.drawArrays(gl.TRIANGLES, 0, 3); };

  const remake = () => {
    const [width, height] = state.size;
    if (state.pictures) Object.values(state.pictures).flat().forEach((picture) => freePicture(gl, picture));
    const samples = Math.min(state.drawer?.samples ?? 0, gl.getParameter(gl.MAX_SAMPLES));
    const plain = (/** @type {boolean} */ half, scale = 1) => makePicture(gl, Math.max(1, Math.ceil(width / scale)), Math.max(1, Math.ceil(height / scale)), { half, depth: false, samples: 0 });
    state.pictures = { drawn: makePicture(gl, width, height, { half: true, depth: true, samples }), light: plain(true), sum: plain(true), small: [plain(true, 4), plain(true, 4)], ready: plain(false) };
    state.still = 0;
  };

  /** @type {(program: Program, movie: Movie, lit: Lit, eye: import('./views.js').Eye) => void} */
  const setLight = (program, { stage: { light }, film: { filter } }, { sun, lamps, turn }, eye) => {
    setTexture(gl, program, 'uShadow', SHADOW_UNIT, shadow.texture);
    setValues(gl, program, {
      uSunView: sun.view, uSun: sun.sun, uShine: stretch(light.sun.color, light.sun.strength), uSky: light.sky, uHorizon: light.horizon, uFill: atLeast(light.sky, NIGHT.fill), uGround: atLeast(light.ground, NIGHT.ground),
      uSpread: sun.spread, uBias: sun.bias, uTurn: turn, uBands: filter.bands, uHaze: light.haze, uWide: sun.wide, uEyeWorld: eye.eye, uView: eye.view,
    });
    gl.uniform1i(program.at('uGlows'), lamps.count);
    gl.uniform3fv(program.at('uGlowAt'), lamps.places);
    gl.uniform3fv(program.at('uGlow'), lamps.lights);
  };

  /** @type {(drawer: Drawer, sun: import('./views.js').Sun) => void} */
  const drawShadow = (drawer, sun) => {
    gl.activeTexture(gl.TEXTURE0 + SHADOW_UNIT); gl.bindTexture(gl.TEXTURE_2D, null); // never read the shadow map while drawing it
    aim(shadow);
    gl.enable(gl.DEPTH_TEST); gl.clear(gl.DEPTH_BUFFER_BIT);
    drawer.shadow((program) => setValues(gl, program, { uView: sun.view, uEye: stretch(sun.sun, -1), uFlat: 1, uJitter: [0, 0] }));
  };

  /** @type {(movie: Movie, drawer: Drawer, pictures: Pictures, lit: Lit, view: Moment['views'][number]) => void} */
  const drawView = (movie, drawer, { drawn, light }, lit, { camera, share }) => {
    const eye = eyeOf(camera, drawn.width, drawn.height);
    /** @type {[number, number]} */
    const jitter = [lit.jitter[0] * 2 / drawn.width, lit.jitter[1] * 2 / drawn.height];
    aim(drawn);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.clear(gl.DEPTH_BUFFER_BIT);
    drawer.draw((program) => { setLight(program, movie, lit, eye); setValues(gl, program, { uEye: eye.eye, uFlat: 0, uPixel: eye.pixel, uJitter: jitter }); });
    gl.disable(gl.CULL_FACE); gl.bindVertexArray(empty); gl.useProgram(backdrop.program);
    setLight(backdrop, movie, lit, eye);
    setValues(gl, backdrop, { uRight: eye.right, uUp: eye.up, uForward: eye.forward, uJitter: jitter });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (share >= 1) settlePicture(gl, drawn, light);
    else { const other = state.pictures?.sum; if (other) { settlePicture(gl, drawn, other); mixInto(other, light, share); } }
  };

  /** @type {(from: Picture, to: Picture, share: number) => void} */
  const mixInto = (from, to, share) => {
    aim(to);
    blendPicture(gl, share, () => cover(copy, () => { setValues(gl, copy, { uSmooth: 0 }); setTexture(gl, copy, 'uPicture', PICTURE_UNIT, from.texture); }));
  };

  /** @type {(movie: Movie, pictures: Pictures, light: Picture, fade: number, smooth: boolean) => void} */
  const develop = ({ film: { filter } }, { small, ready }, light, fade, smooth) => {
    const glows = filter.glow > 0;
    if (glows) [[light, small[0]], [small[0], small[1]], [small[1], small[0]], [small[0], small[1]], [small[1], small[0]]].forEach(([from, to], index) => { aim(to); const wide = index < 3 ? 1 : 2.5; cover(glowing, () => { setValues(gl, glowing, { uStep: index % 2 ? [wide / to.width, 0] : [0, index ? wide / to.height : 0], uFirst: index ? 0 : 1 }); setTexture(gl, glowing, 'uPicture', PICTURE_UNIT, from.texture); }); });
    if (smooth) aim(ready); else { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); }
    cover(finishing, () => {
      setTexture(gl, finishing, 'uPicture', PICTURE_UNIT, light.texture); setTexture(gl, finishing, 'uGlowing', GLOW_UNIT, small[0].texture);
      setValues(gl, finishing, {
        uStep: [1 / light.width, 1 / light.height], uExposure: filter.exposure, uContrast: filter.contrast, uSaturation: filter.saturation, uWarmth: filter.warmth, uVignette: filter.vignette, uGrain: filter.grain,
        uGlowShare: glows ? filter.glow : 0, uOutline: filter.outline, uFade: fade, uSeed: performance.now() % 97,
      });
    });
    if (!smooth) return;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height);
    cover(copy, () => { setValues(gl, copy, { uStep: [1 / ready.width, 1 / ready.height], uSmooth: 1 }); setTexture(gl, copy, 'uPicture', PICTURE_UNIT, ready.texture); });
  };

  /** @type {Renderer['draw']} */
  const draw = (second, still) => {
    const { movie, drawer, ready, pictures } = state;
    if (!movie || !drawer || !ready || !pictures) return true;
    if (!still) state.still = 0;
    if (state.still >= STILL_FRAMES) return true;
    const moment = momentAt(movie, second);
    const [across, along] = state.still ? scatter(state.still) : [0.5, 0.5];
    /** @type {Lit} */
    const lit = { sun: sunOf(ballsOf(moment, movie.shape.parts), movie.stage.light.sun, [(across - 0.5) * 4, (along - 0.5) * 4]), lamps: lampsOf(moment, movie.shape.parts), turn: state.still * 2.4, jitter: [across - 0.5, along - 0.5] };
    drawer.place(moment);
    drawShadow(drawer, lit.sun);
    if (!still) {
      moment.views.forEach((view) => drawView(movie, drawer, pictures, lit, view));
      develop(movie, pictures, pictures.light, moment.fade, drawer.samples < 2);
      gl.deleteSync(state.fence);
      state.fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      return false;
    }
    drawView(movie, drawer, pictures, lit, { ...moment.views[moment.views.length - 1], share: 1 });
    mixInto(pictures.light, pictures.sum, 1 / (state.still + 1));
    develop(movie, pictures, pictures.sum, moment.fade, drawer.samples < 2 && state.still === 0);
    state.still += 1;
    return state.still >= STILL_FRAMES;
  };

  return {
    load: (movie, kind = 'triangles') => {
      state.drawer?.free();
      const drawer = kind === 'rays' ? createRays(gl, movie.shape) : createMeshes(gl, movie.shape);
      Object.assign(state, { movie, drawer, ready: false, still: 0 });
      remake();
    },
    prepare: () => { if (!state.ready && state.drawer) state.ready = state.drawer.load(); return state.ready; },
    resize: (width, height) => { if (state.pictures && state.size[0] === width && state.size[1] === height) return; state.size = [width, height]; remake(); },
    draw,
    keepsUp: () => !state.fence || gl.getSyncParameter(state.fence, gl.SYNC_STATUS) === gl.SIGNALED,
    finish: () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)),
    dispose: () => gl.getExtension('WEBGL_lose_context')?.loseContext(),
  };
}
