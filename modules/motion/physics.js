// Rigid bodies: they fall, bounce, slide, roll, stack and knock each other over. What touches what comes from the distance field
// of the shapes: points on one body are asked how deep they are in the other. The solver takes several small steps per tick and
// keeps its pushes from tick to tick, so stacks stand still.
import { add, cross, dot, rotate, stretch, subtract, turnAfter, unit } from '../base/pose.js';

/** @typedef {import('../base/pose.js').Vec3} Vec3 */
/** @typedef {import('../base/pose.js').Quat} Quat */
/** @typedef {import('../contract.js').Body} Shape */
/**
 * One body. `at` is its center of mass; lightness = 1 / mass, 0 for what is moved by hand or stands fixed;
 * stirred = it has really moved since it last slept.
 * @typedef {{id: string, shape: Shape, scale: number, reach: number, at: Vec3, rotation: Quat, speed: Vec3, turning: Vec3, lightness: number, mass: number, spin: Vec3, bounce: number, grip: number, held: boolean, asleep: boolean, calm: number, stirred: boolean}} Rigid
 */
/** @typedef {{way: Vec3, armOne: Vec3, armOther: Vec3, turnsOne: Vec3, turnsOther: Vec3, resists: number, push: number}} Line push = how much it has pushed so far */
/** @typedef {{way: Vec3, fromOne: Vec3, fromOther: Vec3}} Spot where they touch, seen from both centers */
/** @typedef {{one: Rigid | null, other: Rigid, key: string, at: Spot, line: Line, rubs: [Line, Line], apart: number, start: Vec3, most: number, hit: number, bounce: number, grip: number}} Contact one = null for the ground; line points from one to the other, rubs lie square to it */
/** @typedef {{bodies: Rigid[], touching: Map<string, Contact>, gravity: number}} World */

const STEPS = 6; // small steps per tick
const MARGIN = 0.03; // how far apart things already count as nearly touching
const MOST = 6; // contacts between two bodies
/** @type {Vec3} */
const CENTER = [0, 0, 0];
/** @type {Line} */
const NO_LINE = { way: [0, 1, 0], armOne: [0, 0, 0], armOther: [0, 0, 0], turnsOne: [0, 0, 0], turnsOther: [0, 0, 0], resists: 0, push: 0 };
const [CALM_SPEED, CALM_TIME] = [0.06, 0.35]; // slower than this for so long: it falls asleep

/**
 * @param {Quat} rotation
 * @returns {Quat}
 */
const back = ([x, y, z, w]) => [-x, -y, -z, w];

/**
 * @param {Rigid | null} body
 * @param {Vec3} from its center
 * @returns {Vec3} speed of a point of it
 */
const speedAt = (body, from) => (body ? add(body.speed, cross(body.turning, from)) : [0, 0, 0]);

/**
 * One direction in which two bodies act on each other at a contact, prepared once per tick.
 * @param {Rigid | null} one
 * @param {Rigid} other
 * @param {Spot} at
 * @returns {Line}
 */
function lineOf(one, other, { way, fromOne, fromOther }) {
  const side = (/** @type {Rigid | null} */ body, /** @type {Vec3} */ from) => {
    const arm = cross(from, way);
    if (!body?.lightness) return { arm, turns: /** @type {Vec3} */ ([0, 0, 0]), light: 0 }; // three numbers
    const [x, y, z] = rotate(back(body.rotation), arm);
    const turns = rotate(body.rotation, [x * body.lightness / body.spin[0], y * body.lightness / body.spin[1], z * body.lightness / body.spin[2]]);
    return { arm, turns, light: body.lightness + dot(arm, turns) };
  };
  const [a, b] = [side(one, fromOne), side(other, fromOther)];
  return { way, armOne: a.arm, armOther: b.arm, turnsOne: a.turns, turnsOther: b.turns, resists: 1 / Math.max(1e-9, a.light + b.light), push: 0 };
}

/**
 * How fast two bodies move apart along a line.
 * @param {Line} line
 * @param {Rigid | null} one
 * @param {Rigid} other
 * @returns {number}
 */
function leaving({ way, armOne, armOther }, one, other) {
  const { speed, turning } = other;
  const own = way[0] * speed[0] + way[1] * speed[1] + way[2] * speed[2] + armOther[0] * turning[0] + armOther[1] * turning[1] + armOther[2] * turning[2];
  return one ? own - way[0] * one.speed[0] - way[1] * one.speed[1] - way[2] * one.speed[2] - armOne[0] * one.turning[0] - armOne[1] * one.turning[1] - armOne[2] * one.turning[2] : own;
}

/**
 * Push two bodies apart along a line. This runs most often of all, so it changes the numbers in their place.
 * @param {Line} line
 * @param {Rigid | null} one
 * @param {Rigid} other
 * @param {number} push
 * @returns {void}
 */
function apply({ way, turnsOne, turnsOther }, one, other, push) {
  const [x, y, z] = [way[0] * push, way[1] * push, way[2] * push];
  other.speed[0] += x * other.lightness; other.speed[1] += y * other.lightness; other.speed[2] += z * other.lightness;
  other.turning[0] += turnsOther[0] * push; other.turning[1] += turnsOther[1] * push; other.turning[2] += turnsOther[2] * push;
  if (!one) return;
  one.speed[0] -= x * one.lightness; one.speed[1] -= y * one.lightness; one.speed[2] -= z * one.lightness;
  one.turning[0] -= turnsOne[0] * push; one.turning[1] -= turnsOne[1] * push; one.turning[2] -= turnsOne[2] * push;
}

/**
 * A few contacts that say as much as all of them: the deepest, then those furthest away.
 * @template {{place: Vec3, apart: number}} Touch
 * @param {Touch[]} all
 * @returns {Touch[]}
 */
function fewest(all) {
  if (all.length <= MOST) return all;
  const near = all.map(() => Infinity); // to the nearest one chosen so far
  let next = all.reduce((best, one, index) => (one.apart < all[best].apart ? index : best), 0);
  return Array.from({ length: MOST }, () => {
    const chosen = all[next];
    const [x, y, z] = chosen.place;
    all.forEach(({ place }, index) => { near[index] = Math.min(near[index], Math.hypot(place[0] - x, place[1] - y, place[2] - z)); });
    next = near.reduce((best, far, index) => (far - Math.max(0, all[index].apart) * 2 > near[best] - Math.max(0, all[best].apart) * 2 ? index : best), 0);
    return chosen;
  });
}

/**
 * How far apart two bodies are already looked at: as far as they come nearer in one tick, so nothing quick slips through.
 * @param {Rigid | null} one
 * @param {Rigid} other
 * @returns {number}
 */
const marginOf = (one, other) => Math.max(MARGIN, 0.02 * Math.hypot(...subtract(other.speed, one?.speed ?? [0, 0, 0])));

/**
 * Where points of one body come near another one, or near the ground.
 * @param {Rigid | null} one whose field is asked; null = the ground
 * @param {Rigid} other whose points are taken
 * @param {number} margin
 * @returns {{place: Vec3, way: Vec3, apart: number, index: number}[]} way = out of the field
 */
function touches(one, other, margin) {
  const { ball, skin, points, middle } = other.shape;
  const places = ball ? [other.at] : points.map((point) => add(other.at, rotate(other.rotation, stretch(subtract(point, middle), other.scale))));
  const radius = (ball || skin) * other.scale;
  if (!one) return places.flatMap((place, index) => (place[1] - radius < margin ? [{ place: /** @type {Vec3} */ ([place[0], place[1] - radius, place[2]]), way: /** @type {Vec3} */ ([0, 1, 0]), apart: place[1] - radius, index }] : [])); // three numbers each
  const { away } = one.shape;
  const [right, up, front] = [rotate(one.rotation, [1, 0, 0]), rotate(one.rotation, [0, 1, 0]), rotate(one.rotation, [0, 0, 1])];
  return places.flatMap((place, index) => {
    const way = subtract(place, one.at);
    if (Math.hypot(way[0], way[1], way[2]) > one.reach + radius + margin) return [];
    const [x, y, z] = [dot(way, right) / one.scale + one.shape.middle[0], dot(way, up) / one.scale + one.shape.middle[1], dot(way, front) / one.scale + one.shape.middle[2]];
    const apart = away(x, y, z) * one.scale - radius;
    if (apart > margin) return [];
    const step = 0.004;
    const out = rotate(one.rotation, unit([away(x + step, y, z) - away(x - step, y, z), away(x, y + step, z) - away(x, y - step, z), away(x, y, z + step) - away(x, y, z - step)]));
    return Math.hypot(...out) < 0.5 ? [] : [{ place: subtract(place, stretch(out, radius)), way: out, apart, index }];
  });
}

/**
 * All contacts between two bodies.
 * @param {Rigid | null} one
 * @param {Rigid} other
 * @returns {Contact[]}
 */
function contactsOf(one, other) {
  const ways = one ? [{ field: one, asked: other, sign: 1 }, { field: other, asked: one, sign: -1 }].filter(({ asked, field }) => !(field.shape.ball && !asked.shape.ball)) : [{ field: null, asked: other, sign: 1 }]; // a ball is asked by its middle
  const found = ways.flatMap(({ field, asked, sign }) => touches(field, asked, marginOf(one, other)).map(({ way, ...touch }) => ({ ...touch, way: stretch(way, sign), key: `${one?.id ?? ''}|${other.id}|${sign}|${touch.index}` })));
  return fewest(found).map(({ place, way, apart, key }) => {
    const at = { way, fromOne: one ? subtract(place, one.at) : place, fromOther: subtract(place, other.at) };
    return {
      one, other, key, at, line: NO_LINE, rubs: [NO_LINE, NO_LINE], apart, start: subtract(other.at, one?.at ?? [0, 0, 0]), most: 0,
      hit: dot(subtract(speedAt(other, at.fromOther), speedAt(one, at.fromOne)), way), bounce: Math.max(one?.bounce ?? 0, other.bounce), grip: Math.sqrt((one?.grip ?? 0.8) * other.grip),
    };
  });
}

/**
 * Prepare a contact, once it is known which bodies are awake. It starts with the pushes of the last tick.
 * @param {Contact} contact
 * @param {Contact | undefined} before the same contact in the last tick
 * @returns {void}
 */
function prepare(contact, before) {
  const { one, other, at } = contact;
  const across = unit(cross(at.way, Math.abs(at.way[1]) < 0.7 ? [0, 1, 0] : [1, 0, 0]));
  const [line, first, second] = [at.way, across, cross(at.way, across)].map((way) => lineOf(one, other, { ...at, way }));
  [line.push, first.push, second.push] = [before?.line.push ?? 0, before?.rubs[0].push ?? 0, before?.rubs[1].push ?? 0];
  Object.assign(contact, { line, rubs: [first, second] });
}

/**
 * Push two bodies apart, and rub them, at one contact.
 * @param {Contact} contact
 * @param {number} step seconds
 * @param {boolean} soft also repair what overlaps, gently
 * @returns {void}
 */
function solve(contact, step, soft) {
  const { one, other, line, rubs, start, grip } = contact;
  const [x, y, z] = one ? one.at : CENTER;
  const apart = contact.apart + (other.at[0] - x - start[0]) * line.way[0] + (other.at[1] - y - start[1]) * line.way[1] + (other.at[2] - z - start[2]) * line.way[2];
  const omega = 2 * Math.PI * Math.min(30, 0.25 / step);
  const repairs = soft && apart < 0;
  const wanted = apart > 0 ? apart / step : repairs ? Math.max(omega / (20 + step * omega) * apart, -3) : 0;
  const stiff = step * omega * (20 + step * omega);
  const [firm, forget] = repairs ? [stiff / (1 + stiff), 1 / (1 + stiff)] : [1, 0];
  const push = Math.max(0, line.push - line.resists * firm * (leaving(line, one, other) + wanted) - forget * line.push);
  apply(line, one, other, push - line.push);
  line.push = push;
  contact.most = Math.max(contact.most, push);
  const [first, second] = rubs;
  const across = first.push - first.resists * leaving(first, one, other);
  const along = second.push - second.resists * leaving(second, one, other);
  const long = Math.sqrt(across * across + along * along);
  const share = long > grip * push ? grip * push / long : 1;
  apply(first, one, other, across * share - first.push); first.push = across * share;
  apply(second, one, other, along * share - second.push); second.push = along * share;
}

/**
 * Wake a body, and everything that leans on it.
 * @param {Rigid} body
 * @param {Contact[]} contacts
 * @returns {void}
 */
function wake(body, contacts) {
  if (!body.asleep) return;
  body.asleep = false; body.calm = 0;
  if (!body.held) body.lightness = 1 / body.mass;
  contacts.forEach(({ one, other }) => { if (one === body) wake(other, contacts); else if (other === body && one) wake(one, contacts); });
}

/**
 * Play all bodies for one tick.
 * @param {World} world
 * @param {number} seconds
 * @returns {{hits: [string, string][], rests: string[]}} what happened
 */
export function play(world, seconds) {
  const { bodies, gravity } = world;
  const still = (/** @type {Rigid} */ body) => body.asleep || (body.held && Math.hypot(...body.speed) + Math.hypot(...body.turning) < 1e-4);
  const contacts = bodies.flatMap((other, index) => [
    ...(still(other) ? [] : contactsOf(null, other)),
    ...bodies.slice(0, index).flatMap((one) => ((one.held && other.held) || (still(one) && still(other)) || Math.hypot(...subtract(one.at, other.at)) > one.reach + other.reach + marginOf(one, other) ? [] : contactsOf(one, other))),
  ]);
  contacts.forEach(({ one, other, hit, apart }) => {
    if (!one || apart + hit * seconds > 0.004) return;
    const strong = Math.abs(hit) > 0.12 || Math.hypot(...one.speed) > 0.3 || Math.hypot(...other.speed) > 0.3;
    if (strong && one.asleep && !still(other)) wake(one, contacts);
    if (strong && other.asleep && !still(one)) wake(other, contacts);
  });
  contacts.forEach((contact) => prepare(contact, world.touching.get(contact.key)));
  const step = seconds / STEPS;
  const active = bodies.filter((body) => !body.asleep);
  for (let turn = 0; turn < STEPS; turn += 1) {
    active.forEach((body) => { if (body.lightness) { body.speed = add(body.speed, [0, -gravity * step, 0]); body.turning = stretch(body.turning, 1 - (Math.hypot(...body.turning) < 1.5 ? 2 : 0.4) * step); } });
    contacts.forEach(({ one, other, line, rubs: [first, second] }) => { apply(line, one, other, line.push); apply(first, one, other, first.push); apply(second, one, other, second.push); }); // what held them the last time
    contacts.forEach((contact) => solve(contact, step, true));
    active.forEach((body) => {
      body.at = add(body.at, stretch(body.speed, step));
      const [x, y, z] = stretch(body.turning, step / 2);
      const [a, b, c, d] = turnAfter([x, y, z, 1], body.rotation);
      const long = Math.hypot(a, b, c, d);
      body.rotation = [a / long, b / long, c / long, d / long];
    });
    contacts.forEach((contact) => solve(contact, step, false));
  }
  contacts.filter(({ bounce, hit, most }) => bounce > 0 && hit < -0.6 && most > 0).forEach(({ one, other, line, hit, bounce }) => apply(line, one, other, Math.max(0, -line.resists * (leaving(line, one, other) + bounce * hit))));
  world.touching = new Map(contacts.map((contact) => [contact.key, contact]));
  const rests = active.filter((body) => {
    if (body.held) return false;
    body.calm = Math.hypot(...body.speed) < CALM_SPEED && Math.hypot(...body.turning) < CALM_SPEED * 3 ? body.calm + seconds : 0;
    if (Math.hypot(...body.speed) > 0.3) body.stirred = true;
    if (body.calm < CALM_TIME) return false;
    const { stirred } = body;
    Object.assign(body, { asleep: true, stirred: false, lightness: 0, speed: [0, 0, 0], turning: [0, 0, 0] });
    return stirred;
  });
  return { rests: rests.map(({ id }) => id), hits: contacts.flatMap(({ one, other, hit, apart }) => (one && apart + hit * seconds < 0.004 && hit < -0.2 ? [/** @type {[string, string]} */ ([one.id, other.id])] : [])) }; // two ids
}
