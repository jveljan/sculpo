// Distances in words, so nobody has to know how large things are: "touching", "close", "apart", "far", or a number.
import { complain } from './read.js';

/** @typedef {import('./read.js').Place} Place */
/** @typedef {{fixed: number, times: number}} Gap fixed units, plus this many times the size of the things */

/** @type {Record<string, number>} how much of the size of the two things */
const WORDS = { touching: 0, close: 0.25, apart: 1, far: 3 };

/**
 * @param {unknown} value
 * @param {string} fallback a word
 * @param {Place} place
 * @returns {Gap}
 */
export function gap(value, fallback, place) {
  if (typeof value === 'number' && value >= -1000 && value <= 1000) return { fixed: value, times: 0 };
  if (value !== undefined && !Object.hasOwn(WORDS, String(value))) complain(place, `expected ${Object.keys(WORDS).join(' | ')} or a number, got ${JSON.stringify(value)}`);
  return { fixed: 0, times: WORDS[String(value)] ?? WORDS[fallback] };
}

/**
 * @param {Gap} given
 * @param {number} size the size of the two things together
 * @returns {number}
 */
export const long = ({ fixed, times }, size) => fixed + times * size;
