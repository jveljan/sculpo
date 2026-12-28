// Plays a scene in a canvas: the clock, and the picture size that this GPU can keep up with. Rests while out of sight.
import { momentAt } from './timeline.js';
import { createRenderer } from './renderer.js';
import { lookAround, seenFrom } from './view.js';

/** @typedef {import('./scene.js').Scene} Scene */
/** @typedef {import('./renderer.js').Renderer} Renderer */
/** @typedef {{fps: number, share: number, loadMs: number, second: number, playing: boolean}} Report share = drawn pixels per side, of the canvas */
/** @typedef {{show: (scene: Scene) => void, play: () => void, pause: () => void, seek: (second: number) => void, report: () => Report, measure: (frames: number) => number, dispose: () => void}} Player */
/** @typedef {{share: number, pace: number, late: number, settled: number}} Speed share = see Report; pace = milliseconds per frame; late = share of frames the GPU did not finish in time; settled = frames since the last change */
/** @typedef {{canvas: HTMLCanvasElement, renderer: Renderer, look: import('./view.js').Look, speed: Speed, scene: Scene | null, second: number, playing: boolean, visible: boolean, last: number, loadMs: number, next: number}} Play */

const FULL = 1;
const LEAST = 0.4;
const LATE = 0.3; // draw fewer pixels above this share of late frames
const EARLY = 0.03; // and try more pixels below it

/**
 * Fit the canvas to its place on the page and the pictures to the share the GPU can keep up with.
 * @param {Play} play
 * @param {number} share
 * @returns {void}
 */
function fit({ canvas, renderer, look }, share) {
  const dense = Math.min(devicePixelRatio || 1, 2);
  const [width, height] = [Math.max(2, Math.round(canvas.clientWidth * dense)), Math.max(2, Math.round(canvas.clientHeight * dense))];
  if (canvas.width !== width || canvas.height !== height) { Object.assign(canvas, { width, height }); look.moved = true; }
  renderer.resize(Math.round(width * share), Math.round(height * share));
}

/**
 * Fewer pixels when the GPU is late, more when it has room. The frame pace alone cannot tell: a browser may run at
 * 30 frames a second to save power while the GPU is idle.
 * @param {Speed} speed
 * @param {number} gap milliseconds since the last frame
 * @param {boolean} inTime the GPU was done with the last frame
 * @returns {void}
 */
function adapt(speed, gap, inTime) {
  if (gap > 250) return; // the tab was hidden
  speed.pace = speed.pace * 0.9 + gap * 0.1;
  speed.late = speed.late * 0.9 + (inTime ? 0 : 0.1);
  speed.settled += 1;
  if (speed.settled > 20 && speed.late > LATE && speed.share > LEAST) Object.assign(speed, { share: Math.max(LEAST, speed.share * 0.88), settled: 0 });
  if (speed.settled > 60 && speed.late < EARLY && speed.share < FULL) Object.assign(speed, { share: Math.min(FULL, speed.share * 1.08), settled: 0 });
}

/**
 * @param {Play} play
 * @param {Scene} scene
 * @param {number} gap
 * @returns {number} the clock after this frame; a scene with cues starts over a moment after its last one
 */
function nextSecond(play, scene, gap) {
  const later = play.second + Math.min(gap, 100) / 1000;
  return scene.length > 0 && later > scene.length + 1 ? 0 : later;
}

/**
 * One frame, if there is anything to draw.
 * @param {Play} play
 * @param {number} now
 * @returns {void}
 */
function drawNow(play, now) {
  const { renderer, look, speed, scene } = play;
  const gap = now - play.last;
  play.last = now;
  if (!scene || !play.visible) return;
  const alive = play.playing && (scene.cues.length > 0 || scene.things.some((thing) => thing.spin.some(Boolean)));
  if (alive) { play.second = nextSecond(play, scene, gap); adapt(speed, gap, renderer.keepsUp()); }
  fit(play, alive || look.moved || look.held ? speed.share : FULL);
  renderer.draw(seenFrom(momentAt(scene, play.second), look), !(alive || look.moved || look.held)); // asked again: fit may have moved it
  look.moved = false;
}

/**
 * Milliseconds per frame at full size, waiting for the GPU each time.
 * @param {Play} play
 * @param {number} frames
 * @returns {number}
 */
function measure(play, frames) {
  const { scene, renderer, look } = play;
  if (!scene) return 0;
  const draw = () => { renderer.draw(seenFrom(momentAt(scene, play.second), look), false); renderer.finish(); };
  fit(play, FULL);
  draw();
  const began = performance.now();
  Array.from({ length: frames }).forEach(draw);
  return (performance.now() - began) / frames;
}

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{wheel?: boolean, playing?: boolean}} [options] wheel = zoom with the wheel; both are on unless set to false
 * @returns {Player}
 */
export function createPlayer(canvas, { wheel = true, playing = true } = {}) {
  /** @type {Play} */
  const play = { canvas, renderer: createRenderer(canvas), look: lookAround(canvas, wheel), speed: { share: 0.7, pace: 16.7, late: 0, settled: 0 }, scene: null, second: 0, playing, visible: true, last: 0, loadMs: 0, next: 0 };
  const watcher = new IntersectionObserver((entries) => { play.visible = entries[entries.length - 1].isIntersecting; });
  const tick = (/** @type {number} */ now) => { play.next = requestAnimationFrame(tick); drawNow(play, now); };
  watcher.observe(canvas);
  play.next = requestAnimationFrame(tick);
  return {
    show: (scene) => { play.loadMs = play.renderer.load(scene); play.scene = scene; play.look.moved = true; },
    play: () => { play.playing = true; },
    pause: () => { play.playing = false; },
    seek: (second) => { play.second = second; play.look.moved = true; },
    report: () => ({ fps: 1000 / play.speed.pace, share: play.speed.share, loadMs: play.loadMs, second: play.second, playing: play.playing }),
    measure: (frames) => measure(play, frames),
    dispose: () => { cancelAnimationFrame(play.next); watcher.disconnect(); play.renderer.dispose(); },
  };
}
