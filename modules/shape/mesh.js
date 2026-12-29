// A part as triangles. Solids that touch nothing, or only stand in each other, are drawn from their own formula; those that
// melt, cut or paint are put together first. The same field then tells how open every corner is, for soft contact shadows.
import { aroundPoints, mixVec, stretch, add } from '../base/pose.js';
import { VERTEX } from '../contract.js';
import { fieldOf, singles, skinOf, solidBox, solidsOf } from './field.js';
import { meltedSurface } from './melt.js';
import { extentOf, halfSize } from './shapes.js';
import { surfaceOf } from './surface.js';

/** @typedef {import('../base/pose.js').Vec3} Vec3 */
/** @typedef {import('./shapes.js').Primitive} Primitive */
/** @typedef {import('./shapes.js').Extent} Extent */
/** @typedef {import('./language.js').Material} Material */
/** @typedef {import('./surface.js').Triangle} Triangle */
/** @typedef {import('./distance.js').Distance} Distance */
/** @typedef {{primitives: Primitive[], extent: Extent}} Item one solid, or a group with the marks around it */
/** @typedef {{triangles: Triangle[], paint: (point: Vec3) => number[]}} Piece paint = color, rough, metal, glow */

const CELLS = 52; // along the longest side of what is melted together
const MOST_CELLS = 110; // when something thin needs smaller cells
/** @type {Material} */
const PLAIN = { color: [0.5, 0.5, 0.5], rough: 0.5, metal: 0, glow: 0 };

/**
 * @param {Extent[]} extents
 * @returns {Extent}
 */
const together = (extents) => aroundPoints(extents.flatMap(({ low, high }) => [low, high]));

/**
 * Solids and groups in their order.
 * @param {Primitive[]} primitives singles
 * @returns {Item[]}
 */
function itemsOf(primitives) {
  /** @type {Item[]} */
  const items = [];
  for (let index = 0; index < primitives.length; index += 1) {
    const end = primitives[index].op === 'open' ? primitives.findIndex(({ op }, at) => at > index && op === 'close') : index;
    const own = primitives.slice(index, end + 1);
    items.push({ primitives: own, extent: together(own.filter(({ op }) => op !== 'open' && op !== 'close').map(extentOf)) });
    index = end;
  }
  return items;
}

/**
 * Items that change each other, together: melted, cut or painted ones with what they reach.
 * @param {Item[]} items
 * @returns {Item[][]} every list in its order
 */
function clustersOf(items) {
  const cluster = items.map((_, index) => index);
  items.forEach(({ primitives, extent }, index) => {
    const { op, blend } = primitives[primitives.length - 1];
    const joins = blend > 0 || !['add', 'close'].includes(op);
    if (!joins) return;
    items.slice(0, index).forEach((other, before) => {
      const near = op === 'keep' || extent.low.every((side, axis) => side - blend <= other.extent.high[axis] && extent.high[axis] + blend >= other.extent.low[axis]);
      const [from, to] = [cluster[before], cluster[index]];
      if (near && from !== to) cluster.forEach((value, at) => { if (value === from) cluster[at] = to; });
    });
  });
  return [...Map.groupBy(items, (_, index) => cluster[index]).values()];
}

/**
 * The thinnest thing in a list of solids that has to show.
 * @param {Primitive[]} primitives
 * @returns {number}
 */
const thinnest = (primitives) => Math.min(...primitives.filter(({ op }) => op === 'add').map((primitive) => {
  if (primitive.shape === 'ring') return primitive.size[1];
  if (primitive.shape === 'tube') return Math.max(...primitive.points.map(([, , , radius]) => radius)) * 0.7;
  return Math.min(...halfSize(primitive));
}));

/**
 * Cut triangles where a painted area ends, so its edge is a clean line.
 * @param {Triangle[]} triangles
 * @param {Distance} away
 * @returns {Triangle[]}
 */
const splitAlong = (triangles, away) => triangles.flatMap((triangle) => {
  const far = triangle.map(({ place }) => away(...place));
  const inside = far.filter((side) => side < 0).length;
  if (inside === 0 || inside === 3) return [triangle];
  const tip = far.findIndex((side) => side < 0 === (inside === 1));
  const [a, b, c] = [0, 1, 2].map((step) => ({ corner: triangle[(tip + step) % 3], far: far[(tip + step) % 3] }));
  const between = (/** @type {typeof a} */ to) => { const share = a.far / (a.far - to.far); return { place: mixVec(a.corner.place, to.corner.place, share), normal: mixVec(a.corner.normal, to.corner.normal, share) }; };
  const [ab, ac] = [between(b), between(c)];
  return /** @type {Triangle[]} */ ([[a.corner, ab, ac], [ab, b.corner, c.corner], [ab, c.corner, ac]]); // three triangles
});

/**
 * Cut long sides in half until they are short enough for the soft shadows between things.
 * @param {Triangle[]} triangles
 * @param {number} long
 * @returns {Triangle[]}
 */
const shortened = (triangles, long) => triangles.flatMap((triangle) => {
  const sides = [0, 1, 2].map((index) => { const [from, to] = [triangle[index].place, triangle[(index + 1) % 3].place]; return Math.hypot(from[0] - to[0], from[1] - to[1], from[2] - to[2]); });
  const longest = Math.max(...sides);
  if (longest <= long) return [triangle];
  const at = sides.indexOf(longest);
  const [a, b, c] = [triangle[at], triangle[(at + 1) % 3], triangle[(at + 2) % 3]];
  const half = { place: mixVec(a.place, b.place, 0.5), normal: mixVec(a.normal, b.normal, 0.5) };
  return shortened([[a, half, c], [half, b, c]], long);
});

/**
 * @param {Primitive[]} primitives singles
 * @param {Record<string, Material>} materials
 * @returns {Piece[]}
 */
function piecesOf(primitives, materials) {
  const look = (/** @type {string} */ name) => { const { color, rough, metal, glow } = materials[name] ?? PLAIN; return [...color, rough, metal, glow]; };
  return clustersOf(itemsOf(primitives)).flatMap((items) => {
    const own = items.flatMap((item) => item.primitives);
    if (own.length === 1) { const only = look(own[0].material); return own[0].op === 'add' ? [{ triangles: surfaceOf(own[0]), paint: () => only }] : []; }
    if (items.length === 1 && own[own.length - 1].blend === 0) {
      const inner = own.slice(1, -1);
      if (own[0].op === 'open') return piecesOf(inner, materials);
    }
    const solids = solidsOf(own);
    const added = items.filter((item) => item.primitives.some(({ op }) => op === 'add'));
    if (!added.length) return [];
    const extent = together(added.map((item) => item.extent));
    const longest = Math.max(...extent.high.map((side, axis) => side - extent.low[axis]));
    const step = Math.max(longest / MOST_CELLS, Math.min(longest / CELLS, thinnest(own) * 0.6));
    const names = new Set(own.filter(({ op }) => op === 'add' || op === 'paint').map(({ material }) => material));
    const only = look([...names][0]);
    const skin = skinOf(solids);
    const looks = new Map([...names].map((name) => [name, look(name)]));
    const paint = (/** @type {Vec3} */ [x, y, z]) => {
      const mixed = [0, 0, 0, 0, 0, 0];
      skin(x, y, z).forEach((share, name) => looks.get(name)?.forEach((value, index) => { mixed[index] += value * share; }));
      return mixed;
    };
    const triangles = solids.filter(({ op }) => op === 'paint').reduce((found, { away }) => splitAlong(found, away), meltedSurface(fieldOf(solids), extent, step));
    return [{ triangles, paint: names.size === 1 ? () => only : paint }];
  });
}

/**
 * Collects corners; two that are the same share one place in the list.
 * @param {number} size of the part
 * @returns {{index: (values: number[]) => number, isNew: () => boolean, vertices: number[]}} values = place, normal and look
 */
function cornerList(size) {
  /** @type {Map<number, number>} */
  const seen = new Map();
  /** @type {number[]} */
  const vertices = [];
  const given = VERTEX - 1;
  const close = (/** @type {number} */ axis) => (axis < 3 ? size * 1e-4 : 0.01);
  let added = false;
  return {
    vertices, isNew: () => added,
    index: (values) => {
      let hash = 7;
      for (let axis = 0; axis < given; axis += 1) hash = Math.imul(hash ^ Math.round(values[axis] / close(axis)), 16777619) ^ (hash >>> 13);
      for (let known = seen.get(hash); known !== undefined; hash += 1, known = seen.get(hash)) {
        let same = true;
        for (let axis = 0; axis < given && same; axis += 1) same = Math.abs(vertices[known * VERTEX + axis] - values[axis]) <= close(axis) * 1.01;
        if (same) { added = false; return known; }
      }
      const index = vertices.length / VERTEX;
      seen.set(hash, index);
      for (let axis = 0; axis < given; axis += 1) vertices.push(values[axis]);
      vertices.push(1);
      added = true;
      return index;
    },
  };
}

/**
 * One part as triangles.
 * @param {Primitive[]} primitives
 * @param {Record<string, Material>} materials
 * @returns {import('../contract.js').Mesh}
 */
export function meshOf(primitives, materials) {
  const every = singles(primitives);
  const size = Math.max(1e-3, ...solidBox(primitives).half);
  const away = fieldOf(solidsOf(every));
  const list = cornerList(size);
  /** @type {number[]} */
  const corners = [];
  const openness = (/** @type {Vec3} */ [x, y, z], /** @type {Vec3} */ [across, up, deep]) => {
    let near = 0;
    for (let index = 1; index <= 3; index += 1) {
      const reach = size * 0.09 * index;
      near += (reach - away(x + across * reach, y + up * reach, z + deep * reach)) / index ** 2 / reach;
    }
    return Math.max(0, Math.min(1, 1 - near * 0.75));
  };
  piecesOf(every, materials).forEach(({ triangles, paint }, order) => {
    const lift = Math.min(size * 0.0003, 0.0006) * Math.min(order, 40); // where two faces lie in one plane, the later one shows
    shortened(triangles, size * 0.35).forEach((triangle) => {
      const middle = stretch(add(add(triangle[0].place, triangle[1].place), triangle[2].place), 1 / 3);
      triangle.forEach(({ place: [x, y, z], normal }) => {
        /** @type {Vec3} */
        const place = [x + normal[0] * lift, y + normal[1] * lift, z + normal[2] * lift];
        const look = paint(mixVec([x, y, z], middle, 0.2));
        const index = list.index([place[0], place[1], place[2], normal[0], normal[1], normal[2], look[0], look[1], look[2], look[3], look[4], look[5]]);
        if (list.isNew()) list.vertices[index * VERTEX + VERTEX - 1] = openness(place, normal);
        corners.push(index);
      });
    });
  });
  return { vertices: Float32Array.from(list.vertices), triangles: Uint32Array.from(corners) };
}
