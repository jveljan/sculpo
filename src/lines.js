// Lines of points: soft curves, and the closed profile of a turned shape. Pure numbers.

const MOST = 24; // sides of a smoothed line; every side is looked at for every step of a ray
const FINE = 16; // points between two given ones, before most of them are left out again
const CLOSE = 0.003; // how far a straight side may be from the curve, as a share of its size

/**
 * How far a point is from the straight side between two others.
 * @param {number[]} point
 * @param {number[]} from
 * @param {number[]} to
 * @returns {number}
 */
function awayFrom(point, from, to) {
  const long = from.reduce((sum, value, side) => sum + (to[side] - value) ** 2, 0);
  const along = long > 0 ? Math.min(1, Math.max(0, from.reduce((sum, value, side) => sum + (point[side] - value) * (to[side] - value), 0) / long)) : 0;
  return Math.hypot(...point.map((value, side) => value - from[side] - (to[side] - from[side]) * along));
}

/**
 * The points that matter most: the ends, then again and again the one furthest from the line so far. So bends get many short
 * sides and straight stretches one long side.
 * @param {number[][]} points
 * @param {number} most sides at most
 * @param {number[]} kept indexes so far, in order
 * @returns {number[][]}
 */
function thinned(points, most, kept = [0, points.length - 1]) {
  const spans = kept.slice(1).map((to, index) => ({ from: kept[index], to }));
  const worst = spans.flatMap(({ from, to }) => points.slice(from + 1, to).map((point, index) => ({ index: from + 1 + index, away: awayFrom(point, points[from], points[to]) })))
    .reduce((first, other) => (other.away > first.away ? other : first), { index: 0, away: 0 });
  const { low, high } = boundsOf(points);
  if (kept.length > most || worst.away <= CLOSE * Math.max(...high.map((side, axis) => side - low[axis]))) return kept.map((index) => points[index]);
  return thinned(points, most, [...kept, worst.index].toSorted((one, other) => one - other));
}

/**
 * A soft curve through the given points (Catmull-Rom).
 * @param {number[][]} points any number of values each
 * @param {boolean} closed the last point leads back to the first
 * @param {number} [most] sides at most
 * @returns {number[][]}
 */
export function curve(points, closed, most = MOST) {
  const spans = points.length - (closed ? 0 : 1);
  const at = (/** @type {number} */ index) => (closed ? points[(index + points.length) % points.length] : points[Math.max(0, Math.min(points.length - 1, index))]);
  const along = Array.from({ length: spans }, (_, index) => Array.from({ length: FINE }, (_unused, step) => {
    const [before, from, to, after] = [at(index - 1), at(index), at(index + 1), at(index + 2)];
    const t = step / FINE;
    return from.map((value, side) => 0.5 * (2 * value + (to[side] - before[side]) * t + (2 * before[side] - 5 * value + 4 * to[side] - after[side]) * t ** 2 + (3 * value - before[side] - 3 * to[side] + after[side]) * t ** 3));
  })).flat();
  return thinned([...along, at(closed ? 0 : spans)], most);
}

/**
 * The same line, `wall` further in. Every point moves square to the line, so a slanted wall keeps its thickness.
 * @param {number[][]} line [radius, height] from bottom to top
 * @param {number} wall
 * @returns {number[][]}
 */
function innerLine(line, wall) {
  const last = line.length - 1;
  const floor = line[0][1] + wall;
  const moved = line.map(([radius, height], index) => {
    const [before, after] = [line[Math.max(0, index - 1)], line[Math.min(last, index + 1)]];
    const [out, up] = [after[0] - before[0], after[1] - before[1]];
    const long = Math.hypot(out, up) || 1;
    return [Math.max(0, radius - wall * up / long), index === last ? height : Math.max(floor, height + wall * out / long)];
  });
  return moved.filter(([radius, height], index) => index === last || (radius > 0 && height < line[last][1]));
}

/**
 * The outline that is turned around the axis: from the axis at the bottom, along the outside, back to the axis at the top.
 * With a wall it comes back down along the inside, which leaves a vessel that is open at the top.
 * @param {number[][]} profile [radius, height] from bottom to top
 * @param {number} wall 0 = solid
 * @returns {number[][]}
 */
export function profileOf(profile, wall) {
  const line = profile.map(([radius, height]) => [Math.max(0, radius), height]);
  const [first, last] = [line[0], line[line.length - 1]];
  const start = first[0] > 0 ? [[0, first[1]]] : [];
  if (!wall) return [...start, ...line, ...(last[0] > 0 ? [[0, last[1]]] : [])];
  const inner = innerLine(line, wall).toReversed();
  return [...start, ...line, ...inner, [0, inner[inner.length - 1][1]]];
}

/**
 * Lowest and highest value of every side.
 * @param {number[][]} points
 * @returns {{low: number[], high: number[]}}
 */
export const boundsOf = (points) => ({ low: points[0].map((_, side) => Math.min(...points.map((point) => point[side]))), high: points[0].map((_, side) => Math.max(...points.map((point) => point[side]))) });
