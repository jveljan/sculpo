/**
 * Distance to one placed solid, without its copies.
 * @param {Primitive} primitive
 * @returns {Distance}
 */
export function solidDistance(primitive: Primitive): Distance;
/**
 * Distance to the nearest copy of a repeated solid, or to the neighbor of that one. A solid without copies is its own nearest.
 * @param {Primitive} primitive
 * @param {boolean} second
 * @returns {Distance}
 */
export function copyDistance(primitive: Primitive, second: boolean): Distance;
export function melted(one: number, other: number, blend: number): number;
export type Primitive = import("./shapes.js").Primitive;
export type Vec3 = import("../base/pose.js").Vec3;
/**
 * negative inside
 */
export type Distance = (point: Vec3) => number;
