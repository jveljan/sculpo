/**
 * The direction from the axis of a ring to its first copy. For a solid on the axis any direction does; the shader takes the same.
 * @param {Copies} copies
 * @param {Vec3} at place of the first copy
 * @returns {Vec3}
 */
export function firstWay({ middle, along }: Copies, at: Vec3): Vec3;
/**
 * The pose of every copy, relative to the first.
 * @param {Copies} copies
 * @returns {Pose[]}
 */
export function posesOf({ way, count, middle, along }: Copies): Pose[];
/**
 * A solid with copies as single solids.
 * @param {Primitive} primitive
 * @returns {Primitive[]}
 */
export function writtenOut(primitive: Primitive): Primitive[];
/**
 * A point as the two nearest copies see it, moved to the place of the first copy.
 * @param {Copies} copies
 * @param {Vec3} at place of the first copy
 * @param {Vec3} point
 * @returns {[Vec3, Vec3]}
 */
export function nearestTwo(copies: Copies, at: Vec3, point: Vec3): [Vec3, Vec3];
export type Vec3 = import("./pose.js").Vec3;
export type Pose = import("./pose.js").Pose;
export type Copies = import("./shapes.js").Copies;
export type Primitive = import("./shapes.js").Primitive;
