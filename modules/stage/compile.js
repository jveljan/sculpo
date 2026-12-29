// From "frame the apple" to where every camera is, at every moment. It reads the sizes of the parts and the tracks of the
// things, so a camera follows what happens without anyone writing down coordinates.
import { add, cross, direction, dot, rotate, subtract, unit } from '../base/pose.js';
import { placeAt, shortest } from '../base/track.js';
import { RATE, VIEW } from '../contract.js';
import { ALL } from './language.js';

/** @typedef {import('../base/pose.js').Vec3} Vec3 */
/** @typedef {import('../contract.js').Track} Track */
/** @typedef {import('../contract.js').PartFacts} PartFacts */
/** @typedef {import('./language.js').CameraPlan} CameraPlan */
/** @typedef {{look: Vec3, orbit: number, distance: number}} Sight */

const NARROW = 1.25; // width by height that a frame always fits; a narrower picture is opened up by the renderer
const LOOKS = 40; // moments that decide how large a frame has to be
const CALM = 0.35; // seconds over which a following camera smooths its way
const FEW = 10; // times a second a following camera looks

/**
 * The things with these names, and everything that rides on them.
 * @param {Track[]} tracks
 * @param {string[]} names
 * @returns {Track[]}
 */
function withRiders(tracks, names) {
  /** @type {Set<string>} */
  const found = new Set();
  tracks.forEach(({ id, on }) => { if (names.includes(ALL) || names.includes(id) || found.has(on)) found.add(id); });
  return tracks.filter(({ id, part }) => part >= 0 && found.has(id));
}

/**
 * The corners of the boxes around things at a second.
 * @param {Track[]} tracks
 * @param {PartFacts[]} parts
 * @param {number} second
 * @returns {Vec3[]}
 */
const cornersAt = (tracks, parts, second) => tracks.flatMap(({ part, rows }) => {
  const { at, rotation, scale } = placeAt(rows, second);
  const { middle, half } = parts[part].box;
  return Array.from({ length: 8 }, (_, index) => {
    const corner = [index & 1, index >> 1 & 1, index >> 2].map((side, axis) => (middle[axis] + half[axis] * (side * 2 - 1)) * scale[axis]);
    return add(at, rotate(rotation, [corner[0], corner[1], corner[2]]));
  });
});

/**
 * Look and distance that show all corners.
 * @param {Vec3[]} corners
 * @param {{orbit: number, tilt: number, fov: number, fill: number}} view
 * @returns {{look: Vec3, distance: number}}
 */
function fitted(corners, { orbit, tilt, fov, fill }) {
  const back = direction(orbit, tilt);
  const right = unit(cross([0, 1, 0], back));
  const up = cross(back, right);
  const tall = Math.tan(fov * Math.PI / 360) * fill;
  const spans = [right, up, back].map((way) => { const far = corners.map((corner) => dot(corner, way)); return [Math.min(...far), Math.max(...far)]; });
  const middle = spans.map(([low, high]) => (low + high) / 2);
  const look = /** @type {Vec3} */ ([0, 1, 2].map((axis) => right[axis] * middle[0] + up[axis] * middle[1] + back[axis] * middle[2])); // three numbers
  const distance = Math.max(0.3, ...corners.map((corner) => {
    const way = subtract(corner, look);
    return dot(way, back) + Math.max(Math.abs(dot(way, right)) / (tall * NARROW), Math.abs(dot(way, up)) / tall);
  }));
  return { look, distance };
}

/**
 * Smooth numbers over time, forwards and backwards, so nothing lags behind.
 * @param {number[]} values
 * @returns {number[]}
 */
function smoothed(values) {
  const share = 1 - Math.exp(-1 / (CALM * FEW));
  const once = (/** @type {number[]} */ list) => { let now = list[0]; return list.map((value) => { now += (value - now) * share; return now; }); };
  return once(once(values).toReversed()).toReversed();
}

/**
 * Rows for a camera that changes, from looks taken FEW times a second.
 * @param {Sight[]} sights
 * @param {CameraPlan} plan
 * @param {number} count rows
 * @returns {number[]}
 */
function rowsFrom(sights, { tilt, fov }, count) {
  const lines = [...[0, 1, 2].map((axis) => sights.map(({ look }) => look[axis])), sights.map(({ orbit }) => orbit), sights.map(({ distance }) => distance)].map(smoothed);
  return Array.from({ length: count }, (_, row) => {
    const exact = Math.min(sights.length - 1, row / RATE * FEW);
    const from = Math.floor(exact);
    const [x, y, z, orbit, distance] = lines.map((line) => line[from] + ((line[from + 1] ?? line[from]) - line[from]) * (exact - from));
    return [x, y, z, orbit, tilt, distance, fov];
  }).flat();
}

/**
 * @param {CameraPlan} plan
 * @param {{parts: PartFacts[], tracks: Track[], length: number}} scene
 * @returns {import('../contract.js').CameraTrack}
 */
function cameraTrack(plan, { parts, tracks, length }) {
  const still = (/** @type {{look: Vec3, distance: number}} */ { look, distance }) => ({ name: plan.name, rows: Float32Array.from([...look, plan.orbit, plan.tilt, distance, plan.fov]) });
  const seen = withRiders(tracks, plan.frame);
  if (plan.look) return still({ look: plan.look, distance: plan.distance });
  if (!seen.length) return still({ look: [0, 1, 0], distance: 8 });
  const moments = Array.from({ length: LOOKS }, (_, index) => index / (LOOKS - 1) * length);
  if (!plan.follow) return still(fitted(moments.flatMap((second) => cornersAt(seen, parts, second)), plan));
  const leader = tracks.find(({ id }) => id === plan.behind);
  let [turned, before] = [0, NaN];
  const sights = Array.from({ length: Math.ceil(length * FEW) + 1 }, (_, index) => {
    const second = index / FEW;
    if (leader) {
      const ahead = rotate(placeAt(leader.rows, second).rotation, [0, 0, 1]);
      const angle = Math.atan2(-ahead[0], -ahead[2]) * 180 / Math.PI;
      turned = Number.isNaN(before) ? angle : turned + ((angle - before + 540) % 360 + 360) % 360 - 180;
      before = angle;
    }
    const orbit = plan.orbit + turned;
    return { ...fitted(cornersAt(seen, parts, second), { ...plan, orbit }), orbit };
  });
  if (plan.frame.length === 1) { // one thing: a hop or a turn of it does not pump the camera
    const steady = sights.map(({ distance }) => distance).toSorted((one, other) => one - other)[Math.floor(sights.length * 0.9)];
    sights.forEach((sight) => { sight.distance = steady; });
  }
  return { name: plan.name, rows: shortest(Float32Array.from(rowsFrom(sights, plan, Math.ceil(length * RATE) + 1)), VIEW) };
}

/**
 * @param {import('./language.js').Stage} stage checked
 * @param {{parts: PartFacts[], tracks: Track[], length: number}} scene what the shape and the motion module give
 * @returns {import('../contract.js').StageData}
 */
export const compileStage = ({ light, cameras }, scene) => ({ light, cameras: cameras.map((plan) => cameraTrack(plan, scene)) });
