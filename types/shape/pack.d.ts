/**
 * The box around a part. Cuts are not subtracted.
 * @param {Primitive[]} primitives
 * @returns {Box}
 */
export function boxAround(primitives: Primitive[]): Box;
/**
 * @param {import('./language.js').Shapes} scene the checked parts and materials
 * @returns {PackedScene}
 */
export function packScene(scene: import("./language.js").Shapes): PackedScene;
/** @typedef {import('./shapes.js').Primitive} Primitive */
/** @typedef {import('./shapes.js').Box} Box */
/** @typedef {import('./shapes.js').Extent} Extent */
/** @typedef {import('./language.js').Material} Material */
/** @typedef {import('../base/pose.js').Vec3} Vec3 */
/** @typedef {{at: Vec3, light: Vec3, power: number}} Glow a glowing solid as a lamp in part space; light = color times strength times size */
/** @typedef {{first: number, count: number, middle: Vec3, half: Vec3, glows: Glow[], grouped: boolean}} Packed one part: its rows in the texture, its box and its lamps; grouped = it has a group that cuts or paints */
/** @typedef {{texels: Float32Array<ArrayBuffer>, width: number, height: number, parts: Map<string, Packed>}} PackedScene */
/** @typedef {{primitive: Primitive, material: Material, points: number, second: boolean}} Row points = texel of the first point; second = this row is for the neighbor of the nearest copy */
export const WIDTH: 256;
export const TEXELS: 8;
export function reachOf(primitive: Primitive): Extent[];
export function unfolded(primitives: Primitive[]): Primitive[];
export function rowsOf(primitives: Primitive[]): {
    primitive: Primitive;
    second: boolean;
}[];
export type Primitive = import("./shapes.js").Primitive;
export type Box = import("./shapes.js").Box;
export type Extent = import("./shapes.js").Extent;
export type Material = import("./language.js").Material;
export type Vec3 = import("../base/pose.js").Vec3;
/**
 * a glowing solid as a lamp in part space; light = color times strength times size
 */
export type Glow = {
    at: Vec3;
    light: Vec3;
    power: number;
};
/**
 * one part: its rows in the texture, its box and its lamps; grouped = it has a group that cuts or paints
 */
export type Packed = {
    first: number;
    count: number;
    middle: Vec3;
    half: Vec3;
    glows: Glow[];
    grouped: boolean;
};
export type PackedScene = {
    texels: Float32Array<ArrayBuffer>;
    width: number;
    height: number;
    parts: Map<string, Packed>;
};
/**
 * points = texel of the first point; second = this row is for the neighbor of the nearest copy
 */
export type Row = {
    primitive: Primitive;
    material: Material;
    points: number;
    second: boolean;
};
