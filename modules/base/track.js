// Tracks: numbers written down RATE times a second. Reading one between two rows mixes them, so any second can be asked for.
import { RATE, TRACK } from '../contract.js';

/** @typedef {import('./pose.js').Vec3} Vec3 */
/** @typedef {import('./pose.js').Quat} Quat */
/** @typedef {{at: Vec3, rotation: Quat, scale: Vec3}} Place */

/**
 * The numbers of a track at a second. Before the start and after the end it stands still.
 * @param {Float32Array} rows
 * @param {number} wide numbers in a row
 * @param {number} second
 * @returns {number[]}
 */
export function rowAt(rows, wide, second) {
  const last = rows.length / wide - 1;
  const exact = Math.max(0, Math.min(last, second * RATE));
  const row = Math.min(Math.floor(exact), Math.max(0, last - 1));
  const share = exact - row;
  return Array.from({ length: wide }, (_, index) => {
    const from = rows[row * wide + index];
    return share > 0 ? from + (rows[(row + 1) * wide + index] - from) * share : from;
  });
}

/**
 * Where a thing is at a second.
 * @param {Float32Array} rows of a thing
 * @param {number} second
 * @returns {Place}
 */
export function placeAt(rows, second) {
  const [x, y, z, a, b, c, d, wide, tall, deep] = rowAt(rows, TRACK, second);
  const long = Math.hypot(a, b, c, d) || 1;
  return { at: [x, y, z], rotation: [a / long, b / long, c / long, d / long], scale: [wide, tall, deep] };
}

/**
 * One row is enough for something that never changes.
 * @param {Float32Array<ArrayBuffer>} rows
 * @param {number} wide
 * @returns {Float32Array<ArrayBuffer>}
 */
export function shortest(rows, wide) {
  const same = rows.every((value, index) => Math.abs(value - rows[index % wide]) < 1e-6);
  return same ? rows.slice(0, wide) : rows;
}
