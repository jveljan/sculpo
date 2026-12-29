// Looking around by hand: drag turns the camera, the wheel zooms. Kept apart from the scene's own camera, so a camera cue
// goes on while the person looks from another side.

/** @typedef {{orbit: number, tilt: number, zoom: number, held: boolean, moved: boolean}} Look degrees added to the scene's camera; moved = changed since the last frame */
/** @typedef {import('./timeline.js').Moment} Moment */

/**
 * @param {HTMLCanvasElement} canvas
 * @param {boolean} wheel take the wheel for zooming; leave it off where the page around the canvas scrolls
 * @returns {Look}
 */
export function lookAround(canvas, wheel) {
  /** @type {Look} */
  const look = { orbit: 0, tilt: 0, zoom: 1, held: false, moved: true };
  const last = { x: 0, y: 0 };
  canvas.addEventListener('pointerdown', (event) => { look.held = true; Object.assign(last, { x: event.clientX, y: event.clientY }); canvas.setPointerCapture(event.pointerId); });
  canvas.addEventListener('pointermove', (event) => {
    if (!look.held) return;
    look.orbit -= (event.clientX - last.x) * 0.35;
    look.tilt += (event.clientY - last.y) * 0.25;
    look.moved = true;
    Object.assign(last, { x: event.clientX, y: event.clientY });
  });
  ['pointerup', 'pointercancel'].forEach((name) => canvas.addEventListener(name, () => { look.held = false; }));
  if (wheel) canvas.addEventListener('wheel', (event) => { event.preventDefault(); look.zoom = Math.min(4, Math.max(0.25, look.zoom * Math.exp(event.deltaY * 0.001))); look.moved = true; }, { passive: false });
  return look;
}

/**
 * A moment, seen from where the person turned the camera to.
 * @param {Moment} moment
 * @param {Look} look
 * @returns {Moment}
 */
export function seenFrom(moment, look) {
  const { camera } = moment;
  return { ...moment, camera: { ...camera, orbit: camera.orbit + look.orbit, tilt: Math.min(88, Math.max(1, camera.tilt + look.tilt)), distance: camera.distance * look.zoom, ...(camera.wide === undefined ? {} : { wide: camera.wide * look.zoom }) } };
}
