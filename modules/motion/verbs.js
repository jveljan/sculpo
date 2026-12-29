// What things can do. A verb reads its own fields, and says for every moment what changes about a thing. It never knows about
// other verbs: the world (compile.js) tells it where things are, and calls it from its start to its end.
import { add, mix, mixVec, rotate, rotationOf, stretch, subtract, turnAfter, unit } from '../base/pose.js';
import { around } from '../base/repeat.js';
import { gap, long } from '../base/far.js';
import { complain, inside, number, points, vector, word } from '../base/read.js';

/** @typedef {import('../base/pose.js').Vec3} Vec3 */
/** @typedef {import('../base/pose.js').Quat} Quat */
/** @typedef {import('../base/read.js').Fields} Fields */
/** @typedef {import('../base/read.js').Place} Place */
/** @typedef {{at: Vec3, rotation: Quat, scale: number}} Own where a thing is, relative to what it rides on */
/** @typedef {{lift: Vec3, extra: Quat, squash: Vec3}} Over what comes on top of that for a moment, so a thing can hop while it walks */
/** @typedef {{at: Vec3, half: Vec3}} Other another thing, and half of its size */
/** @typedef {{own: Own, half: Vec3, where: (id: string) => Other}} Seen the thing at the start of a move; where = another thing now, as seen from what this one rides on */
/** @typedef {{lasts: number, body?: boolean, kick?: Vec3, pull?: {towards: string, strength: number}, at: (now: {seconds: number, share: number, where: Seen['where'], own: Own}) => Partial<Own & Over>, events?: Record<string, number | undefined>}} Going events: name -> seconds after the start; body = it is for physics: kick = a speed it gets, pull = another thing is drawn to it as long as it lasts */
/** @typedef {{needs: string[], read: (given: Fields, place: Place, ids: string[]) => ((seen: Seen) => Going)}} Verb needs = its fields besides who, do, when, for */

const GRAVITY = 9.8;
/** @type {Record<string, (share: number) => number>} */
const EASE = {
  smooth: (share) => share * share * (3 - 2 * share), linear: (share) => share,
  in: (share) => share * share, out: (share) => 1 - (1 - share) ** 2,
  back: (share) => 1 + 2.70158 * (share - 1) ** 3 + 1.70158 * (share - 1) ** 2,
};
const EASES = Object.keys(EASE);

/**
 * How much rounder or flatter: a squashed thing keeps its volume.
 * @param {number} tall 1 = as it is
 * @returns {Vec3}
 */
const squashed = (tall) => [1 / Math.sqrt(tall), tall, 1 / Math.sqrt(tall)];

/**
 * The rotation that turns the front (+z) of a thing to where it goes, level with the ground.
 * @param {Vec3} way
 * @param {Quat} fallback for no way at all
 * @returns {Quat}
 */
const towards = ([x, , z], fallback) => (Math.hypot(x, z) < 1e-5 ? fallback : around([0, 1, 0], Math.atan2(x, z)));

/**
 * From one rotation to another, the short way.
 * @param {Quat} from
 * @param {Quat} to
 * @param {number} share
 * @returns {Quat}
 */
function turnBetween(from, to, share) {
  const near = from[0] * to[0] + from[1] * to[1] + from[2] * to[2] + from[3] * to[3];
  const sign = near < 0 ? -1 : 1;
  const angle = Math.acos(Math.min(1, Math.abs(near)));
  const [one, other] = angle < 1e-4 ? [1 - share, share] : [Math.sin((1 - share) * angle) / Math.sin(angle), Math.sin(share * angle) / Math.sin(angle)];
  return [from[0] * one + to[0] * other * sign, from[1] * one + to[1] * other * sign, from[2] * one + to[2] * other * sign, from[3] * one + to[3] * other * sign];
}

/**
 * @param {Fields} given
 * @param {Place} place
 * @param {number | null} fallback null = the verb works it out
 * @returns {number | null}
 */
const lasting = (given, place, fallback) => (given.for === undefined ? fallback : number(given.for, 1, [0, 120], inside(place, '.for')));

/**
 * @param {Fields} given
 * @param {Place} place
 * @param {string} [first] the ease when none is given
 * @returns {(share: number) => number}
 */
const easing = (given, place, first = 'smooth') => EASE[given.ease === undefined ? first : word(given.ease, EASES, inside(place, '.ease'))];

/**
 * The id of another thing.
 * @param {Fields} given
 * @param {string} name of the field
 * @param {Place} place
 * @param {string[]} ids
 * @returns {string} '' when it is wrong
 */
function other(given, name, place, ids) {
  if (typeof given[name] === 'string' && ids.includes(given[name])) return given[name];
  complain(inside(place, `.${name}`), `no thing ${JSON.stringify(given[name])}`);
  return '';
}

/**
 * How fast something crosses a distance when nobody says it.
 * @param {number} far
 * @param {number} speed
 * @returns {number} seconds
 */
const secondsFor = (far, speed) => Math.max(0.4, far / speed);

/**
 * Go in a straight line and look where it goes.
 * @param {Own} own
 * @param {{to: Vec3, face: boolean, ease: (share: number) => number}} way
 * @param {number} share
 * @returns {Partial<Own & Over>}
 */
function straight(own, { to, face, ease }, share) {
  const at = mixVec(own.at, to, ease(share));
  return face ? { at, rotation: turnBetween(own.rotation, towards(subtract(to, own.at), own.rotation), EASE.smooth(Math.min(1, share * 4))) } : { at };
}

/**
 * A path through points, asked by how far along it one is.
 * @param {Vec3[]} given
 * @param {boolean} smooth
 * @returns {{long: number, at: (far: number) => Vec3}}
 */
function pathOf(given, smooth) {
  const pick = (/** @type {number} */ index) => given[Math.max(0, Math.min(given.length - 1, index))];
  const fine = !smooth ? given : [...given.slice(1).flatMap((_, index) => Array.from({ length: 24 }, (_unused, step) => {
    const [before, from, to, after] = [pick(index - 1), pick(index), pick(index + 1), pick(index + 2)];
    const t = step / 24;
    return /** @type {Vec3} */ (from.map((value, side) => 0.5 * (2 * value + (to[side] - before[side]) * t + (2 * before[side] - 5 * value + 4 * to[side] - after[side]) * t ** 2 + (3 * value - before[side] - 3 * to[side] + after[side]) * t ** 3))); // three sides
  })), given[given.length - 1]];
  const lengths = fine.slice(1).map((to, index) => Math.hypot(...subtract(to, fine[index])));
  const until = lengths.reduce((/** @type {number[]} */ sums, long) => [...sums, sums[sums.length - 1] + long], [0]);
  const long = until[until.length - 1];
  return {
    long,
    at: (far) => {
      const next = Math.max(1, until.findIndex((sum) => sum >= far));
      return far >= long ? fine[fine.length - 1] : mixVec(fine[next - 1], fine[next], (far - until[next - 1]) / (until[next] - until[next - 1] || 1));
    },
  };
}

/**
 * One jump from a place to another, with the squash and stretch of a cartoon.
 * @param {{from: Vec3, to: Vec3, height: number, share: number, soft: number}} jump soft = how much it squashes, 0..1
 * @returns {{at: Vec3, squash: Vec3}}
 */
function jumping({ from, to, height, share, soft }) {
  const [crouch, land] = [0.18, 0.84]; // share of the time on the ground before and after
  if (share < crouch) return { at: from, squash: squashed(1 - 0.35 * soft * Math.sin(share / crouch * Math.PI)) };
  if (share > land) return { at: to, squash: squashed(1 - 0.3 * soft * Math.sin((share - land) / (1 - land) * Math.PI)) };
  const air = (share - crouch) / (land - crouch);
  const at = mixVec(from, to, air);
  return { at: [at[0], at[1] + height * 4 * air * (1 - air), at[2]], squash: squashed(1 + 0.22 * soft * Math.abs(1 - 2 * air)) };
}

/**
 * A speed in words, or in units per second.
 * @param {unknown} value
 * @param {Place} place
 * @returns {number}
 */
const pace = (value, place) => (typeof value === 'number' ? number(value, 4, [0, 100], place) : PACES[word(value, Object.keys(PACES), place)]);

/** @type {Record<string, number>} */
const PACES = { normal: 4, slow: 1.5, fast: 9 };

/** @type {Record<string, Verb>} */
export const VERBS = {
  moveTo: {
    needs: ['to', 'ease', 'face'],
    read: (given, place) => {
      const [to, lasts, ease] = [vector(given.to, [0, 0, 0], inside(place, '.to')), lasting(given, place, null), easing(given, place)];
      if (given.to === undefined) complain(inside(place, '.to'), 'needs a place [x, y, z]');
      return ({ own }) => {
        const seconds = lasts ?? secondsFor(Math.hypot(...subtract(to, own.at)), 2);
        return { lasts: seconds, events: { arrives: seconds }, at: ({ share }) => straight(own, { to, face: given.face !== false, ease }, share) };
      };
    },
  },
  moveNear: {
    needs: ['target', 'gap', 'attraction', 'face'],
    read: (given, place, ids) => {
      const [target, space, pull, lasts] = [other(given, 'target', place, ids), gap(given.gap, 'touching', inside(place, '.gap')), number(given.attraction, 0.5, [0.05, 1], inside(place, '.attraction')), lasting(given, place, null)];
      return ({ own, half, where }) => {
        const stop = (/** @type {{at: Vec3, half: Vec3}} */ goal) => {
          const way = unit([own.at[0] - goal.at[0], 0, own.at[2] - goal.at[2]]);
          const touch = Math.hypot(way[0] * goal.half[0], way[2] * goal.half[2]) + (given.face === false ? Math.hypot(way[0] * half[0], way[2] * half[2]) : half[2]);
          const reach = touch + long(space, touch);
          return /** @type {Vec3} */ ([goal.at[0] + way[0] * reach, own.at[1], goal.at[2] + way[2] * reach]); // three numbers
        };
        const far = Math.hypot(...subtract(stop(where(target)), own.at));
        const seconds = lasts ?? Math.max(0.5, Math.sqrt(2 * far / (0.4 + 5 * pull ** 2))); // pulled from rest: faster and faster, like something falling
        const ease = (/** @type {number} */ share) => mix(EASE.smooth(share), share ** 2.2, pull);
        return { lasts: seconds, events: { arrives: seconds }, at: ({ share, where: now }) => straight(own, { to: stop(now(target)), face: given.face !== false, ease }, share) };
      };
    },
  },
  moveAway: {
    needs: ['target', 'gap', 'ease', 'face'],
    read: (given, place, ids) => {
      const [target, space, lasts, ease] = [other(given, 'target', place, ids), gap(given.gap, 'far', inside(place, '.gap')), lasting(given, place, null), easing(given, place)];
      return ({ own, half, where }) => {
        const goal = where(target);
        const out = /** @type {Vec3} */ ([own.at[0] - goal.at[0], 0, own.at[2] - goal.at[2]]); // three numbers
        const way = Math.hypot(...out) < 1e-5 ? rotate(own.rotation, [0, 0, 1]) : unit(out);
        const touch = Math.hypot(way[0] * goal.half[0], way[2] * goal.half[2]) + half[2];
        const reach = touch + long(space, touch);
        /** @type {Vec3} */
        const to = [goal.at[0] + way[0] * reach, own.at[1], goal.at[2] + way[2] * reach];
        const seconds = lasts ?? secondsFor(Math.hypot(...subtract(to, own.at)), 2);
        return { lasts: seconds, events: { arrives: seconds }, at: ({ share }) => straight(own, { to, face: given.face !== false, ease }, share) };
      };
    },
  },
  circle: {
    needs: ['target', 'turns', 'gap', 'face'],
    read: (given, place, ids) => {
      const [target, turns, space, lasts] = [other(given, 'target', place, ids), number(given.turns, 1, [-1000, 1000], inside(place, '.turns')), given.gap === undefined ? null : gap(given.gap, 'close', inside(place, '.gap')), lasting(given, place, null)];
      return ({ own, half, where }) => {
        const goal = where(target);
        const [x, z] = [own.at[0] - goal.at[0], own.at[2] - goal.at[2]];
        const [from, start] = [Math.hypot(x, z), Math.atan2(x, z)];
        const touch = Math.max(goal.half[0], goal.half[2]) + half[0];
        const to = space ? touch + long(space, touch) : from;
        const seconds = lasts ?? secondsFor(Math.abs(turns) * 2 * Math.PI * to, 2);
        return {
          lasts: seconds, events: { arrives: seconds },
          at: ({ share, where: now, own: here }) => {
            const [middle, angle, wide] = [now(target).at, start + turns * 2 * Math.PI * share, mix(from, to, EASE.smooth(Math.min(1, share * 4)))];
            const way = around([0, 1, 0], angle + Math.sign(turns) * Math.PI / 2);
            return { at: [middle[0] + Math.sin(angle) * wide, here.at[1], middle[2] + Math.cos(angle) * wide], ...(given.face === false ? {} : { rotation: turnBetween(here.rotation, way, 0.2) }) };
          },
        };
      };
    },
  },
  follow: {
    needs: ['target', 'gap', 'face'],
    read: (given, place, ids) => {
      const [target, space, lasts] = [other(given, 'target', place, ids), gap(given.gap, 'close', inside(place, '.gap')), lasting(given, place, Infinity)];
      return ({ half }) => ({
        lasts: lasts ?? Infinity,
        at: ({ where, own }) => {
          const goal = where(target);
          const touch = half[2] + goal.half[2];
          const way = /** @type {Vec3} */ ([goal.at[0] - own.at[0], 0, goal.at[2] - own.at[2]]); // three numbers
          const far = Math.hypot(...way) - touch - long(space, touch);
          const step = Math.max(0, far) * 0.06; // the further behind, the faster
          const rotation = given.face === false ? own.rotation : turnBetween(own.rotation, towards(way, own.rotation), 0.12);
          return { at: add(own.at, stretch(unit(way), step)), rotation };
        },
      });
    },
  },
  along: {
    needs: ['path', 'smooth', 'face', 'ease'],
    read: (given, place) => {
      const path = points(given.path, { wide: 3, least: 1, most: 40, words: '[x, y, z]' }, inside(place, '.path')).map(([x, y, z]) => /** @type {Vec3} */ ([x, y, z])); // three numbers
      const [lasts, ease] = [lasting(given, place, null), easing(given, place)];
      return ({ own }) => {
        const line = pathOf([own.at, ...path], given.smooth !== false);
        const seconds = lasts ?? secondsFor(line.long, 2);
        return {
          lasts: seconds, events: { arrives: seconds },
          at: ({ share, own: now }) => {
            const far = ease(share) * line.long;
            const ahead = subtract(line.at(Math.min(line.long, far + 0.15)), line.at(Math.max(0, Math.min(line.long, far + 0.15) - 0.3)));
            return given.face === false ? { at: line.at(far) } : { at: line.at(far), rotation: turnBetween(now.rotation, towards(ahead, now.rotation), 0.2) };
          },
        };
      };
    },
  },
  hop: {
    needs: ['height', 'times', 'to', 'target', 'squash'],
    read: (given, place, ids) => {
      const target = given.target === undefined ? '' : other(given, 'target', place, ids);
      const [height, times, soft] = [number(given.height, 0.6, [0.01, 100], inside(place, '.height')), Math.round(number(given.times, 1, [1, 50], inside(place, '.times'))), number(given.squash, 1, [0, 1], inside(place, '.squash'))];
      const [fixed, lasts] = [given.to === undefined ? null : vector(given.to, [0, 0, 0], inside(place, '.to')), lasting(given, place, null)];
      const one = 2 * Math.sqrt(2 * height / GRAVITY) / 0.66; // the time in the air is what gravity says
      return ({ own, where }) => {
        const top = target ? where(target) : null; // onto the other thing
        const goal = top ? /** @type {Vec3} */ ([top.at[0], top.at[1] + 2 * top.half[1], top.at[2]]) : fixed; // three numbers
        const [to, seconds] = [goal ?? own.at, lasts ?? one * times];
        if (!goal) {
          return { lasts: seconds, events: { lands: seconds * (1 - 0.16 / times) }, at: ({ share }) => { const { at, squash } = jumping({ from: [0, 0, 0], to: [0, 0, 0], height, share: share >= 1 ? 1 : share * times % 1, soft }); return { lift: at, squash }; } };
        }
        const turned = towards(subtract(goal, own.at), own.rotation);
        return {
          lasts: seconds, events: { lands: seconds * (1 - 0.16 / times), arrives: seconds },
          at: ({ share }) => {
            const [index, part] = [Math.min(times - 1, Math.floor(share * times)), share * times - Math.min(times - 1, Math.floor(share * times))];
            return { ...jumping({ from: mixVec(own.at, to, index / times), to: mixVec(own.at, to, (index + 1) / times), height, share: part, soft }), rotation: turnBetween(own.rotation, turned, Math.min(1, share * times * 3)) };
          },
        };
      };
    },
  },
  throw: {
    needs: ['to', 'target', 'height', 'turns'],
    read: (given, place, ids) => {
      const target = given.target === undefined ? '' : other(given, 'target', place, ids);
      if ((given.target === undefined) === (given.to === undefined)) complain(place, 'needs to: [x, y, z] or target: "id"');
      const [goal, height, turns, lasts] = [vector(given.to, [0, 0, 0], inside(place, '.to')), number(given.height, 1.5, [0, 100], inside(place, '.height')), number(given.turns, 1, [-20, 20], inside(place, '.turns')), lasting(given, place, null)];
      return ({ own, where }) => {
        const end = target ? where(target).at : goal;
        const top = Math.max(own.at[1], end[1]) + height;
        const [rise, fall] = [Math.sqrt(2 * (top - own.at[1]) / GRAVITY), Math.sqrt(2 * (top - end[1]) / GRAVITY)];
        const seconds = lasts ?? Math.max(0.2, rise + fall);
        const axis = unit([end[2] - own.at[2], 0, own.at[0] - end[0]]);
        return {
          lasts: seconds, events: { lands: seconds, arrives: seconds },
          at: ({ share }) => {
            const now = share * (rise + fall) - rise;
            const [x, , z] = mixVec(own.at, end, share);
            return { at: [x, top - GRAVITY / 2 * now * now, z], rotation: turnAfter(around(Math.hypot(...axis) > 0.5 ? axis : [1, 0, 0], turns * 2 * Math.PI * share), own.rotation) };
          },
        };
      };
    },
  },
  drop: {
    needs: ['bounce', 'to', 'squash'],
    read: (given, place) => {
      const [bounce, floor, soft] = [number(given.bounce, 0.45, [0, 0.9], inside(place, '.bounce')), number(given.to, 0, [-1000, 1000], inside(place, '.to')), number(given.squash, 0.6, [0, 1], inside(place, '.squash'))];
      return ({ own }) => {
        const first = Math.sqrt(2 * Math.max(0, own.at[1] - floor) / GRAVITY);
        /** @type {{start: number, speed: number, lasts: number}[]} */
        const arcs = [];
        for (let [start, speed] = [first, first * GRAVITY * bounce]; speed > 0.35 && arcs.length < 20; speed *= bounce) {
          arcs.push({ start, speed, lasts: 2 * speed / GRAVITY });
          start += 2 * speed / GRAVITY;
        }
        const end = arcs.reduce((_, arc) => arc.start + arc.lasts, first);
        const hits = [{ start: first, speed: first * GRAVITY }, ...arcs.map(({ start, lasts, speed }) => ({ start: start + lasts, speed }))];
        return {
          lasts: end + 0.2, events: { lands: first, rests: end },
          at: ({ seconds }) => {
            const arc = arcs.find(({ start, lasts }) => seconds >= start && seconds < start + lasts);
            const since = arc ? seconds - arc.start : 0;
            const high = seconds < first ? own.at[1] - GRAVITY / 2 * seconds ** 2 : floor + (arc ? arc.speed * since - GRAVITY / 2 * since ** 2 : 0);
            const flat = hits.reduce((sum, hit) => { const near = Math.abs(seconds - hit.start) / 0.12; return near < 1 ? Math.max(sum, (1 - near) * Math.min(1, hit.speed / 6)) : sum; }, 0);
            return { at: [own.at[0], high, own.at[2]], squash: squashed(1 - 0.4 * soft * flat) };
          },
        };
      };
    },
  },
  turnTo: {
    needs: ['turn', 'target', 'ease'],
    read: (given, place, ids) => {
      const target = given.target === undefined ? '' : other(given, 'target', place, ids);
      if ((given.target === undefined) === (given.turn === undefined)) complain(place, 'needs turn: [x, y, z] in degrees, or target: "id" to look at');
      const [turn, lasts, ease] = [rotationOf(vector(given.turn, [0, 0, 0], inside(place, '.turn'))), lasting(given, place, 0.6) ?? 0.6, easing(given, place)];
      return ({ own, where }) => {
        const goal = target ? towards(subtract(where(target).at, own.at), own.rotation) : turn;
        return { lasts, at: ({ share }) => ({ rotation: turnBetween(own.rotation, goal, ease(share)) }) };
      };
    },
  },
  spin: {
    needs: ['around', 'turns', 'speed', 'ease'],
    read: (given, place) => {
      const axis = word(given.around, /** @type {const} */ (['y', 'x', 'z']), inside(place, '.around'));
      const endless = given.for === undefined && given.turns === undefined;
      const [turns, speed] = [number(given.turns, 1, [-1000, 1000], inside(place, '.turns')), number(given.speed, 0.5, [-50, 50], inside(place, '.speed'))];
      const lasts = endless ? Infinity : lasting(given, place, Math.abs(turns / speed)) ?? 1;
      const ease = easing(given, place, 'linear');
      const whole = given.turns === undefined ? speed * lasts : turns;
      /** @type {Vec3} */
      const way = [Number(axis === 'x'), Number(axis === 'y'), Number(axis === 'z')];
      return () => ({ lasts, at: ({ seconds, share }) => ({ extra: around(way, 2 * Math.PI * (endless ? speed * seconds : whole * ease(share))) }) });
    },
  },
  swing: {
    needs: ['around', 'degrees', 'every', 'start'],
    read: (given, place) => {
      const axis = word(given.around, /** @type {const} */ (['x', 'y', 'z']), inside(place, '.around'));
      const [degrees, every, start, lasts] = [number(given.degrees, 25, [-180, 180], inside(place, '.degrees')), number(given.every, 1, [0.05, 60], inside(place, '.every')), number(given.start, 0, [0, 1], inside(place, '.start')), lasting(given, place, Infinity) ?? Infinity];
      /** @type {Vec3} */
      const way = [Number(axis === 'x'), Number(axis === 'y'), Number(axis === 'z')];
      return () => ({
        lasts,
        at: ({ seconds }) => {
          const calm = Math.min(1, seconds / (every * 0.25), (lasts - seconds) / (every * 0.25)); // starts and ends at rest
          return { extra: around(way, degrees * Math.PI / 180 * calm * Math.sin(2 * Math.PI * (seconds / every + start))) };
        },
      });
    },
  },
  bob: {
    needs: ['height', 'every', 'start'],
    read: (given, place) => {
      const [height, every, start, lasts] = [number(given.height, 0.1, [-100, 100], inside(place, '.height')), number(given.every, 1.5, [0.05, 60], inside(place, '.every')), number(given.start, 0, [0, 1], inside(place, '.start')), lasting(given, place, Infinity) ?? Infinity];
      return () => ({ lasts, at: ({ seconds }) => ({ lift: [0, height * Math.min(1, (lasts - seconds) / (every * 0.25)) * (0.5 - 0.5 * Math.cos(2 * Math.PI * (seconds / every + start))), 0] }) });
    },
  },
  shake: {
    needs: ['amount'],
    read: (given, place) => {
      const [amount, lasts] = [number(given.amount, 0.05, [0, 10], inside(place, '.amount')), lasting(given, place, 0.6) ?? 0.6];
      return () => ({ lasts, at: ({ seconds, share }) => ({ lift: stretch([Math.sin(seconds * 71), 0, Math.sin(seconds * 53)], amount * (1 - share)) }) });
    },
  },
  grow: {
    needs: ['to', 'ease'],
    read: (given, place) => {
      const [to, lasts, ease] = [number(given.to, 1, [0.001, 1000], inside(place, '.to')), lasting(given, place, 0.6) ?? 0.6, easing(given, place, 'back')];
      return ({ own }) => ({ lasts, at: ({ share }) => ({ scale: Math.max(0.001, mix(own.scale, to, ease(share))) }) });
    },
  },
  squash: {
    needs: ['amount', 'times'],
    read: (given, place) => {
      const [amount, times, lasts] = [number(given.amount, 0.3, [-1, 0.8], inside(place, '.amount')), number(given.times, 1, [1, 50], inside(place, '.times')), lasting(given, place, null)];
      return () => ({ lasts: lasts ?? 0.4 * times, at: ({ share }) => ({ squash: squashed(1 - amount * Math.sin(share * times * Math.PI) ** 2) }) });
    },
  },
  topple: {
    needs: ['from', 'way'],
    read: (given, place, ids) => {
      const from = given.from === undefined ? '' : other(given, 'from', place, ids);
      const [way, lasts] = [vector(given.way, [0, 0, 1], inside(place, '.way')), lasting(given, place, null)];
      return ({ own, half, where }) => {
        const push = from ? subtract(own.at, where(from).at) : way;
        const flat = unit([push[0], 0, push[2]]);
        const seconds = lasts ?? Math.max(0.4, 1.1 * Math.sqrt(2 * half[1] / GRAVITY) * 1.6);
        const reach = Math.abs(flat[0]) * half[0] + Math.abs(flat[2]) * half[2];
        const edge = add(own.at, stretch(flat, reach)); // it falls over the edge of its foot
        return {
          lasts: seconds, events: { lands: seconds * 0.8 },
          at: ({ share }) => {
            const fallen = share < 0.8 ? (share / 0.8) ** 2.4 : 1 - 0.06 * Math.sin((share - 0.8) / 0.2 * Math.PI);
            const turn = around([flat[2], 0, -flat[0]], fallen * Math.PI / 2);
            return { at: add(edge, rotate(turn, subtract(own.at, edge))), rotation: turnAfter(turn, own.rotation) };
          },
        };
      };
    },
  },
  push: {
    needs: ['way', 'target', 'speed', 'up'],
    read: (given, place, ids) => {
      const target = given.target === undefined ? '' : other(given, 'target', place, ids);
      if ((given.target === undefined) === (given.way === undefined)) complain(place, 'needs target: "id" to push it towards, or way: [x, y, z]');
      const [way, speed, up] = [vector(given.way, [0, 0, 1], inside(place, '.way')), pace(given.speed, inside(place, '.speed')), number(given.up, 0, [-100, 100], inside(place, '.up'))];
      return ({ own, where }) => {
        const flat = target ? subtract(where(target).at, own.at) : way;
        return { lasts: 0, body: true, kick: add(stretch(unit(target ? [flat[0], 0, flat[2]] : flat), speed), [0, up, 0]), at: () => ({}) };
      };
    },
  },
  attract: {
    needs: ['target', 'strength'],
    read: (given, place, ids) => {
      const [towards, strength, lasts] = [other(given, 'target', place, ids), number(given.strength, 1, [-100, 100], inside(place, '.strength')), lasting(given, place, Infinity) ?? Infinity];
      return () => ({ lasts, body: true, pull: { towards, strength }, at: () => ({}) });
    },
  },
};
