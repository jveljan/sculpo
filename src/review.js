// What the checker cannot say: a scene can be correct and still look wrong. This measures it, and names what is probably a
// mistake, with numbers. Some of it may be meant, so these are warnings and never stop a scene.
import { add, dot, rotate, spread, stretch, subtract } from './base/pose.js';
import { bothSides, boxOf, extentOf } from './shape/shapes.js';
import { writtenOut } from './shape/copies.js';
import { copyDistance } from './shape/distance.js';
import { entries } from './shape/part.js';
import { checkScene } from './scene.js';
import { fields, list } from './base/read.js';
import { boxesOf, filledAt, secondsOf } from './extent.js';
import { eyeOf } from './render/views.js';
import { momentAt } from './timeline.js';

/** @typedef {import('./base/pose.js').Vec3} Vec3 */
/** @typedef {import('./shape/shapes.js').Primitive} Primitive */
/** @typedef {import('./shape/shapes.js').Box} Box */
/** @typedef {import('./scene.js').Scene} Scene */
/** @typedef {import('./extent.js').Filled} Filled */
/** @typedef {{entry: number, primitive: Primitive, low: Vec3, high: Vec3, away: import('./shape/distance.js').Distance}} Piece one solid of a part; entry = its place in the written list */
/** @typedef {{left: number}} Purse what one review may still spend on measuring gaps, in points of solids */
/** @typedef {{second: number, filled: Filled[], soon: Filled[]}} Look one moment, and the same things a little later */

const MOST = 8; // warnings in one answer; a longer list helps nobody
const CLOSE = 0.012; // pieces this near count as touching
const SEEN = 0.03; // a smaller gap is not worth a word
const NEIGHBORS = 6; // pieces nearest to a loose one that are measured
const PURSE = 600000; // well under a second; a scene that needs more is measured in part
const LOOKS = 30; // moments of a scene that are measured
const SOON = 0.05; // seconds between two places, to see which way a thing goes
const SMALL = { side: 0.55, area: 0.2 }; // shares of the picture; with less than both, the camera is too far away
const LONG = 1.5; // how much longer than wide a thing is before its direction matters

const shown = (/** @type {number} */ value) => String(Math.round(value * 100) / 100);

/**
 * How far apart two boxes are, per axis (negative = they overlap).
 * @param {{low: Vec3, high: Vec3}} one
 * @param {{low: Vec3, high: Vec3}} other
 * @returns {Vec3}
 */
const between = (one, other) => {
  const side = (/** @type {number} */ axis) => Math.max(one.low[axis] - other.high[axis], other.low[axis] - one.high[axis]);
  return [side(0), side(1), side(2)];
};
const apart = (/** @type {Vec3} */ sides) => Math.hypot(...sides.map((side) => Math.max(0, side)));

/**
 * The solids of a part, with their place in the written list.
 * @param {unknown} raw a correct part
 * @param {string[]} materials
 * @returns {Piece[]}
 */
const piecesOf = (raw, materials) => list(raw).flatMap((entry, index) => entries([entry], { materials, material: '' }, { path: '', errors: [] })
  .filter(({ op }) => op === 'add').map((primitive) => {
    const { middle, half } = boxOf(bothSides(primitive).flatMap(writtenOut).map(extentOf));
    const [near, next] = [copyDistance(primitive, false), copyDistance(primitive, true)];
    return { entry: index, primitive, low: subtract(middle, half), high: add(middle, half), away: primitive.copies ? (/** @type {Vec3} */ point) => Math.min(near(point), next(point)) : near };
  }));

/**
 * The nearest point on a solid, for a point outside of it. A point inside stays.
 * @param {Piece} piece
 * @param {Vec3} point
 * @returns {Vec3}
 */
function ontoPiece({ away }, point) {
  const far = away(point);
  if (far <= 0) return point;
  const slope = (/** @type {Vec3} */ step) => (away(add(point, step)) - away(subtract(point, step))) / 2e-4;
  return subtract(point, stretch([slope([1e-4, 0, 0]), slope([0, 1e-4, 0]), slope([0, 0, 1e-4])], far));
}

/**
 * The gap between two solids: a point goes back and forth between them until it stays. Exact for rounded forms; for bent ones
 * several starts make it reliable.
 * @param {Piece} one
 * @param {Piece} other
 * @param {Purse} purse
 * @returns {number} 0 when they touch, or when the purse is empty
 */
function gapBetween(one, other, purse) {
  const reach = Math.max(CLOSE, one.primitive.blend / 2, other.primitive.blend / 2); // a blend closes a gap of half its size
  const inBox = (/** @type {Vec3} */ point, /** @type {Piece} */ { low, high }) => /** @type {Vec3} */ (point.map((side, axis) => Math.min(high[axis], Math.max(low[axis], side)))); // three sides
  const bends = [one, other].flatMap(({ primitive: { at, rotation, points, shape } }) => (shape === 'tube' ? [points[0], points[points.length >> 1], points[points.length - 1]].map(([x, y, z]) => add(at, rotate(rotation, [x, y, z]))) : []));
  const starts = [one.primitive.at, other.primitive.at, inBox(one.primitive.at, other), inBox(other.primitive.at, one), ...bends];
  const price = 14 + 7 * (one.primitive.points.length + other.primitive.points.length); // for one way there and back
  const least = starts.reduce((nearest, start) => {
    const walk = { point: start, gap: Infinity, moved: Infinity };
    for (let step = 0; step < 16 && Math.min(nearest, walk.gap) > reach && walk.moved > 1e-4; step += 1) {
      const here = ontoPiece(one, walk.point);
      walk.point = ontoPiece(other, here);
      const gap = Math.hypot(...subtract(here, walk.point));
      walk.moved = Math.abs(walk.gap - gap);
      walk.gap = gap;
      purse.left -= price;
    }
    return Math.min(nearest, walk.gap);
  }, Infinity);
  return least <= reach || purse.left < 0 ? 0 : least;
}

/**
 * Pieces that hang together, as groups.
 * @param {Piece[]} pieces
 * @param {Purse} purse
 * @returns {Piece[][]}
 */
function joined(pieces, purse) {
  /** @type {Piece[][]} */
  const groups = [];
  return pieces.reduce((found, piece) => {
    const room = Math.max(CLOSE, piece.primitive.blend / 2);
    const touches = (/** @type {Piece} */ other) => apart(between(piece, other)) <= Math.max(room, other.primitive.blend / 2) && gapBetween(piece, other, purse) === 0;
    const [near, others] = [found.filter((group) => group.some(touches)), found.filter((group) => !group.some(touches))];
    return [...others, [...near.flat(), piece]];
  }, groups);
}

/**
 * Pieces of a part that almost touch the rest: a head without a neck. What stands on the ground of the part is left alone, and
 * so is what is far from everything, such as smoke.
 * @param {string} name
 * @param {Piece[]} pieces
 * @param {Purse} purse
 * @returns {string[]}
 */
function loosePieces(name, pieces, purse) {
  if (pieces.length < 2 || purse.left < 0) return [];
  const [low, high] = [Math.min(...pieces.map((piece) => piece.low[1])), Math.max(...pieces.map((piece) => piece.high[1]))];
  const groups = joined(pieces, purse);
  return groups.length < 2 ? [] : groups.flatMap((group) => {
    if (Math.min(...group.map((piece) => piece.low[1])) <= low + Math.max(0.03, (high - low) * 0.03)) return [];
    const pairs = group.flatMap((piece) => pieces.filter((other) => !group.includes(other)).map((other) => ({ piece, other, sides: between(piece, other) })));
    const [nearest] = pairs.toSorted((one, other) => apart(one.sides) - apart(other.sides)).slice(0, NEIGHBORS).map((pair) => ({ ...pair, gap: gapBetween(pair.piece, pair.other, purse) })).toSorted((one, other) => one.gap - other.gap);
    const size = Math.max(...boxOf(group).half) * 2;
    if (nearest.gap < SEEN || nearest.gap > size / 2) return [];
    const { piece, other, gap } = nearest;
    const way = piece.low[1] >= other.high[1] ? 'above' : piece.high[1] <= other.low[1] ? 'below' : 'beside';
    const more = new Set(group.map(({ entry }) => entry)).size - 1;
    return [`parts.${name}[${piece.entry}]${more ? ` (with ${more} more)` : ''}: touches nothing. It is ${shown(gap)} ${way} parts.${name}[${other.entry}]; move it closer or join them`];
  });
}

/**
 * Things that stay in the ground, or stand just above what should carry them.
 * @param {Look[]} looks
 * @param {Scene} scene
 * @returns {string[]}
 */
function badlyPlaced(looks, scene) {
  const { filled } = looks[0];
  const moves = new Set(scene.cues.map(({ who }) => who));
  return filled.flatMap(({ thing, low, high }, index) => {
    const tall = high[1] - low[1];
    const deep = -Math.max(...looks.map((look) => look.filled[index].low[1]));
    if (deep > Math.max(0.15, tall / 4)) return [`thing "${thing.id}": ${shown(Math.min(deep, tall))} of its height ${shown(tall)} is always under the ground (y = 0). Raise it`];
    if (moves.has(thing.id) || thing.spin.some(Boolean) || low[1] <= SEEN) return [];
    const others = filled.filter((_, place) => place !== index).map((other) => ({ other, sides: between({ low, high }, other) }));
    if (others.some(({ sides }) => apart(sides) <= SEEN)) return [];
    const under = others.filter(({ other, sides }) => sides[0] < 0 && sides[2] < 0 && other.high[1] <= low[1]).toSorted((one, two) => two.other.high[1] - one.other.high[1])[0]?.other;
    const gap = low[1] - Math.max(0, under?.high[1] ?? 0);
    return gap > SEEN && gap <= tall / 4 ? [`thing "${thing.id}": hangs ${shown(gap)} above ${under ? `"${under.thing.id}"` : 'the ground'}. Lower it`] : [];
  });
}

/**
 * Long things near the ground that travel along their short side: a train that slides sideways. Things in the air are left
 * alone, because wings are wide, and so is what rolls around its long side.
 * @param {Look[]} looks
 * @param {Scene} scene
 * @param {Map<string, Box>} boxes
 * @returns {string[]}
 */
function sideways(looks, scene, boxes) {
  const seconds = secondsOf(scene);
  const wrong = looks[0].filled.flatMap(({ thing, pose: { scale } }, index) => {
    const { half } = boxes.get(thing.part) ?? { half: [0, 0, 0] };
    const long = half[0] > half[2] ? 0 : 2;
    const flat = half[1] > half[2 - long] * LONG; // a wheel, and not a roller
    if (half[long] < half[2 - long] * LONG || (thing.spin[long] && !flat)) return [];
    const steps = looks.map(({ filled, soon }) => {
      const [x, , z] = stretch(subtract(soon[index].pose.at, filled[index].pose.at), 1 / SOON);
      const short = rotate(filled[index].pose.rotation, long ? [1, 0, 0] : [0, 0, 1]);
      return { speed: Math.hypot(x, z), across: Math.abs(short[0] * x + short[2] * z), low: filled[index].low[1] };
    });
    const mean = (/** @type {(step: typeof steps[number]) => number} */ of) => steps.reduce((sum, step) => sum + of(step), 0) / steps.length;
    const travels = mean(({ speed }) => speed) * seconds >= half[long] * scale * 0.8;
    if (!travels || mean(({ low }) => low) >= 0.5) return [];
    if (thing.spin[long]) return [{ thing, words: `rolls around its flat side, like a coin. Build part "${thing.part}" with its axle along x, and turn the thing so that the axle lies across the way` }];
    return mean(({ across }) => across) > 0.82 * mean(({ speed }) => speed) ? [{ thing, words: `moves along its short side, like a car that slides sideways. Turn it by 90 degrees, or build part "${thing.part}" with its length along z` }] : [];
  });
  /** @type {(id: string) => boolean} */
  const rides = (id) => { const on = scene.things.find((thing) => thing.id === id)?.on ?? ''; return on !== '' && (wrong.some(({ thing }) => thing.id === on) || rides(on)); };
  const first = (/** @type {{thing: import('./scene.js').Thing}} */ { thing }, /** @type {number} */ index) => wrong.findIndex((other) => other.thing.part === thing.part) === index; // four wheels, one warning
  return wrong.filter(first).filter(({ thing }) => !rides(thing.id)).map(({ thing, words }) => `thing "${thing.id}": ${words}`);
}

/**
 * A camera that is too far away, or sees nothing.
 * @param {Look[]} looks
 * @param {Scene} scene
 * @returns {string[]}
 */
function badlyFramed(looks, scene) {
  const seen = looks.flatMap(({ second, filled }) => {
    const { eye, forward, right, up } = eyeOf(momentAt(scene, second).camera, 3, 2);
    return filled.flatMap(({ corners }) => corners).flatMap((corner) => {
      const way = subtract(corner, eye);
      const deep = dot(way, forward);
      const place = (/** @type {Vec3} */ side) => Math.min(1, Math.max(-1, dot(way, side) / dot(side, side) / deep)); // -1 and 1 = the edges of the picture
      return deep > 0.05 ? [{ across: place(right), upward: place(up) }] : [];
    });
  });
  const share = (/** @type {'across' | 'upward'} */ side) => (seen.length ? Math.max(...seen.map((point) => point[side])) - Math.min(...seen.map((point) => point[side])) : 0) / 2;
  const [wide, tall] = [share('across'), share('upward')];
  if (wide * tall === 0) return ['camera: nothing is in the picture. Use "frame" instead of "look" and "distance"'];
  const percent = (/** @type {number} */ part) => `${Math.max(1, Math.round(part * 100))}%`;
  return Math.max(wide, tall) < SMALL.side && wide * tall < SMALL.area ? [`camera: everything together takes only ${percent(wide)} of the width and ${percent(tall)} of the height of the picture. Use "frame" instead of "look" and "distance"`] : [];
}

/**
 * Measure a correct scene and name what is probably a mistake: pieces that touch nothing, things in the ground or just above
 * it, things that move sideways, a camera too far away. Parts alone can be measured too.
 * @param {unknown} raw parsed JSON
 * @returns {string[]} warnings, at most 8; empty for a scene with errors
 */
export function reviewScene(raw) {
  const { ok, scene } = checkScene(raw);
  if (!ok) return [];
  const given = fields(raw);
  const purse = { left: PURSE };
  const loose = Object.entries(fields(given.parts)).flatMap(([name, part]) => loosePieces(name, piecesOf(part, Object.keys(scene.materials)), purse));
  if (!scene.things.some(({ part }) => part)) return loose.slice(0, MOST);
  const boxes = boxesOf(scene.parts);
  const looks = spread(0, secondsOf(scene), LOOKS).map((second) => ({ second, filled: filledAt(scene, boxes, second), soon: filledAt(scene, boxes, second + SOON) }));
  return [...badlyFramed(looks, scene), ...sideways(looks, scene, boxes), ...badlyPlaced(looks, scene), ...loose].slice(0, MOST);
}
