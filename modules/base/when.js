// Seconds in the words of a scene: a number, or the name of something that happens, such as "lemon.arrives" or "lemon.arrives + 0.5".
import { complain } from './read.js';

/** @typedef {import('./read.js').Place} Place */
/** @typedef {{event: string, after: number}} When event = '' for a second on the clock */

export const SECONDS = 180; // a scene is never longer

/**
 * @param {unknown} value
 * @param {Place} place
 * @returns {When}
 */
export function when(value, place) {
  if (typeof value === 'number' && value >= 0 && value <= SECONDS) return { event: '', after: value };
  const found = typeof value === 'string' ? /^\s*(\S.*?\.[a-z]+(?: \d+)?)\s*(?:([+-])\s*(\d+(?:\.\d+)?))?\s*$/.exec(value) : null;
  if (found) return { event: found[1], after: found[3] ? Number(`${found[2]}${found[3]}`) : 0 };
  complain(place, `expected a second from 0 to ${SECONDS}, or an event such as "ball.arrives" or "ball.arrives + 0.5", got ${JSON.stringify(value)}`);
  return { event: '', after: 0 };
}
