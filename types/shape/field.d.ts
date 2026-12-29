/**
 * @param {Primitive[]} primitives
 * @returns {Distance} distance to the part, negative inside
 */
export function fieldOf(primitives: Primitive[]): Distance;
/**
 * Whether the two nearest copies are enough for this solid. Copies that reach over each other or lie off their own line can
 * need more; then they are written out one by one. Blends are left out: copies melt with their nearest neighbor only.
 * @param {Primitive} primitive with copies
 * @returns {boolean}
 */
export function foldsWell(primitive: Primitive): boolean;
/**
 * The box around what is really left of a part. boxAround() is fast but counts what a cut takes away: a hill that is cut off
 * at the ground would seem to reach below it.
 * @param {Primitive[]} primitives
 * @returns {Box}
 */
export function solidBox(primitives: Primitive[]): Box;
export type Primitive = import("./shapes.js").Primitive;
export type Extent = import("./shapes.js").Extent;
export type Box = import("./shapes.js").Box;
export type Vec3 = import("../base/pose.js").Vec3;
export type Distance = import("./distance.js").Distance;
/**
 * held = the distance outside of an open group
 */
export type Walk = {
    distance: number;
    held: number;
};
