// Reading unknown JSON: every reader gives a safe value back and reports what was wrong, with its place in the scene.

/** @typedef {import('./pose.js').Vec3} Vec3 */
/** @typedef {{path: string, errors: string[]}} Place */
/** @typedef {Record<string, unknown>} Fields */

/**
 * @param {unknown} value
 * @returns {Fields}
 */
export const fields = (value) => (value !== null && typeof value === 'object' && !Array.isArray(value) ? Object.fromEntries(Object.entries(value)) : {});

/**
 * @param {unknown} value
 * @returns {unknown[]}
 */
export const list = (value) => (Array.isArray(value) ? value : []);

/**
 * The place of a field inside another place.
 * @param {Place} place
 * @param {string} name such as ".size" or "[2]"
 * @returns {Place}
 */
export const inside = (place, name) => ({ path: `${place.path}${name}`, errors: place.errors });

/**
 * Report a mistake. The same mistake at the same place is told once.
 * @param {Place} place
 * @param {string} words
 * @returns {void}
 */
export function complain(place, words) {
  const error = `${place.path}: ${words}`;
  if (!place.errors.includes(error)) place.errors.push(error);
}

/**
 * Report field names the language does not know, so a typo is an error and not a silent default.
 * @param {Fields} given
 * @param {string[]} known
 * @param {Place} place
 * @returns {void}
 */
export function refuseUnknown(given, known, place) {
  Object.keys(given).filter((name) => !known.includes(name)).forEach((name) => complain(place, `unknown field "${name}" (known: ${known.join(', ')})`));
}

/**
 * A number within bounds, or the fallback when the field is absent.
 * @param {unknown} value
 * @param {number} fallback
 * @param {[number, number]} bounds
 * @param {Place} place
 * @returns {number}
 */
export function number(value, fallback, bounds, place) {
  if (value === undefined) return fallback;
  if (typeof value === 'number' && value >= bounds[0] && value <= bounds[1]) return value;
  complain(place, `expected a number from ${bounds[0]} to ${bounds[1]}, got ${JSON.stringify(value)}`);
  return fallback;
}

/**
 * Three numbers, or the fallback when the field is absent.
 * @param {unknown} value
 * @param {Vec3} fallback
 * @param {Place} place
 * @returns {Vec3}
 */
export function vector(value, fallback, place) {
  if (value === undefined) return fallback;
  const [x, y, z] = list(value);
  if (list(value).length === 3 && typeof x === 'number' && typeof y === 'number' && typeof z === 'number' && [x, y, z].every((side) => Math.abs(side) <= 10000)) return [x, y, z];
  complain(place, `expected [x, y, z], got ${JSON.stringify(value)}`);
  return fallback;
}

/**
 * A list of points with the same count of numbers each.
 * @param {unknown} value
 * @param {{wide: number, least: number, most: number, words: string}} wanted words = one point, for the error
 * @param {Place} place
 * @returns {number[][]} empty when anything is wrong
 */
export function points(value, { wide, least, most, words }, place) {
  const rows = list(value);
  const good = rows.every((row) => list(row).length === wide && list(row).every((side) => typeof side === 'number' && Math.abs(side) <= 1000));
  if (good && rows.length >= least && rows.length <= most) return rows.map((row) => list(row).map(Number));
  complain(place, `expected ${least} to ${most} points ${words}, got ${JSON.stringify(value)?.slice(0, 80)}`);
  return [];
}

/**
 * One of a few words.
 * @template {string} Word
 * @param {unknown} value
 * @param {readonly Word[]} words the first one is the default
 * @param {Place} place
 * @returns {Word}
 */
export function word(value, words, place) {
  const found = words.find((candidate) => candidate === value);
  if (value !== undefined && !found) complain(place, `expected ${words.join(' | ')}, got ${JSON.stringify(value)}`);
  return found ?? words[0];
}

/**
 * A "#rrggbb" color as linear light.
 * @param {unknown} value
 * @param {string} fallback
 * @param {Place} place
 * @returns {Vec3}
 */
export function color(value, fallback, place) {
  const valid = typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
  if (value !== undefined && !valid) complain(place, `expected "#rrggbb", got ${JSON.stringify(value)}`);
  const hex = valid ? String(value) : fallback;
  const channel = (/** @type {number} */ start) => (parseInt(hex.slice(start, start + 2), 16) / 255) ** 2.2;
  return [channel(1), channel(3), channel(5)];
}
