// Triangles for one simple solid, straight from its formula: exact edges, few triangles, no grid. Most solids of most parts
// go this way; only where solids melt or cut each other the grid of melt.js is needed.
import { cross, dot, rotate, stretch, subtract, unit, add } from '../base/pose.js';
import { edgeOf } from './distance.js';

/** @typedef {import('./shapes.js').Primitive} Primitive */
/** @typedef {import('../base/pose.js').Vec3} Vec3 */
/** @typedef {{place: Vec3, normal: Vec3}} Corner */
/** @typedef {[Corner, Corner, Corner]} Triangle counter-clockwise from outside */
/** @typedef {[number, number]} Flat */

const TAU = 2 * Math.PI;
const AROUND = 32; // sides of a circle
const BEND = 3; // steps of a rounded edge

/**
 * Two triangles between the corners of a field of rows and columns.
 * @param {number} rows
 * @param {number} columns
 * @param {(row: number, column: number) => Corner} at
 * @returns {Triangle[]}
 */
const sheet = (rows, columns, at) => {
  const corners = Array.from({ length: rows + 1 }, (_, row) => Array.from({ length: columns + 1 }, (_unused, column) => at(row, column)));
  return Array.from({ length: rows * columns }, (_, index) => {
    const [row, column] = [Math.floor(index / columns), index % columns];
    const [a, b, c, d] = [corners[row][column], corners[row][column + 1], corners[row + 1][column + 1], corners[row + 1][column]];
    return /** @type {Triangle[]} */ ([[a, b, c], [a, c, d]]); // two triangles of three corners
  }).flat();
};

/**
 * Turn a line around the y axis. Every side has its own normals, so a corner in the line stays sharp unless `soft`.
 * @param {{at: Flat, normal: Flat}[][]} sides each a run of points [radius, height] from bottom to top
 * @param {number} [around]
 * @returns {Triangle[]}
 */
const lathe = (sides, around = AROUND) => sides.flatMap((side) => sheet(side.length - 1, around, (row, column) => {
  const angle = column / around * TAU;
  const { at: [radius, height], normal: [out, up] } = side[row];
  return { place: [radius * Math.sin(angle), height, radius * Math.cos(angle)], normal: [out * Math.sin(angle), up, out * Math.cos(angle)] };
}));

/**
 * Part of a circle, for round edges and balls.
 * @param {Flat} middle
 * @param {number} radius
 * @param {[number, number]} angles 0 = outwards, a quarter turn = up
 * @param {number} steps
 * @returns {{at: Flat, normal: Flat}[]}
 */
const arc = ([x, y], radius, [from, to], steps) => Array.from({ length: steps + 1 }, (_, index) => {
  const angle = from + (to - from) * index / steps;
  return { at: [x + radius * Math.cos(angle), y + radius * Math.sin(angle)], normal: [Math.cos(angle), Math.sin(angle)] };
});

/**
 * A straight side of a turned shape.
 * @param {Flat} from
 * @param {Flat} to
 * @returns {{at: Flat, normal: Flat}[]}
 */
const straight = (from, to) => {
  const long = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
  /** @type {Flat} */
  const normal = [(to[1] - from[1]) / long, -(to[0] - from[0]) / long];
  return [{ at: from, normal }, { at: to, normal }];
};

/**
 * A closed line with its corners rounded outwards by `edge`. The line itself is that much smaller already.
 * @param {Flat[]} line from the axis at the bottom to the axis at the top
 * @param {number} edge
 * @returns {{at: Flat, normal: Flat}[][]}
 */
function roundedLine(line, edge) {
  const sides = line.slice(1).map((to, index) => straight(line[index], to));
  return sides.flatMap((side, index) => {
    const pushed = side.map(({ at, normal }) => ({ at: /** @type {Flat} */ ([at[0] + normal[0] * edge, at[1] + normal[1] * edge]), normal }));
    const next = sides[index + 1];
    if (!next || edge <= 0) return [pushed];
    const [from, to] = [side[1].normal, next[0].normal].map(([x, y]) => Math.atan2(y, x));
    return [pushed, arc(side[1].at, edge, [from, to], BEND)];
  }).filter((side) => side.some(({ at }) => at[0] > 1e-9));
}

/**
 * A box, its edges rounded: a cube with extra lines near its edges, pressed onto the inner box.
 * @param {Vec3} half
 * @param {number} edge
 * @returns {Triangle[]}
 */
function boxTriangles(half, edge) {
  const [wide, tall, deep] = half.map((side) => side - edge);
  /** @type {Vec3} */
  const inner = [wide, tall, deep];
  const bends = edge > 0 ? Array.from({ length: BEND + 1 }, (_, index) => Math.tan(index / BEND * Math.PI / 4)) : [0];
  const lines = [...bends.toReversed().map((bend) => ({ side: -1, bend: -bend })), ...bends.map((bend) => ({ side: 1, bend }))];
  return [0, 1, 2].flatMap((axis) => [1, -1].flatMap((way) => sheet(lines.length - 1, lines.length - 1, (row, column) => {
    const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
    const [across, along] = way > 0 ? [lines[column], lines[row]] : [lines[row], lines[column]];
    /** @type {Vec3} */
    const base = [0, 0, 0];
    /** @type {Vec3} */
    const out = [0, 0, 0];
    [base[axis], base[u], base[v]] = [way * inner[axis], across.side * inner[u], along.side * inner[v]];
    [out[axis], out[u], out[v]] = [way, across.bend, along.bend];
    const normal = unit(out);
    return { place: add(base, stretch(normal, edge)), normal };
  })));
}

/**
 * A round tube along a line that bends softly, with half balls at its ends when it is open.
 * @param {number[][]} line [x, y, z, radius]
 * @returns {Triangle[]}
 */
function runTriangles(line) {
  const places = line.map(([x, y, z]) => /** @type {Vec3} */ ([x, y, z])); // three numbers
  const last = line.length - 1;
  const closed = last > 2 && Math.hypot(...subtract(places[0], places[last])) < 1e-6;
  const ways = places.map((_, index) => {
    const before = subtract(places[index], places[index ? index - 1 : closed ? last - 1 : 0]);
    const after = subtract(places[index < last ? index + 1 : closed ? 1 : last], places[index]);
    return unit(add(Math.hypot(...before) ? unit(before) : before, Math.hypot(...after) ? unit(after) : after));
  });
  const start = unit(cross(ways[0], Math.abs(ways[0][1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
  const sides = ways.reduce((/** @type {Vec3[]} */ found, way) => {
    const before = found[found.length - 1] ?? start;
    return [...found, unit(subtract(before, stretch(way, dot(before, way))))];
  }, []); // carried along without twisting
  const twist = closed ? Math.atan2(dot(cross(sides[last], sides[0]), ways[0]), dot(sides[last], sides[0])) : 0;
  const ring = (/** @type {number} */ index, /** @type {number} */ angle) => {
    const turn = angle + twist * index / last;
    return add(stretch(sides[index], Math.cos(turn)), stretch(cross(ways[index], sides[index]), Math.sin(turn)));
  };
  const count = 16;
  const body = sheet(last, count, (row, column) => {
    const normal = ring(row, column / count * TAU);
    return { place: add(places[row], stretch(normal, line[row][3])), normal };
  });
  if (closed) return body;
  const cap = (/** @type {number} */ index, /** @type {number} */ way) => sheet(BEND, count, (row, column) => {
    const rise = (way > 0 ? row : BEND - row) / BEND * Math.PI / 2;
    const normal = add(stretch(ring(index, column / count * TAU), Math.cos(rise)), stretch(ways[index], way * Math.sin(rise)));
    return { place: add(places[index], stretch(normal, line[index][3])), normal };
  });
  return [...body, ...cap(0, -1), ...cap(last, 1)];
}

/**
 * A tube through points. Where it bends sharply it is two tubes, and the half balls at their ends make the joint.
 * @param {number[][]} points [x, y, z, radius]
 * @returns {Triangle[]}
 */
function tubeTriangles(points) {
  const line = points.filter((point, index) => !index || Math.hypot(...point.slice(0, 3).map((side, axis) => side - points[index - 1][axis])) > 1e-6);
  const way = (/** @type {number} */ index) => unit(/** @type {Vec3} */ ([0, 1, 2].map((axis) => line[index + 1][axis] - line[index][axis]))); // three numbers
  const sharp = line.map((_, index) => index).slice(1, -1).filter((index) => dot(way(index - 1), way(index)) < 0.85);
  const ends = [0, ...sharp, line.length - 1];
  return ends.slice(1).flatMap((end, index) => runTriangles(line.slice(ends[index], end + 1)));
}

/**
 * @param {Flat} a
 * @param {Flat} b
 * @param {Flat} c
 * @returns {number} above 0 when the way a, b, c turns left
 */
const leftTurn = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);

/**
 * Cut a flat shape into triangles by taking off one ear after the other.
 * @param {Flat[]} corners counter-clockwise
 * @returns {[Flat, Flat, Flat][]}
 */
function earsOf(corners) {
  const left = [...corners];
  /** @type {[Flat, Flat, Flat][]} */
  const ears = [];
  while (left.length > 2) {
    const found = left.findIndex((tip, index) => {
      const [before, after] = [left[(index + left.length - 1) % left.length], left[(index + 1) % left.length]];
      return leftTurn(before, tip, after) > 0 && !left.some((other) => ![before, tip, after].includes(other) && leftTurn(before, tip, other) >= 0 && leftTurn(tip, after, other) >= 0 && leftTurn(after, before, other) >= 0);
    });
    const tip = Math.max(0, found); // a line that crosses itself has no clean ear; take any, so this always ends
    ears.push([left[(tip + left.length - 1) % left.length], left[tip], left[(tip + 1) % left.length]]);
    left.splice(tip, 1);
  }
  return ears;
}

/**
 * A flat drawing with thickness.
 * @param {number[][]} points
 * @param {number} deep half of its thickness
 * @param {number} edge how round its rim is
 * @returns {Triangle[]}
 */
function outlineTriangles(points, deep, edge) {
  const given = points.map(([x, y]) => /** @type {Flat} */ ([x, y])); // two numbers
  const area = given.reduce((sum, [x, y], index) => sum + x * given[(index + 1) % given.length][1] - given[(index + 1) % given.length][0] * y, 0);
  const corners = area < 0 ? given.toReversed() : given;
  const count = corners.length;
  const normals = corners.map((corner, index) => { const to = corners[(index + 1) % count]; const long = Math.hypot(to[0] - corner[0], to[1] - corner[1]) || 1; return /** @type {Flat} */ ([(to[1] - corner[1]) / long, (corner[0] - to[0]) / long]); }); // of the side after each corner
  const joint = (/** @type {number} */ index) => {
    const [one, other] = [normals[(index + count - 1) % count], normals[index]];
    const flat = one[0] * other[0] + one[1] * other[1];
    return { smooth: flat > 0.8, way: /** @type {Flat} */ ([(one[0] + other[0]) / Math.max(0.4, 1 + flat), (one[1] + other[1]) / Math.max(0.4, 1 + flat)]) }; // two numbers
  };
  const joints = corners.map((_, index) => joint(index));
  const moved = (/** @type {number} */ index, /** @type {number} */ out) => /** @type {Flat} */ ([corners[index][0] + joints[index].way[0] * out, corners[index][1] + joints[index].way[1] * out]); // two numbers
  const steps = edge > 0 ? BEND : 0;
  const rim = [...Array.from({ length: steps + 1 }, (_, index) => -Math.PI / 2 + index / Math.max(1, steps) * Math.PI / 2), ...Array.from({ length: steps + 1 }, (_, index) => index / Math.max(1, steps) * Math.PI / 2)];
  const profile = steps ? rim.map((angle, index) => ({ out: edge * (Math.cos(angle) - 1), z: (index > steps ? 1 : -1) * (deep - edge) + edge * Math.sin(angle), turn: angle })) : [{ out: 0, z: -deep, turn: 0 }, { out: 0, z: deep, turn: 0 }];
  const walls = corners.flatMap((_, index) => sheet(profile.length - 1, 1, (row, column) => {
    const [at, { out, z, turn }] = [(index + column) % count, profile[row]];
    const [x, y] = moved(at, out);
    const flat = joints[at].smooth ? unit([joints[at].way[0], joints[at].way[1], 0]) : /** @type {Vec3} */ ([...normals[index], 0]); // three numbers
    return { place: [x, y, z], normal: [flat[0] * Math.cos(turn), flat[1] * Math.cos(turn), Math.sin(turn)] };
  }));
  const inner = corners.map((_, index) => moved(index, -edge));
  const faces = earsOf(inner).flatMap((ear) => [1, -1].map((way) => {
    const [a, b, c] = ear.map(([x, y]) => /** @type {Corner} */ ({ place: [x, y, way * deep], normal: [0, 0, way] })); // three corners
    return /** @type {Triangle} */ (way > 0 ? [a, b, c] : [a, c, b]); // three corners
  }));
  return [...walls, ...faces];
}

/**
 * The profile of a turned shape as sides from bottom to top. Where the line bends only a little, its normals are shared.
 * @param {number[][]} points the closed line from the axis to the axis
 * @returns {{at: Flat, normal: Flat}[][]}
 */
function profileSides(points) {
  const line = points.map(([radius, height]) => /** @type {Flat} */ ([Math.max(0, radius), height])).filter(([x, y], index) => !index || Math.hypot(x - points[index - 1][0], y - points[index - 1][1]) > 1e-6); // two numbers
  const sides = line.slice(1).map((to, index) => straight(line[index], to));
  return sides.map((side, index) => side.map(({ at, normal }, end) => {
    const next = sides[index + (end ? 1 : -1)]?.[0].normal;
    if (!next || next[0] * normal[0] + next[1] * normal[1] < 0.8) return { at, normal };
    const long = Math.hypot(next[0] + normal[0], next[1] + normal[1]);
    return { at, normal: /** @type {Flat} */ ([(next[0] + normal[0]) / long, (next[1] + normal[1]) / long]) }; // two numbers
  })).filter((side) => side.some(({ at }) => at[0] > 1e-6));
}

/**
 * The triangles of a solid that stands at the origin.
 * @param {Primitive} primitive
 * @returns {Triangle[]}
 */
function standing(primitive) {
  const { shape, size: [a, b, c], points } = primitive;
  const edge = edgeOf(primitive);
  /** @type {[number, number]} */
  const whole = [-Math.PI / 2, Math.PI / 2];
  if (shape === 'box') return boxTriangles([a / 2, b / 2, c / 2], edge);
  if (shape === 'ball') return lathe([arc([0, 0], a, whole, 20)]);
  if (shape === 'egg') return lathe([arc([0, 0], 1, whole, 20)]).map((triangle) => /** @type {Triangle} */ (triangle.map(({ place: [x, y, z] }) => ({ place: [x * a, y * b, z * c], normal: unit([x / a, y / b, z / c]) })))); // three corners
  if (shape === 'capsule') return lathe([arc([0, -b / 2], a, [-Math.PI / 2, 0], 10), straight([a, -b / 2], [a, b / 2]), arc([0, b / 2], a, [0, Math.PI / 2], 10)]);
  if (shape === 'ring') return lathe([arc([a, 0], b, [-Math.PI, Math.PI], 14)], AROUND + 8);
  if (shape === 'cylinder') return lathe(roundedLine([[0, -b / 2 + edge], [a - edge, -b / 2 + edge], [a - edge, b / 2 - edge], [0, b / 2 - edge]], edge));
  if (shape === 'cone') { const [low, half, high] = [Math.max(a - edge, 0), b / 2 - edge, Math.max(c - edge, 0)]; return lathe(roundedLine([[0, -half], [low, -half], [high, half], [0, half]], edge)); }
  if (shape === 'turned') return lathe(profileSides(points), AROUND + 8);
  return shape === 'tube' ? tubeTriangles(points) : outlineTriangles(points, c, edge);
}

/**
 * The triangles of one placed solid.
 * @param {Primitive} primitive without copies and mirror
 * @returns {Triangle[]}
 */
export const surfaceOf = (primitive) => standing(primitive).map((triangle) => /** @type {Triangle} */ (triangle.map(({ place, normal }) => ({ place: add(rotate(primitive.rotation, place), primitive.at), normal: rotate(primitive.rotation, normal) })))); // three corners
