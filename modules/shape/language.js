// The language of shapes: "materials" and "parts". They say what a thing is, never where it is.
import { color, complain, fields, inside, number, refuseUnknown } from '../base/read.js';
import { entries } from './part.js';

/** @typedef {import('../base/pose.js').Vec3} Vec3 */
/** @typedef {import('../base/read.js').Place} Place */
/** @typedef {import('./shapes.js').Primitive} Primitive */
/** @typedef {{color: Vec3, rough: number, metal: number, glow: number}} Material color is linear light, 0..1 */
/** @typedef {{materials: Record<string, Material>, parts: Record<string, Primitive[]>}} Shapes */

export const LIMITS = { solids: 64, parts: 64 };

/**
 * @param {unknown} raw
 * @param {Place} place
 * @returns {Material}
 */
function material(raw, place) {
  const given = fields(raw);
  refuseUnknown(given, ['color', 'rough', 'metal', 'glow'], place);
  return {
    color: color(given.color, '#b8b8b8', inside(place, '.color')), rough: number(given.rough, 0.5, [0, 1], inside(place, '.rough')),
    metal: number(given.metal, 0, [0, 1], inside(place, '.metal')), glow: number(given.glow, 0, [0, 20], inside(place, '.glow')),
  };
}

/**
 * One part, as the solids the GPU draws.
 * @param {unknown} raw
 * @param {string[]} materials
 * @param {Place} place
 * @returns {Primitive[]}
 */
function part(raw, materials, place) {
  const solids = entries(raw, { materials, material: '' }, place);
  if (solids.length > LIMITS.solids) complain(place, `at most ${LIMITS.solids} solids, has ${solids.length}${Array.isArray(raw) && raw.length < solids.length ? ' (copies that overlap in a repeat count one by one)' : ''}`);
  return solids.length > LIMITS.solids ? solids.slice(0, LIMITS.solids).filter(({ op }) => op !== 'open' && op !== 'close') : solids;
}

/**
 * @param {unknown} raw
 * @param {Place} place
 * @returns {Record<string, Material>}
 */
const readMaterials = (raw, place) => Object.fromEntries(Object.entries(fields(raw)).map(([name, value]) => [name, material(value, inside(place, `.${name}`))]));

/**
 * @param {unknown} raw
 * @param {string[]} materials
 * @param {Place} place
 * @returns {Record<string, Primitive[]>}
 */
const readParts = (raw, materials, place) => Object.fromEntries(Object.entries(fields(raw)).slice(0, LIMITS.parts).map(([name, value]) => [name, part(value, materials, inside(place, `.${name}`))]));

/**
 * Check the "shape" section of a scene.
 * @param {unknown} raw
 * @param {Place} place
 * @returns {Shapes}
 */
export function checkShape(raw, place) {
  const given = fields(raw);
  refuseUnknown(given, ['materials', 'parts'], place);
  if (Object.keys(fields(given.parts)).length > LIMITS.parts) complain(inside(place, '.parts'), `at most ${LIMITS.parts}`);
  const materials = readMaterials(given.materials, inside(place, '.materials'));
  return { materials, parts: readParts(given.parts, Object.keys(materials), inside(place, '.parts')) };
}
