// Between the moves and physics. A thing with a body belongs to physics, except while a move leads it by the hand: then it
// pushes others, and when it is let go it keeps its speed.
import { add, rotate, stretch, subtract, turnAfter } from '../base/pose.js';
import { RATE } from '../contract.js';
import { play } from './physics.js';

/** @typedef {import('../base/pose.js').Vec3} Vec3 */
/** @typedef {import('../base/pose.js').Pose} Pose */
/** @typedef {import('./physics.js').Rigid} Rigid */
/** @typedef {import('./compile.js').Actor} Actor */
/** @typedef {{add: (actor: Actor, plan: import('./language.js').BodyPlan) => void, has: (id: string) => boolean, kick: (id: string, speed: Vec3) => void, pull: (id: string, towards: Vec3, strength: number) => void, step: (led: Set<string>, tell: (event: string) => void) => void, restless: () => boolean}} Bodies led = the things that a move holds */

const FALLEN = Math.cos(50 * Math.PI / 180); // leaning further than this it has fallen

/**
 * @param {number} gravity
 * @param {Map<string, Actor>} actors
 * @param {import('../contract.js').PartFacts[]} parts
 * @returns {Bodies}
 */
export function createBodies(gravity, actors, parts) {
  /** @type {import('./physics.js').World} */
  const world = { bodies: [], touching: new Map(), gravity };
  /** @type {Map<string, {body: Rigid, actor: Actor, up: Vec3, fixed: boolean}>} up = where its top pointed at first, as it sees it */
  const own = new Map();
  /** @type {Set<string>} */
  const told = new Set();
  const middleOf = (/** @type {Rigid} */ { shape, scale }, /** @type {Pose} */ pose) => add(pose.at, rotate(pose.rotation, stretch(shape.middle, scale)));
  const once = (/** @type {string} */ key, /** @type {() => void} */ act) => { if (!told.has(key)) { told.add(key); act(); } };
  return {
    has: (id) => own.has(id),
    restless: () => world.bodies.some(({ held, asleep }) => !held && !asleep),
    add: (actor, plan) => {
      const part = parts.find(({ name }) => name === actor.thing.part);
      if (!part) return;
      const [shape, scale] = [part.body(), actor.world.scale];
      const mass = Math.max(1e-6, shape.volume * scale ** 3 * (plan.weight || 1));
      const { rotation: [x, y, z, w] } = actor.world;
      /** @type {Rigid} */
      const body = {
        id: actor.thing.id, shape, scale, mass, lightness: 0, spin: stretch(shape.spin, scale ** 2), bounce: plan.bounce, grip: plan.grip, held: true, asleep: false, calm: 0, stirred: false,
        reach: scale * (shape.ball || Math.max(...shape.points.map((point) => Math.hypot(...subtract(point, shape.middle))))), at: [0, 0, 0], rotation: actor.world.rotation, speed: [0, 0, 0], turning: [0, 0, 0],
      };
      body.at = middleOf(body, actor.world);
      world.bodies.push(body);
      own.set(actor.thing.id, { body, actor, up: rotate([-x, -y, -z, w], [0, 1, 0]), fixed: plan.weight === 0 || actor.thing.on !== '' });
    },
    kick: (id, speed) => { const body = own.get(id)?.body; if (body) Object.assign(body, { asleep: false, calm: 0, held: false, lightness: 1 / body.mass, speed: add(body.speed, speed) }); },
    pull: (id, towards, strength) => {
      const body = own.get(id)?.body;
      if (!body || body.held) return;
      const way = subtract(towards, body.at);
      const far = Math.hypot(...way);
      if (body.asleep && far < body.reach * 2.5) return; // it is there
      Object.assign(body, { asleep: false, lightness: 1 / body.mass, speed: add(body.speed, stretch(way, 20 * strength / Math.max(far, 1) / RATE)) });
    },
    step: (led, tell) => {
      own.forEach(({ body, actor, fixed }, id) => {
        body.held = fixed || led.has(id);
        if (!body.held) { if (!body.asleep) body.lightness = 1 / body.mass; return; }
        Object.assign(body, { asleep: false, lightness: 0 });
        body.speed = stretch(subtract(middleOf(body, actor.world), body.at), RATE); // it will be exactly there after this tick
        const [x, y, z, w] = turnAfter(actor.world.rotation, [-body.rotation[0], -body.rotation[1], -body.rotation[2], body.rotation[3]]);
        body.turning = stretch([x, y, z], 2 * RATE * Math.sign(w || 1));
      });
      const { hits, rests } = play(world, 1 / RATE);
      own.forEach(({ body, actor, up }, id) => {
        if (body.held) { body.at = middleOf(body, actor.world); body.rotation = actor.world.rotation; return; }
        actor.own = { ...actor.own, rotation: body.rotation, at: subtract(body.at, rotate(body.rotation, stretch(body.shape.middle, body.scale))) };
        if (rotate(body.rotation, up)[1] < FALLEN && !body.shape.ball) once(`${id}.falls`, () => tell(`${id}.falls`));
      });
      hits.forEach(([one, other]) => once(`${one}|${other}`, () => { tell(`${one}.hits`); tell(`${other}.hits`); }));
      rests.forEach((id) => tell(`${id}.rests`));
    },
  };
}
