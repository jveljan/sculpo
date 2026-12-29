// Turns the parts of a scene into numbers for the GPU: one float texture with every solid, and a bounding box per part.
// This is what the shape module hands to the renderer. Pure, no WebGL. It is all the work a new or changed part costs; no shader is ever compiled for a scene.
import { bothSides, boxOf, extentOf, halfSize, OP_CODE, reflected, SHAPE_CODE } from './shapes.js';
import { writtenOut } from './copies.js';
import { rotate } from '../base/pose.js';

/** @typedef {import('./shapes.js').Primitive} Primitive */
/** @typedef {import('./shapes.js').Box} Box */
/** @typedef {import('./shapes.js').Extent} Extent */
/** @typedef {import('./language.js').Material} Material */
/** @typedef {import('../base/pose.js').Vec3} Vec3 */
/** @typedef {{at: Vec3, light: Vec3, power: number}} Glow a glowing solid as a lamp in part space; light = color times strength times size */
/** @typedef {{first: number, count: number, middle: Vec3, half: Vec3, glows: Glow[], grouped: boolean}} Packed one part: its rows in the texture, its box and its lamps; grouped = it has a group that cuts or paints */
/** @typedef {{texels: Float32Array<ArrayBuffer>, width: number, height: number, parts: Map<string, Packed>}} PackedScene */
/** @typedef {{primitive: Primitive, material: Material, points: number, second: boolean}} Row points = texel of the first point; second = this row is for the neighbor of the nearest copy */

export const WIDTH = 256; // texels per line; the shader reads texel i at (i & 255, i >> 8)
export const TEXELS = 8; // texels per solid
/** @type {Material} */
const PLAIN = { color: [0.5, 0.5, 0.5], rough: 0.5, metal: 0, glow: 0 };

/**
 * The three numbers the shader's distance function wants.
 * @param {Primitive} primitive
 * @param {number} points
 * @returns {number[]}
 */
function shaderSize(primitive, points) {
  const [a, b = 0, c = 0] = primitive.size;
  if (primitive.points.length) return [points, primitive.points.length, c];
  if (primitive.shape === 'box') return halfSize(primitive);
  if (primitive.shape === 'cylinder' || primitive.shape === 'capsule') return [a, b / 2, 0];
  return primitive.shape === 'cone' ? [a, b / 2, c] : [a, b, c];
}

/**
 * @param {Row} row
 * @returns {number[]} TEXELS * 4 numbers
 */
function rowTexels({ primitive, material, points, second }) {
  const { copies } = primitive;
  const half = halfSize(primitive);
  const code = SHAPE_CODE.indexOf(primitive.shape) + 16 * OP_CODE.indexOf(primitive.op) + (primitive.mirror ? 128 : 0) + (copies ? 256 : 0) + (second ? 512 : 0);
  return [
    code, primitive.blend, Math.hypot(...half), 0,
    ...shaderSize(primitive, points), Math.min(primitive.round, ...(primitive.shape === 'outline' ? [half[2]] : half)),
    ...primitive.at, 0,
    ...primitive.rotation,
    ...material.color, material.rough,
    material.metal, material.glow, 0, 0,
    ...(copies ? [...copies.along, copies.way === 'line' ? -copies.count : copies.count, ...copies.middle, 0] : [0, 0, 0, 0, 0, 0, 0, 0]),
  ];
}

/**
 * Where one solid can be seen, with room for its blend: both sides when it is mirrored.
 * @param {Primitive} primitive without copies
 * @returns {Extent[]}
 */
export const reachOf = (primitive) => bothSides(primitive).map(extentOf).map(({ low, high }) => {
  const more = primitive.blend / 4 + 0.002;
  return { low: [low[0] - more, low[1] - more, low[2] - more], high: [high[0] + more, high[1] + more, high[2] + more] };
});

/**
 * The box around a part. Cuts are not subtracted.
 * @param {Primitive[]} primitives
 * @returns {Box}
 */
export function boxAround(primitives) {
  const melts = Math.max(0, ...primitives.filter(({ op }) => op === 'close').map(({ blend }) => blend / 4));
  const { middle, half } = boxOf(primitives.filter(({ op }) => op === 'add').flatMap(writtenOut).flatMap(reachOf));
  return { middle, half: [half[0] + melts, half[1] + melts, half[2] + melts] };
}

/**
 * Mirrored solids as the shader can draw them. It folds space at x = 0 and draws the right side twice, so the solid has to be
 * on the right; one that reaches over the middle and is not the same on both sides would lose its end there and becomes two.
 * @param {Primitive[]} primitives
 * @returns {Primitive[]}
 */
export const unfolded = (primitives) => primitives.flatMap((primitive) => {
  if (!primitive.mirror) return [primitive];
  const right = primitive.at[0] < 0 ? { ...reflected(primitive) } : primitive;
  const across = extentOf(right).low[0] < 0;
  const straight = !primitive.points.length && [rotate(right.rotation, [1, 0, 0]), rotate(right.rotation, [0, 1, 0])].every((column) => column.every((side) => Math.min(Math.abs(side), Math.abs(Math.abs(side) - 1)) < 1e-6));
  return across && !straight ? bothSides(right) : [right];
});

/**
 * The glowing solids of a part, as lamps.
 * @param {Primitive[]} primitives
 * @param {Record<string, Material>} materials
 * @returns {Glow[]}
 */
const glowsOf = (primitives, materials) => primitives.filter(({ op, material }) => op === 'add' && (materials[material]?.glow ?? 0) > 0).flatMap(writtenOut).flatMap((primitive) => {
  const { color, glow } = materials[primitive.material];
  const [wide, tall, deep] = halfSize(primitive);
  const power = glow * (wide * tall * deep) ** (2 / 3);
  /** @type {Vec3} */
  const light = [color[0] * power, color[1] * power, color[2] * power];
  return (primitive.at[0] === 0 ? [primitive] : bothSides(primitive)).map(({ at }) => ({ at, light, power }));
});

/**
 * The rows of a part: one per solid, two for a repeated one.
 * @param {Primitive[]} primitives
 * @returns {{primitive: Primitive, second: boolean}[]}
 */
export const rowsOf = (primitives) => unfolded(primitives).flatMap((primitive) => (primitive.copies ? [{ primitive, second: false }, { primitive, second: true }] : [{ primitive, second: false }]));

/**
 * @param {import('./language.js').Shapes} scene the checked parts and materials
 * @returns {PackedScene}
 */
export function packScene(scene) {
  const names = Object.keys(scene.parts);
  const drawn = names.map((name) => rowsOf(scene.parts[name]));
  const all = drawn.flat();
  const firsts = drawn.map((_, index) => drawn.slice(0, index).reduce((sum, part) => sum + part.length, 0));
  const starts = all.reduce((/** @type {number[]} */ sums, { primitive }) => [...sums, sums[sums.length - 1] + primitive.points.length], [all.length * TEXELS]);
  const numbers = [
    ...all.flatMap(({ primitive, second }, index) => rowTexels({ primitive, second, points: starts[index], material: scene.materials[primitive.material] ?? PLAIN })),
    ...all.flatMap(({ primitive }) => primitive.points.flatMap(([x, y, z = 0, radius = 0]) => [x, y, z, radius])),
  ];
  const height = Math.max(1, Math.ceil(numbers.length / 4 / WIDTH));
  const texels = new Float32Array(WIDTH * height * 4);
  texels.set(numbers);
  return { texels, width: WIDTH, height, parts: new Map(names.map((name, index) => [name, { first: firsts[index], count: drawn[index].length, ...boxAround(scene.parts[name]), glows: glowsOf(scene.parts[name], scene.materials), grouped: scene.parts[name].some(({ op }) => op === 'open') }])) };
}
