// Triangles for solids that melt or cut each other. Space is a grid; every cell the surface runs through gets one corner, put
// where the planes of the surface meet (dual contouring), so cut edges stay sharp. Cells far from the surface are never asked.
import { slopeOf } from './distance.js';
import { add, dot, mixVec, stretch, unit } from '../base/pose.js';

/** @typedef {import('../base/pose.js').Vec3} Vec3 */
/** @typedef {import('./distance.js').Distance} Distance */
/** @typedef {import('./surface.js').Triangle} Triangle */
/** @typedef {import('./shapes.js').Extent} Extent */
/** @typedef {{low: Vec3, step: number, counts: Vec3}} Grid counts = cells per side */
/** @typedef {{place: Vec3, normal: Vec3, sharp: boolean}} Meeting */

const SMALL = 4; // cells along a block that is looked at in full
/** @type {[Vec3, Vec3][]} the 12 edges of a cell */
const EDGES = [0, 1, 2].flatMap((axis) => [0, 1, 2, 3].map((side) => {
  /** @type {Vec3} */
  const from = [0, 0, 0];
  from[(axis + 1) % 3] = side & 1; from[(axis + 2) % 3] = side >> 1;
  /** @type {Vec3} */
  const to = [...from];
  to[axis] = 1;
  return /** @type {[Vec3, Vec3]} */ ([from, to]); // two ends
}));

/**
 * The blocks of cells that the surface may run through.
 * @param {Distance} away
 * @param {Grid} grid
 * @returns {Vec3[]} first cell of each
 */
function blocksNear(away, { low, step, counts }) {
  const whole = SMALL * 2 ** Math.ceil(Math.log2(Math.max(...counts) / SMALL));
  /** @type {(at: Vec3, size: number) => Vec3[]} */
  const visit = (at, size) => {
    if (at.some((side, axis) => side >= counts[axis])) return [];
    const [x, y, z] = at.map((side, axis) => low[axis] + (side + size / 2) * step);
    if (Math.abs(away(x, y, z)) > size * step * 0.87 * 1.25) return []; // half the diagonal, and some more: not every distance is exact
    if (size === SMALL) return [at];
    return Array.from({ length: 8 }, (_, index) => visit([at[0] + (index & 1) * size / 2, at[1] + (index >> 1 & 1) * size / 2, at[2] + (index >> 2) * size / 2], size / 2)).flat();
  };
  return visit([0, 0, 0], whole);
}

/**
 * The point that lies best on several planes, kept near their middle where they do not decide.
 * @param {Vec3[]} places
 * @param {Vec3[]} normals
 * @param {number} step no further than this from the middle
 * @returns {Vec3}
 */
function meetingPoint(places, normals, step) {
  const middle = stretch(places.reduce(add, [0, 0, 0]), 1 / places.length);
  const pull = 0.04;
  let [xx, xy, xz, yy, yz, zz, bx, by, bz] = [pull, 0, 0, pull, 0, pull, 0, 0, 0];
  places.forEach((place, index) => {
    const [x, y, z] = normals[index];
    const far = (place[0] - middle[0]) * x + (place[1] - middle[1]) * y + (place[2] - middle[2]) * z;
    xx += x * x; xy += x * y; xz += x * z; yy += y * y; yz += y * z; zz += z * z; bx += x * far; by += y * far; bz += z * far;
  });
  const [c0, c1, c2] = [yy * zz - yz * yz, xz * yz - xy * zz, xy * yz - xz * yy];
  const whole = xx * c0 + xy * c1 + xz * c2;
  const move = [(bx * c0 + by * c1 + bz * c2) / whole, (bx * c1 + by * (xx * zz - xz * xz) + bz * (xy * xz - xx * yz)) / whole, (bx * c2 + by * (xy * xz - xx * yz) + bz * (xx * yy - xy * xy)) / whole];
  return /** @type {Vec3} */ (middle.map((side, axis) => side + Math.max(-step, Math.min(step, move[axis])))); // three sides
}

/**
 * Where the surface crosses an edge of a cell.
 * @param {Distance} away
 * @param {Vec3} from
 * @param {Vec3} to
 * @param {[number, number]} ends distance at both
 * @returns {Vec3}
 */
function crossing(away, from, to, [first, last]) {
  let [low, high, atLow, atHigh] = [0, 1, first, last];
  let share = atLow / (atLow - atHigh);
  for (let turn = 0; turn < 3; turn += 1) {
    const now = away(...mixVec(from, to, share));
    if (now < 0 === atLow < 0) { low = share; atLow = now; } else { high = share; atHigh = now; }
    share = low + (high - low) * Math.min(0.95, Math.max(0.05, atLow / (atLow - atHigh)));
  }
  return mixVec(from, to, share);
}

/**
 * The surface of a distance field as triangles.
 * @param {Distance} away
 * @param {Extent} extent the box around it
 * @param {number} step size of a cell
 * @returns {Triangle[]}
 */
export function meltedSurface(away, extent, step) {
  /** @type {Grid} */
  const grid = { step, low: /** @type {Vec3} */ (extent.low.map((side) => side - step * 1.37)), counts: /** @type {Vec3} */ (extent.high.map((side, axis) => Math.ceil((side - extent.low[axis]) / step + 2.8))) }; // three sides
  const [wide, tall, deep] = grid.counts.map((count) => count + SMALL + 1);
  const at = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ z) => x + wide * (y + tall * z);
  const place = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ z) => /** @type {Vec3} */ ([grid.low[0] + x * step, grid.low[1] + y * step, grid.low[2] + z * step]); // three numbers
  const known = new Float32Array(wide * tall * deep).fill(NaN);
  const value = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ z) => {
    const index = at(x, y, z);
    if (Number.isNaN(known[index])) known[index] = away(...place(x, y, z)) || 1e-9;
    return known[index];
  };
  /** @type {Map<number, Meeting>} */
  const meetings = new Map();
  /** @type {[number, number, number, number, boolean][]} */
  const crossed = [];
  blocksNear(away, grid).forEach(([bx, by, bz]) => {
    for (let index = 0; index < SMALL ** 3; index += 1) {
      const [x, y, z] = [bx + index % SMALL, by + Math.floor(index / SMALL) % SMALL, bz + Math.floor(index / SMALL ** 2)];
      const inside = [0, 1, 2, 3, 4, 5, 6, 7].filter((corner) => value(x + (corner & 1), y + (corner >> 1 & 1), z + (corner >> 2)) < 0).length;
      if (inside === 0 || inside === 8) continue;
      const places = EDGES.flatMap(([from, to]) => {
        const ends = /** @type {[number, number]} */ ([value(x + from[0], y + from[1], z + from[2]), value(x + to[0], y + to[1], z + to[2])]); // two ends
        return ends[0] < 0 === ends[1] < 0 ? [] : [crossing(away, place(x + from[0], y + from[1], z + from[2]), place(x + to[0], y + to[1], z + to[2]), ends)];
      });
      const normals = places.map((point) => slopeOf(away, point, step * 0.02));
      const normal = unit(normals.reduce(add, [0, 0, 0]));
      meetings.set(at(x, y, z), { place: meetingPoint(places, normals, step * 0.75), normal, sharp: normals.some((one) => dot(one, normal) < 0.94) });
      [0, 1, 2].forEach((axis) => {
        const start = value(x, y, z) < 0;
        if (start !== value(x + Number(axis === 0), y + Number(axis === 1), z + Number(axis === 2)) < 0) crossed.push([x, y, z, axis, start]);
      });
    }
  });
  return crossed.flatMap(([x, y, z, axis, start]) => {
    const [u, v] = [at(Number(axis === 2), Number(axis === 0), Number(axis === 1)), at(Number(axis === 1), Number(axis === 2), Number(axis === 0))];
    const own = at(x, y, z);
    const four = [own - u - v, own - v, own, own - u].map((index) => meetings.get(index));
    if (four.some((one) => !one)) return [];
    const [a, b, c, d] = /** @type {Meeting[]} */ (start ? four : four.toReversed()); // all four exist
    const far = (/** @type {Meeting} */ one, /** @type {Meeting} */ other) => Math.hypot(one.place[0] - other.place[0], one.place[1] - other.place[1], one.place[2] - other.place[2]);
    const pairs = far(a, c) <= far(b, d) ? [[a, b, c], [a, c, d]] : [[a, b, d], [b, c, d]];
    return pairs.map((three) => {
      const middle = stretch(three.reduce((/** @type {Vec3} */ sum, one) => add(sum, one.place), [0, 0, 0]), 1 / 3);
      return /** @type {Triangle} */ (three.map((one) => ({ place: one.place, normal: one.sharp ? slopeOf(away, mixVec(one.place, middle, 0.35), step * 0.02) : one.normal }))); // three corners
    });
  });
}
