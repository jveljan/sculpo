// Reads one part of a scene: simple solids, and the helpers that stand for several of them (group, repeat) or for a shape with
// points (turned, tube, outline). The answer is a flat list of solids, in the order they are put together.
import { rotate, rotationOf, rotationTo, stretch, add, subtract, unit } from '../base/pose.js';
import { bothSides, boxOf, extentOf, placed, PLAIN, reflected, SHAPES } from './shapes.js';
import { copiesIn, posesOf } from '../base/repeat.js';
import { foldsWell } from './field.js';
import { boundsOf, curve, profileOf } from './lines.js';
import { complain, fields, inside, list, number, points, refuseUnknown, vector, word } from '../base/read.js';

/** @typedef {import('./shapes.js').Primitive} Primitive */
/** @typedef {import('../base/pose.js').Vec3} Vec3 */
/** @typedef {import('../base/read.js').Place} Place */
/** @typedef {import('../base/read.js').Fields} Fields */
/** @typedef {Record<string, {at: Vec3, turn: Vec3}>} Spots */
/** @typedef {{materials: string[], material: string, spots?: Spots}} Colors material = the one a surrounding group or repeat gives; spots = where the named spots are written, only outside of groups */
/** @typedef {(given: Fields, colors: Colors, place: Place) => Primitive[]} Reader */

/** @type {('add' | 'cut' | 'keep' | 'paint')[]} */
const OPS = ['add', 'cut', 'keep', 'paint'];
const SURFACE = ['at', 'turn', 'mirror', 'op', 'blend', 'material'];
const UPRIGHT = ['box', 'cylinder', 'cone', 'capsule']; // shapes that can run from one point to another
const POINTS_MOST = 40;

/**
 * The fields every solid has. Copies and points come from the readers below.
 * @param {Fields} given
 * @param {Colors} colors
 * @param {Place} place
 * @returns {Primitive}
 */
function surface(given, colors, place) {
  const op = word(given.op, OPS, inside(place, '.op'));
  const name = given.material ?? (op === 'cut' ? '' : colors.material);
  const known = typeof name === 'string' && colors.materials.includes(name);
  if (op !== 'cut' && !known) complain(inside(place, '.material'), name ? `no material ${JSON.stringify(name)}` : 'needs a material');
  return {
    ...PLAIN, op, material: known ? String(name) : '', mirror: given.mirror === true, blend: number(given.blend, 0, [0, 10], inside(place, '.blend')),
    at: vector(given.at, [0, 0, 0], inside(place, '.at')), rotation: rotationOf(vector(given.turn, [0, 0, 0], inside(place, '.turn'))),
  };
}

/**
 * The sizes of a simple shape. With from and to the length is not written.
 * @param {Fields} given
 * @param {{shape: keyof typeof SHAPES, long: number | null}} wanted long = the distance between from and to
 * @param {Place} place
 * @returns {number[]}
 */
function sizes(given, { shape, long }, place) {
  const meaning = SHAPES[shape].filter((name) => long === null || !name.startsWith('height'));
  const written = list(typeof given.size === 'number' ? [given.size] : given.size);
  const size = written.filter((side) => typeof side === 'number' && side >= 0 && side <= 1000).map(Number);
  if (size.length !== meaning.length || written.length !== meaning.length) complain(inside(place, '.size'), `${shape}${long === null ? '' : ' with from and to'} needs [${meaning.join(', ')}], got ${JSON.stringify(given.size)}`);
  const full = meaning.map((_, side) => size[side] ?? 1);
  return long === null ? full : [full[0], long, ...full.slice(1)];
}

/** @type {Reader} One simple solid. */
function solid(given, colors, place) {
  refuseUnknown(given, ['shape', 'size', 'round', 'from', 'to', 'stand', ...SURFACE], place);
  const shape = /** @type {(keyof typeof SHAPES)[]} */ (Object.keys(SHAPES)).find((name) => name === given.shape) ?? 'box'; // the keys of SHAPES
  if (shape !== given.shape) complain(inside(place, '.shape'), `expected ${Object.keys(SHAPES).join(' | ')} (or an entry with group, repeat, turned, tube or outline), got ${JSON.stringify(given.shape)}`);
  const between = given.from !== undefined || given.to !== undefined;
  const [from, to] = [vector(given.from, [0, 0, 0], inside(place, '.from')), vector(given.to, [0, 0, 0], inside(place, '.to'))];
  const line = subtract(to, from);
  const long = Math.hypot(...line);
  if (between && (!UPRIGHT.includes(shape) || long < 1e-6)) complain(place, `from and to need two different points and one of ${UPRIGHT.join(', ')}`);
  if (between && (given.at !== undefined || given.turn !== undefined || given.stand !== undefined)) complain(place, 'from and to already place it: leave out at, turn and stand');
  const own = surface(given, colors, place);
  /** @type {Primitive} */
  const made = { ...own, shape, size: sizes(given, { shape, long: between ? long : null }, place), round: number(given.round, 0, [0, 100], inside(place, '.round')) };
  if (between) return [{ ...made, at: stretch(add(from, to), 0.5), rotation: rotationTo(unit(line)) }];
  return [given.stand === true ? { ...made, at: [made.at[0], 2 * made.at[1] - extentOf(made).low[1], made.at[2]] } : made];
}

/**
 * Put a shape with points around its own middle.
 * @param {Primitive} own
 * @param {{shape: string, middle: Vec3, half: Vec3, points: number[][], round?: number}} shape
 * @returns {Primitive}
 */
const withPoints = (own, { shape, middle, half, points: corners, round = 0 }) => ({ ...own, shape, size: half, round, points: corners.map((corner) => corner.map((side, axis) => side - (axis < 3 ? middle[axis] : 0))), at: add(own.at, rotate(own.rotation, middle)) });

/** @type {Reader} A shape as from a lathe. */
function turned(given, colors, place) {
  refuseUnknown(given, ['turned', 'smooth', 'wall', ...SURFACE], place);
  const profile = points(given.turned, { wide: 2, least: 2, most: POINTS_MOST, words: '[radius, height] from bottom to top' }, inside(place, '.turned'));
  const wall = number(given.wall, 0, [0, 100], inside(place, '.wall'));
  const own = surface(given, colors, place);
  if (!profile.length) return [];
  const line = profileOf(given.smooth ? curve(profile, false) : profile, wall);
  const { low, high } = boundsOf(line);
  if (high[0] <= 0 || high[1] - low[1] <= 0) complain(inside(place, '.turned'), 'needs a radius above 0 and two different heights');
  return [withPoints(own, { shape: 'turned', middle: [0, (low[1] + high[1]) / 2, 0], half: [high[0], (high[1] - low[1]) / 2, high[0]], points: line })];
}

/** @type {Reader} A round tube through points, with one thickness or from one to another. */
function tube(given, colors, place) {
  refuseUnknown(given, ['tube', 'thick', 'smooth', 'closed', ...SURFACE], place);
  const line = points(given.tube, { wide: 3, least: 2, most: POINTS_MOST, words: '[x, y, z]' }, inside(place, '.tube'));
  const own = surface(given, colors, place);
  const thick = typeof given.thick === 'number' ? [given.thick, given.thick] : list(given.thick).map(Number);
  if (thick.length !== 2 || !thick.every((radius) => radius >= 0 && radius <= 100)) complain(inside(place, '.thick'), `needs a radius, or [first, last], got ${JSON.stringify(given.thick)}`);
  if (!line.length || thick.length !== 2) return [];
  const closed = given.closed === true;
  const [first, last] = thick;
  const thickened = line.map((point, index) => [...point, first + (last - first) * index / (line.length - 1)]);
  const whole = given.smooth ? curve(thickened, closed, 16) : closed ? [...thickened, thickened[0]] : thickened;
  const rounds = whole.map(([x, y, z, radius]) => [x, y, z, Math.max(0, radius)]);
  const { low, high } = boundsOf(rounds.flatMap(([x, y, z, radius]) => [[x - radius, y - radius, z - radius], [x + radius, y + radius, z + radius]]));
  const middle = /** @type {Vec3} */ (low.map((side, axis) => (side + high[axis]) / 2)); // three sides
  const half = /** @type {Vec3} */ (low.map((side, axis) => (high[axis] - side) / 2)); // three sides
  return [withPoints(own, { shape: 'tube', middle, half, points: rounds })];
}

/** @type {Reader} A flat drawing with thickness. */
function outline(given, colors, place) {
  refuseUnknown(given, ['outline', 'depth', 'round', 'smooth', ...SURFACE], place);
  const corners = points(given.outline, { wide: 2, least: 3, most: POINTS_MOST, words: '[x, y]' }, inside(place, '.outline'));
  const depth = number(given.depth, 0.1, [0.001, 1000], inside(place, '.depth'));
  const round = number(given.round, 0, [0, 100], inside(place, '.round'));
  const own = surface(given, colors, place);
  if (!corners.length) return [];
  const line = given.smooth ? curve(corners, true).slice(0, -1) : corners;
  const { low, high } = boundsOf(line);
  return [withPoints(own, { shape: 'outline', middle: [(low[0] + high[0]) / 2, (low[1] + high[1]) / 2, 0], half: [(high[0] - low[0]) / 2, (high[1] - low[1]) / 2, depth / 2], points: line, round })];
}

/**
 * Move finished solids together. A mirrored one becomes two first, unless its mirror stays where it is.
 * @param {Primitive[]} primitives
 * @param {{at: Vec3, turn: Vec3, scale: number}} pose
 * @returns {Primitive[]}
 */
function moved(primitives, { at, turn, scale }) {
  const keeps = at[0] === 0 && turn.every((angle) => angle === 0);
  const pose = { at, rotation: rotationOf(turn), scale };
  return (keeps ? primitives : primitives.flatMap(bothSides)).map((primitive) => placed(primitive, pose));
}

/** @type {Reader} Several entries that move together. What it cuts and paints stays inside. */
function group(given, colors, place) {
  refuseUnknown(given, ['group', 'at', 'turn', 'scale', 'mirror', 'blend', 'material'], place);
  const children = entries(given.group, { materials: colors.materials, material: String(given.material ?? colors.material) }, inside(place, '.group'));
  const pose = { at: vector(given.at, [0, 0, 0], inside(place, '.at')), turn: vector(given.turn, [0, 0, 0], inside(place, '.turn')), scale: number(given.scale, 1, [0.001, 1000], inside(place, '.scale')) };
  const blend = number(given.blend, 0, [0, 10], inside(place, '.blend'));
  const here = moved(children, pose);
  const all = given.mirror === true ? [...here.flatMap(bothSides), ...here.flatMap(bothSides).map(reflected)] : here;
  if (all.length && !all.some(({ op }) => op === 'add')) complain(place, 'needs something solid: what a group cuts or paints stays inside the group');
  if (!blend && all.every(({ op }) => op === 'add')) return all;
  if (!all.some(({ op }) => op === 'open')) return [{ ...PLAIN, op: 'open' }, ...all, { ...PLAIN, op: 'close', blend }];
  const depth = all.reduce((state, { op }) => ({ open: op === 'open' || (state.open && op !== 'close'), loose: state.loose || (!state.open && !['add', 'open'].includes(op)) }), { open: false, loose: false });
  if (depth.loose || blend) complain(place, 'a group that cuts, paints or blends cannot hold another one that does; put them side by side');
  return all;
}

/** @type {Reader} Copies in a ring or along a line. Every entry of "of" is repeated in turn, so a cut reaches all copies. */
function repeat(given, colors, place) {
  refuseUnknown(given, ['repeat', 'count', 'around', 'step', 'of', 'at', 'turn', 'material'], place);
  const copies = copiesIn(given, place);
  const once = entries(given.of, { materials: colors.materials, material: String(given.material ?? colors.material) }, inside(place, '.of')).flatMap(bothSides);
  if (once.some(({ op }) => op === 'keep')) complain(inside(place, '.of'), 'cannot repeat "keep": nothing lies in all copies at once');
  const several = once.flatMap((primitive) => {
    if (primitive.op === 'open' || primitive.op === 'close') return [primitive];
    const folded = { ...primitive, copies };
    return !primitive.copies && foldsWell(folded) ? [folded] : posesOf(copies).map((pose) => placed(primitive, pose));
  });
  return moved(several, { at: vector(given.at, [0, 0, 0], inside(place, '.at')), turn: vector(given.turn, [0, 0, 0], inside(place, '.turn')), scale: 1 });
}

/** @type {Record<string, Reader>} the field that tells which kind of entry it is */
const HELPERS = { group, repeat, turned, tube, outline };

const PLACING = ['name', 'next', 'side', 'sink'];
const SPOT = { ...PLAIN, size: [0, 0, 0] }; // a spot is placed like a solid without size
/** @type {Record<string, Vec3>} */
const SIDES = { top: [0, 1, 0], bottom: [0, -1, 0], right: [1, 0, 0], left: [-1, 0, 0], front: [0, 0, 1], back: [0, 0, -1] };

/**
 * Put an entry against another one of the same list. Its own "at" is added, so it can sit a little aside.
 * @param {Fields} given
 * @param {{own: Primitive[], named: Map<string, Primitive[]>}} solids
 * @param {Place} place
 * @returns {Primitive[]}
 */
function against(given, { own, named }, place) {
  if (given.next === undefined) return own;
  const other = named.get(String(given.next));
  if (!other) complain(inside(place, '.next'), `no entry with "name": ${JSON.stringify(given.next)} before this one`);
  const side = word(given.side, Object.keys(SIDES), inside(place, '.side'));
  const sink = number(given.sink, 0, [-1000, 1000], inside(place, '.sink'));
  const box = (/** @type {Primitive[]} */ solids) => boxOf(solids.filter(({ op }) => op !== 'open' && op !== 'close').map(extentOf));
  if (!other || !own.length) return own;
  const [goal, mine] = [box(other), box(own)];
  const written = vector(given.at, [0, 0, 0], inside(place, '.at'));
  const shift = /** @type {Vec3} */ (SIDES[side].map((part, axis) => goal.middle[axis] - mine.middle[axis] + written[axis] + part * (goal.half[axis] + mine.half[axis] - sink))); // three numbers
  return own.map((primitive) => placed(primitive, { at: shift, rotation: [0, 0, 0, 1], scale: 1 }));
}

/**
 * A named spot of a part, such as a seat or a hand: other things sit there or are held there.
 * @param {Fields} given
 * @param {{spots?: Spots, named: Map<string, Primitive[]>}} known
 * @param {Place} place
 * @returns {void}
 */
function spot(given, { spots, named }, place) {
  refuseUnknown(given, ['spot', 'next', 'side', 'sink', 'at', 'turn'], place);
  if (typeof given.spot !== 'string' || !given.spot) complain(inside(place, '.spot'), 'needs a name');
  if (!spots) { complain(place, 'a spot belongs to the part itself, not into a group or repeat'); return; }
  const [{ at }] = against(given, { own: [{ ...SPOT, at: vector(given.at, [0, 0, 0], inside(place, '.at')) }], named }, place);
  spots[String(given.spot)] = { at, turn: vector(given.turn, [0, 0, 0], inside(place, '.turn')) };
}

/**
 * Read the entries of a part, a group or a repeat.
 * @param {unknown} raw
 * @param {Colors} colors
 * @param {Place} place
 * @returns {Primitive[]}
 */
export function entries(raw, colors, place) {
  if (!Array.isArray(raw) || !raw.length) complain(place, 'needs a list with at least one entry');
  /** @type {Map<string, Primitive[]>} */
  const named = new Map();
  return list(raw).flatMap((value, index) => {
    const all = fields(value);
    if (Object.hasOwn(all, 'spot')) { spot(all, { spots: colors.spots, named }, inside(place, `[${index}]`)); return []; }
    const given = Object.fromEntries(Object.entries(all).filter(([name]) => !PLACING.includes(name)));
    const helper = Object.keys(HELPERS).find((name) => Object.hasOwn(given, name));
    const here = inside(place, `[${index}]`);
    const own = against(all, { own: (helper ? HELPERS[helper] : solid)(given, colors, here), named }, here);
    if (typeof all.name === 'string') named.set(all.name, own);
    return own;
  });
}
