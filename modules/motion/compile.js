// Plays the moves once, from the first second to the last, and writes down where everything is. After that nothing has to be
// worked out any more: a player can jump to any second, and the other modules can read what happens when.
import { add, dot, REST, rotate, stretch, subtract, turnAfter, within } from '../base/pose.js';
import { around } from '../base/repeat.js';
import { complain, inside } from '../base/read.js';
import { createBodies } from './bodies.js';
import { boxAt, placeOf } from './placing.js';
import { shortest } from '../base/track.js';
import { SECONDS } from '../base/when.js';
import { RATE, TRACK } from '../contract.js';

/** @typedef {import('../base/pose.js').Vec3} Vec3 */
/** @typedef {import('../base/pose.js').Quat} Quat */
/** @typedef {import('../base/pose.js').Pose} Pose */
/** @typedef {import('../contract.js').Box} Box */
/** @typedef {import('./language.js').Motion} Motion */
/** @typedef {import('./language.js').Move} Move */
/** @typedef {import('./language.js').Thing} Thing */
/** @typedef {import('./verbs.js').Own} Own */
/** @typedef {import('./verbs.js').Over} Over */
/** @typedef {import('./verbs.js').Going} Going */
/** @typedef {{thing: Thing, box: Box, own: Own, over: Over, world: Pose, rolled: number, rows: number[], moves: boolean}} Actor over = what comes on top of its place at this moment; moves = it or what it rides on ever moves */
/** @typedef {{move: Move, going: Going, start: number, told: Set<string>}} Active */

const REST_AFTER = 1; // seconds after the last move
const SETTLE = 10; // seconds that bodies get to come to rest after that
const NOTHING_MOVES = 8; // seconds, when all that moves goes on for ever
/** @type {Box} */
const NO_BOX = { middle: [0, 0, 0], half: [0, 0, 0] };
/** @type {Over} */
const CALM = { lift: [0, 0, 0], extra: [0, 0, 0, 1], squash: [1, 1, 1] };

/**
 * Where everything is at the start.
 * @param {Motion} motion
 * @param {Record<string, Box>} boxes of the parts
 * @param {(id: string, spot: string) => {at: Vec3, turn: Vec3} | undefined} spots of another thing
 * @returns {Map<string, Actor>}
 */
function actorsOf({ things, moves }, boxes, spots) {
  const movers = new Set(moves.map(({ who }) => who));
  /** @type {Map<string, Actor>} */
  const actors = new Map();
  things.forEach((thing) => {
    const box = boxes[thing.part] ?? NO_BOX;
    const own = placeOf(thing, box, (id) => { const other = actors.get(id); return other ? boxAt(other.own, other.box) : NO_BOX; }, thing.spot ? spots(thing.on, thing.spot) : undefined);
    const parent = actors.get(thing.on);
    actors.set(thing.id, { thing, own, box, over: CALM, world: within(parent?.world ?? REST, own), rolled: 0, rows: [], moves: movers.has(thing.id) || Boolean(thing.body?.weight) || Boolean(parent?.moves) });
  });
  return actors;
}

/**
 * Work out where a thing is in the world.
 * @param {Actor} actor
 * @param {Map<string, Actor>} actors those before it are up to date
 * @returns {void}
 */
function locate(actor, actors) {
  const { thing, own, over } = actor;
  actor.world = within(actors.get(thing.on)?.world ?? REST, { at: add(own.at, over.lift), rotation: turnAfter(own.rotation, over.extra), scale: own.scale });
}

/**
 * Turn its wheels, and write down where it is.
 * @param {Actor} actor
 * @returns {void}
 */
function record(actor) {
  const { thing, over, box, rows, world: { at, rotation, scale } } = actor;
  if (thing.rolls && rows.length) {
    const radius = thing.rolls < 0 ? Math.max(1e-3, box.half[1]) : thing.rolls;
    const before = rows.slice(-TRACK);
    actor.rolled += dot(rotate(rotation, [0, 0, 1]), subtract(at, [before[0], before[1], before[2]])) / (radius * scale);
  }
  rows.push(...at, ...(actor.rolled ? turnAfter(rotation, around([1, 0, 0], actor.rolled)) : rotation), ...stretch(over.squash, scale));
}

/**
 * How one thing sees the others: from what it rides on.
 * @param {Actor} actor
 * @param {Map<string, Actor>} actors
 * @returns {import('./verbs.js').Seen}
 */
function seenBy(actor, actors) {
  const { at, rotation: [x, y, z, w], scale } = actors.get(actor.thing.on)?.world ?? REST;
  /** @type {Quat} */
  const back = [-x, -y, -z, w];
  return {
    own: actor.own, half: stretch(actor.box.half, actor.own.scale),
    where: (id) => {
      const { world, box } = actors.get(id) ?? actor;
      return { at: stretch(rotate(back, subtract(world.at, at)), 1 / scale), half: boxAt({ at: [0, 0, 0], rotation: turnAfter(back, world.rotation), scale: world.scale / scale }, box).half };
    },
  };
}

/**
 * @param {Motion} motion checked
 * @param {import('../contract.js').PartFacts[]} parts what the shape module knows about them
 * @param {import('../base/read.js').Place} place for a move that waits for something that never happens
 * @returns {import('../contract.js').MotionData}
 */
export function compileMotion(motion, parts, place) {
  const facts = new Map(parts.map((part) => [part.name, part]));
  const actors = actorsOf(motion, Object.fromEntries(parts.map(({ name, box }) => [name, box])), (id, spot) => {
    const spots = facts.get(motion.things.find((thing) => thing.id === id)?.part ?? '')?.spots ?? {};
    if (!spots[spot]) complain(inside(place, `.things: ${id}`), `has no spot ${JSON.stringify(spot)} (${Object.keys(spots).join(', ') || 'its part names none'})`);
    return spots[spot];
  });
  const bodies = createBodies(motion.gravity, actors, parts);
  actors.forEach((actor) => { if (actor.thing.body) bodies.add(actor, actor.thing.body); });
  const embody = (/** @type {string} */ id, weight = 1) => { const actor = actors.get(id); if (actor && !bodies.has(id)) { bodies.add(actor, { weight, bounce: 0.2, grip: 0.6 }); actor.moves = true; } }; // what is pushed needs a body, even when nobody gave it one
  /** @type {Record<string, number>} */
  const events = {};
  const tell = (/** @type {string} */ name, /** @type {number} */ second) => {
    const free = [name, ...Array.from({ length: 98 }, (_, index) => `${name} ${index + 2}`)].find((one) => !(one in events));
    if (free) events[free] = second;
  };
  let waiting = [...motion.moves];
  /** @type {Active[]} */
  let active = [];
  /** @type {Map<string, number>} the second at which the last move of a thing ends */
  const busy = new Map();
  let last = 0;
  const startOf = (/** @type {Move} */ move, /** @type {number} */ index) => {
    if (move.when) return move.when.event ? (events[move.when.event] ?? Infinity) + move.when.after : move.when.after;
    return waiting.slice(0, index).some(({ who }) => who === move.who) ? Infinity : busy.get(move.who) ?? 0; // moves of one thing follow each other
  };
  const finite = () => active.some(({ going }) => Number.isFinite(going.lasts));
  const most = SECONDS * RATE;
  for (let tick = 0; tick <= most; tick += 1) {
    const second = tick / RATE;
    const starts = waiting.map(startOf);
    const wanted = motion.length ? second <= motion.length : (bodies.restless() && second < Math.max(last, 2) + SETTLE) || finite() || starts.some(Number.isFinite) || second <= (last ? last + REST_AFTER : NOTHING_MOVES);
    if (!wanted) break;
    const begins = waiting.filter((_, index) => starts[index] <= second + 1e-9);
    begins.forEach((move) => {
      const actor = /** @type {Actor} */ (actors.get(move.who)); // the checker knows it exists
      const start = Math.max(starts[waiting.indexOf(move)], second - 1 / RATE);
      const going = move.start(seenBy(actor, actors));
      active.push({ move, going, start, told: new Set() });
      if (going.kick) { embody(move.who); bodies.kick(move.who, going.kick); }
      if (going.pull) { embody(going.pull.towards); embody(move.who, 0); }
      [move.who, move.name].filter(Boolean).forEach((name) => tell(`${name}.starts`, start));
      if (Number.isFinite(going.lasts)) busy.set(move.who, start + going.lasts); else if (!busy.has(move.who)) busy.set(move.who, start);
    });
    waiting = waiting.filter((move) => !begins.includes(move));
    active.forEach(({ move }) => { const actor = actors.get(move.who); if (actor) actor.over = CALM; });
    active = active.filter(({ move, going, start, told }) => {
      const actor = /** @type {Actor} */ (actors.get(move.who)); // as above
      const seconds = second - start;
      const over = seconds >= going.lasts;
      const share = Number.isFinite(going.lasts) ? Math.min(1, seconds / Math.max(going.lasts, 1e-6)) : 0;
      const { lift, extra, squash, ...own } = going.at({ seconds: Math.min(seconds, going.lasts), share, own: actor.own, where: seenBy(actor, actors).where });
      actor.own = { ...actor.own, ...own };
      if (going.pull) bodies.pull(going.pull.towards, actor.world.at, going.pull.strength);
      if (over && extra) actor.own = { ...actor.own, rotation: turnAfter(actor.own.rotation, extra) }; // a finished spin stays where it ended
      const now = actor.over;
      actor.over = { lift: lift && !over ? add(now.lift, lift) : now.lift, extra: extra && !over ? turnAfter(now.extra, extra) : now.extra, squash: squash && !over ? [now.squash[0] * squash[0], now.squash[1] * squash[1], now.squash[2] * squash[2]] : now.squash };
      Object.entries({ ...going.events, ends: going.lasts }).forEach(([name, after = Infinity]) => {
        if (seconds < after || told.has(name)) return;
        told.add(name);
        [move.who, move.name].filter(Boolean).forEach((who) => tell(`${who}.${name}`, start + after));
      });
      if (over) last = Math.max(last, start + going.lasts);
      return !over;
    });
    const moving = [...actors.values()].filter((actor) => actor.moves || tick === 0);
    moving.forEach((actor) => locate(actor, actors));
    bodies.step(new Set(active.filter(({ going }) => !going.body).map(({ move }) => move.who)), (event) => tell(event, second));
    moving.forEach((actor) => { locate(actor, actors); record(actor); });
  }
  const length = Math.max(...[...actors.values()].map(({ rows }) => rows.length / TRACK), 1) / RATE;
  waiting.forEach((move) => complain(inside(move.place, '.when'), move.when?.event && !(move.when.event in events) ? `${JSON.stringify(move.when.event)} never happens (what happens: ${Object.keys(events).slice(0, 40).join(', ') || 'nothing'})` : `never starts: the scene is over after ${length.toFixed(1)} seconds`));
  if (motion.length ? false : length >= SECONDS) complain(place, `takes longer than ${SECONDS} seconds`);
  const names = parts.map(({ name }) => name);
  return { tracks: [...actors.values()].map(({ thing, rows }) => ({ id: thing.id, on: thing.on, part: names.indexOf(thing.part), rows: shortest(Float32Array.from(rows), TRACK) })), events, length: motion.length || (length > 1 / RATE ? length : last || NOTHING_MOVES) };
}
