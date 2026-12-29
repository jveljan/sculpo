// The distance field of several solids together, and what follows from it: how large a part is after its cuts, what lies at a
// point of its surface, and whether copies may be left to the ray shader.
import { bothSides, boxOf, extentOf } from './shapes.js';
import { melted, solidDistance } from './distance.js';
import { nearestTwo, writtenOut } from './copies.js';

/** @typedef {import('./shapes.js').Primitive} Primitive */
/** @typedef {import('./shapes.js').Extent} Extent */
/** @typedef {import('../contract.js').Box} Box */
/** @typedef {import('../base/pose.js').Vec3} Vec3 */
/** @typedef {import('./distance.js').Distance} Distance */
/** @typedef {{op: Primitive['op'], blend: number, material: string, away: Distance, middle: Vec3, reach: number}} Solid one solid ready to be asked; reach = radius of the ball around it */

const SAMPLES = 14; // points along each side of a solid that a cut may have changed
const FAR = 1e9;

/**
 * Every solid one by one: no copies and no mirror images left.
 * @param {Primitive[]} primitives
 * @returns {Primitive[]}
 */
export const singles = (primitives) => primitives.flatMap(writtenOut).flatMap(bothSides);

/**
 * @param {Primitive[]} primitives singles
 * @returns {Solid[]}
 */
export const solidsOf = (primitives) => primitives.map((primitive) => {
  const { middle, half } = boxOf([extentOf(primitive)]);
  return { op: primitive.op, blend: primitive.blend, material: primitive.material, away: solidDistance(primitive), middle, reach: Math.hypot(...half) };
});

/**
 * One distance for several solids. A solid that is too far away to change the answer is not asked.
 * @param {Solid[]} solids
 * @returns {Distance}
 */
export function fieldOf(solids) {
  return (x, y, z) => {
    let [distance, held] = [FAR, FAR];
    for (const { op, blend, away, middle, reach } of solids) {
      if (op === 'paint') continue;
      if (op === 'open') { held = distance; distance = FAR; continue; }
      if (op === 'close') { distance = melted(held, distance, blend); held = FAR; continue; }
      const near = Math.sqrt((x - middle[0]) ** 2 + (y - middle[1]) ** 2 + (z - middle[2]) ** 2) - reach;
      if (op === 'add' && near > distance + blend) continue;
      if (op === 'cut' && -near < distance - blend) continue;
      distance = op === 'add' ? melted(distance, away(x, y, z), blend) : -melted(-distance, op === 'cut' ? away(x, y, z) : -away(x, y, z), blend);
    }
    return distance;
  };
}

/**
 * What the surface is made of at a point.
 * @param {Solid[]} solids
 * @returns {(x: number, y: number, z: number) => Map<string, number>} share of each material
 */
export function skinOf(solids) {
  /** @typedef {{distance: number, skin: Map<string, number>}} Layer */
  const pure = new Map(solids.map(({ material }) => [material, new Map([[material, 1]])]));
  /** @type {(one: Layer, other: Layer, blend: number) => Layer} */
  const joined = (one, other, blend) => {
    const soft = blend > 0 ? Math.max(blend - Math.abs(one.distance - other.distance), 0) ** 2 / blend ** 2 / 2 : 0;
    const share = other.distance <= one.distance ? 1 - soft : soft; // on a shared face the later one shows
    const distance = melted(one.distance, other.distance, blend);
    if (share === 0) return { distance, skin: one.skin };
    if (share === 1) return { distance, skin: other.skin };
    const skin = new Map([...one.skin].map(([name, part]) => [name, part * (1 - share)]));
    other.skin.forEach((part, name) => skin.set(name, (skin.get(name) ?? 0) + part * share));
    return { distance, skin };
  };
  const nothing = { distance: FAR, skin: new Map() };
  return (x, y, z) => {
    /** @type {Layer} */
    let now = nothing;
    /** @type {Layer} */
    let held = nothing;
    solids.forEach(({ op, blend, material, away, middle, reach }) => {
      if (op === 'open') { held = now; now = nothing; return; }
      if (op === 'close') { now = joined(held, now, blend); held = nothing; return; }
      const near = Math.sqrt((x - middle[0]) ** 2 + (y - middle[1]) ** 2 + (z - middle[2]) ** 2) - reach;
      if ((op === 'add' && near > now.distance + blend) || (op === 'paint' && near > 0)) return;
      const own = away(x, y, z);
      const skin = pure.get(material) ?? nothing.skin;
      if (op === 'add') now = joined(now, { distance: own, skin }, blend);
      else if (op === 'paint') { if (own < 0) now = { distance: now.distance, skin }; }
      else now = { distance: Math.max(now.distance, op === 'cut' ? -own : own), skin: now.skin }; // a cut shows the material behind it
    });
    return now.skin;
  };
}

/**
 * An even grid of points in a box.
 * @param {Box} box
 * @param {number} count points along each side
 * @returns {Vec3[]}
 */
function gridIn({ middle, half }, count) {
  const steps = Array.from({ length: count }, (_, index) => (index + 0.5) / count * 2 - 1);
  return steps.flatMap((x) => steps.flatMap((y) => steps.map((z) => /** @type {Vec3} */ ([middle[0] + half[0] * x, middle[1] + half[1] * y, middle[2] + half[2] * z])))); // three numbers
}

/**
 * Whether the ray shader needs only the two nearest copies of this solid. Copies that reach over each other or lie off their
 * own line can need more; then they are written out one by one.
 * @param {Primitive} primitive with copies
 * @returns {boolean}
 */
export function foldsWell(primitive) {
  const { copies } = primitive;
  if (!copies || copies.count < 4) return false;
  const first = solidDistance({ ...primitive, copies: null });
  const every = writtenOut(primitive).map(solidDistance);
  const { middle, half } = boxOf([extentOf(primitive)]);
  const wide = Math.max(...half);
  const around = { middle, half: /** @type {Vec3} */ (half.map((side) => side + wide * 0.4)) }; // three sides
  return gridIn(around, 7).every((point) => {
    const exact = Math.min(...every.map((away) => away(...point)));
    return Math.abs(Math.min(...nearestTwo(copies, primitive.at, point).map((moved) => first(...moved))) - exact) <= 0.05 * Math.abs(exact) + 0.004 * wide;
  });
}

/**
 * What is left of one solid in the finished part. A point inside the part has at least its own distance of solid around it.
 * @param {Distance} field
 * @param {Extent} reach
 * @returns {Extent[]} empty when nothing is left
 */
function leftOf(field, reach) {
  const deepest = gridIn(boxOf([reach]), SAMPLES).map((point) => ({ point, deep: -field(...point) })).filter(({ deep }) => deep > 0);
  if (!deepest.length) return [];
  const low = (/** @type {number} */ axis) => Math.max(reach.low[axis], deepest.reduce((least, { point, deep }) => Math.min(least, point[axis] - deep), Infinity));
  const high = (/** @type {number} */ axis) => Math.min(reach.high[axis], deepest.reduce((most, { point, deep }) => Math.max(most, point[axis] + deep), -Infinity));
  return [{ low: [low(0), low(1), low(2)], high: [high(0), high(1), high(2)] }];
}

/**
 * The box around what is really left of a part after its cuts.
 * @param {Primitive[]} primitives
 * @returns {Box}
 */
export function solidBox(primitives) {
  const every = singles(primitives);
  const removes = (/** @type {Primitive} */ { op }) => op === 'cut' || op === 'keep';
  const field = every.some(removes) ? fieldOf(solidsOf(every)) : null;
  return boxOf(every.flatMap((primitive, index) => {
    if (primitive.op !== 'add') return [];
    const reach = extentOf(primitive);
    return field && every.slice(index + 1).some(removes) ? leftOf(field, reach) : [reach];
  }));
}
