/**
 * Measure a correct scene and name what is probably a mistake: pieces that touch nothing, things in the ground or just above
 * it, things that move sideways, a camera too far away. Parts alone can be measured too.
 * @param {unknown} raw parsed JSON
 * @returns {string[]} warnings, at most 8; empty for a scene with errors
 */
export function reviewScene(raw: unknown): string[];
export type Vec3 = import("./base/pose.js").Vec3;
export type Primitive = import("./shape/shapes.js").Primitive;
export type Box = import("./shape/shapes.js").Box;
export type Scene = import("./scene.js").Scene;
export type Filled = import("./extent.js").Filled;
/**
 * one solid of a part; entry = its place in the written list
 */
export type Piece = {
    entry: number;
    primitive: Primitive;
    low: Vec3;
    high: Vec3;
    away: import("./shape/distance.js").Distance;
};
/**
 * what one review may still spend on measuring gaps, in points of solids
 */
export type Purse = {
    left: number;
};
/**
 * one moment, and the same things a little later
 */
export type Look = {
    second: number;
    filled: Filled[];
    soon: Filled[];
};
