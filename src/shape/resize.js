// Makes a written part larger or smaller and lifts it, without writing out its helpers. For programs that fit a part to a size.
import { fields, list } from '../base/read.js';

/** @typedef {import('../base/read.js').Fields} Fields */

const LENGTHS = ['size', 'round', 'blend', 'thick', 'wall', 'depth', 'step']; // numbers, or lists of numbers, that are lengths
const LINES = ['tube', 'turned', 'outline']; // lists of points
const PLACES = ['at', 'from', 'to'];

/**
 * @param {number} value
 * @returns {number}
 */
const neat = (value) => Math.round(value * 10000) / 10000;

/**
 * @param {unknown} value a number or a list of numbers
 * @param {number} scale
 * @returns {unknown}
 */
const longer = (value, scale) => (Array.isArray(value) ? value.map((side) => neat(Number(side) * scale)) : neat(Number(value) * scale));

/**
 * @param {unknown} raw one correct entry of a part
 * @param {{scale: number, lift: number}} change lift = upwards, in the units of the answer
 * @returns {Fields}
 */
function resizedEntry(raw, { scale, lift }) {
  const given = fields(raw);
  const between = given.from !== undefined || given.to !== undefined;
  const placed = between ? { from: given.from ?? [0, 0, 0], to: given.to ?? [0, 0, 0] } : { at: given.at ?? [0, 0, 0] };
  const inner = (/** @type {unknown} */ entries) => list(entries).map((entry) => resizedEntry(entry, { scale, lift: 0 }));
  return Object.fromEntries(Object.entries({ ...given, ...placed }).map(([name, value]) => {
    if (LENGTHS.includes(name)) return [name, longer(value, scale)];
    if (LINES.includes(name)) return [name, list(value).map((point) => longer(point, scale))];
    if (PLACES.includes(name)) return [name, list(value).map((side, axis) => neat(Number(side) * scale + (axis === 1 ? lift : 0)))];
    return [name, name === 'group' || name === 'of' ? inner(value) : value];
  }));
}

/**
 * @param {unknown[]} part a correct part as it was written
 * @param {{scale?: number, lift?: number}} change lift = upwards, after scaling
 * @returns {Fields[]}
 */
export const resized = (part, { scale = 1, lift = 0 }) => part.map((entry) => resizedEntry(entry, { scale, lift }));
