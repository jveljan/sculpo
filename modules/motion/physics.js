// Rigid bodies: they fall, bounce, slide, roll, stack and knock each other over. What touches what comes from the distance field
// of the shapes: points on one body are asked how deep they are in the other. The solver takes several small steps per tick and
// keeps its pushes from tick to tick, so stacks stand still.
import { add, cross, dot, rotate, stretch, subtract, turnAfter, unit } from '../base/pose.js';

/** @typedef {import('../base/pose.js').Vec3} Vec3 */
/** @typedef {import('../base/pose.js').Quat} Quat */
/** @typedef {import('../contract.js').Body} Shape */
/**
 * One body. `at` is its center of mass; lightness = 1 / mass, 0 for what is moved by hand or stands fixed.
 * @typedef {{id: string, shape: Shape, scale: number, reach: number, at: Vec3, rotation: Quat, speed: Vec3, turning: Vec3, lightness: number, mass: number, spin: Vec3, bounce: number, grip: number, held: boolean, asleep: boolean, calm: number}} Rigid
 */
/** @typedef {{one: Rigid | null, other: Rigid, key: string, way: Vec3, fromOne: Vec3, fromOther: Vec3, apart: number, start: Vec3, push: number, rub: Vec3, most: number, hit: number, bounce: number, grip: number}} Contact one = null for the ground; way points from one to the other */
/** @typedef {{bodies: Rigid[], touching: Map<string, Contact>, gravity: number}} World */

const STEPS = 6; // small steps per tick
const MARGIN = 0.03; // how far apart things already count as nearly touching
const MOST = 6; // contacts between two bodies
const [CALM_SPEED, CALM_TIME] = [0.06, 0.35]; // slower than this for so long: it falls asleep

/**
 * @param {Quat} rotation
 * @returns {Quat}
 */
const back = ([x, y, z, w]) => [-x, -y, -z, w];

/**
 * How a push at a place turns a body.
 * @param {Rigid} body
 * @param {Vec3} twist
 * @returns {Vec3}
 */
function turnedBy(body, twist) {
  if (!body.lightness) return [0, 0, 0];
  const [x, y, z] = rotate(back(body.rotation), twist);
  return rotate(body.rotation, [x * body.lightness / body.spin[0], y * body.lightness / body.spin[1], z * body.lightness / body.spin[2]]);
}

/**
 * @param {Rigid | null} body
 * @param {Vec3} from its center
 * @returns {Vec3} speed of a point of it
 */
const speedAt = (body, from) => (body ? add(body.speed, cross(body.turning, from)) : [0, 0, 0]);

/**
 * @param {Rigid | null} body
 * @param {Vec3} from its center
 * @param {Vec3} push
 * @returns {void}
 */
function pushAt(body, from, push) {
  if (!body?.lightness) return;
  body.speed = add(body.speed, stretch(push, body.lightness));
  body.turning = add(body.turning, turnedBy(body, cross(from, push)));
}

/**
 * How much two bodies resist a push along a direction.
 * @param {Contact} contact
 * @param {Vec3} way
 * @returns {number}
 */
function resistance({ one, other, fromOne, fromOther }, way) {
  const of = (/** @type {Rigid | null} */ body, /** @type {Vec3} */ from) => (body?.lightness ? body.lightness + dot(cross(turnedBy(body, cross(from, way)), from), way) : 0);
  return 1 / Math.max(1e-9, of(one, fromOne) + of(other, fromOther));
}

/**
 * A few contacts that say as much as all of them: the deepest, then those furthest away.
 * @template {{place: Vec3, apart: number}} Touch
 * @param {Touch[]} all
 * @returns {Touch[]}
 */
function fewest(all) {
  if (all.length <= MOST) return all;
  const chosen = [all.reduce((best, one) => (one.apart < best.apart ? one : best))];
  while (chosen.length < MOST) {
    const near = (/** @type {Touch} */ one) => Math.min(...chosen.map(({ place }) => Math.hypot(...subtract(place, one.place)))) - Math.max(0, one.apart) * 2;
    chosen.push(all.reduce((best, one) => (near(one) > near(best) ? one : best)));
  }
  return chosen;
}

/**
 * Where points of one body come near another one, or near the ground.
 * @param {Rigid | null} one whose field is asked; null = the ground
 * @param {Rigid} other whose points are taken
 * @returns {{place: Vec3, way: Vec3, apart: number, index: number}[]} way = out of the field
 */
function touches(one, other) {
  const { ball, points, middle } = other.shape;
  const places = ball ? [other.at] : points.map((point) => add(other.at, rotate(other.rotation, stretch(subtract(point, middle), other.scale))));
  const radius = ball * other.scale;
  if (!one) return places.flatMap((place, index) => (place[1] - radius < MARGIN ? [{ place: /** @type {Vec3} */ ([place[0], place[1] - radius, place[2]]), way: /** @type {Vec3} */ ([0, 1, 0]), apart: place[1] - radius, index }] : [])); // three numbers each
  const turnBack = back(one.rotation);
  return places.flatMap((place, index) => {
    if (Math.hypot(...subtract(place, one.at)) > one.reach + radius + MARGIN) return [];
    const [x, y, z] = add(stretch(rotate(turnBack, subtract(place, one.at)), 1 / one.scale), one.shape.middle);
    const { away } = one.shape;
    const apart = away(x, y, z) * one.scale - radius;
    if (apart > MARGIN) return [];
    const step = 0.004;
    const way = rotate(one.rotation, unit([away(x + step, y, z) - away(x - step, y, z), away(x, y + step, z) - away(x, y - step, z), away(x, y, z + step) - away(x, y, z - step)]));
    return Math.hypot(...way) < 0.5 ? [] : [{ place: subtract(place, stretch(way, radius)), way, apart, index }];
  });
}

/**
 * All contacts between two bodies.
 * @param {World} world
 * @param {Rigid | null} one
 * @param {Rigid} other
 * @returns {Contact[]}
 */
function contactsOf({ touching }, one, other) {
  const ways = one ? [{ field: one, asked: other, sign: 1 }, { field: other, asked: one, sign: -1 }].filter(({ asked, field }) => !(field.shape.ball && !asked.shape.ball)) : [{ field: null, asked: other, sign: 1 }]; // a ball is asked by its middle
  const found = ways.flatMap(({ field, asked, sign }) => touches(field, asked).map(({ way, ...touch }) => ({ ...touch, way: stretch(way, sign), key: `${one?.id ?? ''}|${other.id}|${sign}|${touch.index}` })));
  return fewest(found).map(({ place, way, apart, key }) => {
    const before = touching.get(key);
    const [fromOne, fromOther] = [one ? subtract(place, one.at) : place, subtract(place, other.at)];
    const contact = { one, other, key, way, apart, fromOne, fromOther, start: subtract(other.at, one?.at ?? [0, 0, 0]), push: before?.push ?? 0, rub: before?.rub ?? /** @type {Vec3} */ ([0, 0, 0]), most: 0, hit: 0, bounce: Math.max(one?.bounce ?? 0, other.bounce), grip: Math.sqrt((one?.grip ?? 0.8) * other.grip) }; // three numbers
    contact.hit = dot(subtract(speedAt(other, fromOther), speedAt(one, fromOne)), way);
    return contact;
  });
}

/**
 * Push two bodies apart, and rub them, at one contact.
 * @param {Contact} contact
 * @param {number} step seconds
 * @param {boolean} soft also repair what overlaps, gently
 * @returns {void}
 */
function solve(contact, step, soft) {
  const { one, other, way, fromOne, fromOther, start, grip } = contact;
  const apart = contact.apart + dot(subtract(subtract(other.at, one?.at ?? [0, 0, 0]), start), way);
  const between = () => subtract(speedAt(other, fromOther), speedAt(one, fromOne));
  const omega = 2 * Math.PI * Math.min(30, 0.25 / step);
  const [a1, a2] = [20 + step * omega, step * omega * (20 + step * omega)];
  const repairs = soft && apart < 0;
  const wanted = apart > 0 ? apart / step : repairs ? Math.max(omega / a1 * apart, -3) : 0;
  const [firm, forget] = repairs ? [a2 / (1 + a2), 1 / (1 + a2)] : [1, 0];
  const push = Math.max(0, contact.push - resistance(contact, way) * firm * (dot(between(), way) + wanted) - forget * contact.push);
  const more = stretch(way, push - contact.push);
  contact.push = push;
  contact.most = Math.max(contact.most, push);
  pushAt(other, fromOther, more); pushAt(one, fromOne, stretch(more, -1));
  const slide = between();
  const flat = subtract(slide, stretch(way, dot(slide, way)));
  const fast = Math.hypot(...flat);
  if (fast < 1e-9) return;
  const rub = subtract(contact.rub, stretch(flat, resistance(contact, stretch(flat, 1 / fast))));
  const long = Math.hypot(...rub);
  const held = long > grip * push ? stretch(rub, grip * push / long) : rub;
  const change = subtract(held, contact.rub);
  contact.rub = held;
  pushAt(other, fromOther, change); pushAt(one, fromOne, stretch(change, -1));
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
    ...(still(other) ? [] : contactsOf(world, null, other)),
    ...bodies.slice(0, index).flatMap((one) => ((one.held && other.held) || (still(one) && still(other)) || Math.hypot(...subtract(one.at, other.at)) > one.reach + other.reach + MARGIN ? [] : contactsOf(world, one, other))),
  ]);
  contacts.forEach(({ one, other, hit, apart }) => {
    if (!one || apart > 0.012) return;
    const strong = Math.abs(hit) > 0.12 || Math.hypot(...one.speed) > 0.3 || Math.hypot(...other.speed) > 0.3;
    if (strong && one.asleep && !still(other)) wake(one, contacts);
    if (strong && other.asleep && !still(one)) wake(other, contacts);
  });
  const step = seconds / STEPS;
  const active = bodies.filter((body) => !body.asleep);
  for (let turn = 0; turn < STEPS; turn += 1) {
    active.forEach((body) => { if (body.lightness) { body.speed = add(body.speed, [0, -gravity * step, 0]); body.turning = stretch(body.turning, 1 - 0.4 * step); } });
    contacts.forEach(({ one, other, way, push, rub, fromOne, fromOther }) => { const all = add(stretch(way, push), rub); pushAt(other, fromOther, all); pushAt(one, fromOne, stretch(all, -1)); }); // what held them the last time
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
  contacts.filter(({ bounce, hit, most }) => bounce > 0 && hit < -0.6 && most > 0).forEach((contact) => {
    const { one, other, way, fromOne, fromOther, hit, bounce } = contact;
    const now = dot(subtract(speedAt(other, fromOther), speedAt(one, fromOne)), way);
    const push = Math.max(0, -resistance(contact, way) * (now + bounce * hit));
    pushAt(other, fromOther, stretch(way, push)); pushAt(one, fromOne, stretch(way, -push));
  });
  world.touching = new Map(contacts.map((contact) => [contact.key, contact]));
  const rests = active.filter((body) => {
    if (body.held) return false;
    body.calm = Math.hypot(...body.speed) < CALM_SPEED && Math.hypot(...body.turning) < CALM_SPEED * 3 ? body.calm + seconds : 0;
    if (body.calm < CALM_TIME) return false;
    Object.assign(body, { asleep: true, lightness: 0, speed: [0, 0, 0], turning: [0, 0, 0] });
    return true;
  });
  return { rests: rests.map(({ id }) => id), hits: contacts.flatMap(({ one, other, hit, apart }) => (one && apart < 0.012 && hit < -0.2 ? [/** @type {[string, string]} */ ([one.id, other.id])] : [])) }; // two ids
}
