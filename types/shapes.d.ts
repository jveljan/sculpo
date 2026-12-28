/**
 * Half the size of the box around an unrotated solid.
 * @param {Primitive} primitive
 * @returns {Vec3}
 */
export function halfSize({ shape, size: [a, b, c] }: Primitive): Vec3;
/**
 * Low and high corner of one solid in part space, without its mirror image and its copies.
 * @param {Primitive} primitive
 * @returns {Extent}
 */
export function extentOf(primitive: Primitive): Extent;
/**
 * The mirror image of a solid, at the other side of x = 0.
 * @param {Primitive} primitive
 * @returns {Primitive}
 */
export function reflected(primitive: Primitive): Primitive;
/**
 * A mirrored solid as two plain ones.
 * @param {Primitive} primitive
 * @returns {Primitive[]}
 */
export function bothSides(primitive: Primitive): Primitive[];
/**
 * Move, turn and scale a solid.
 * @param {Primitive} primitive without mirror, unless the pose keeps x = 0 in its place
 * @param {import('./pose.js').Pose} pose
 * @returns {Primitive}
 */
export function placed(primitive: Primitive, { at, rotation, scale }: import("./pose.js").Pose): Primitive;
/**
 * The box around several corners.
 * @param {Extent[]} extents
 * @returns {Box}
 */
export function boxOf(extents: Extent[]): Box;
export namespace SHAPES {
    let box: string[];
    let ball: string[];
    let cylinder: string[];
    let cone: string[];
    let capsule: string[];
    let ring: string[];
    let egg: string[];
}
export const POINT_SHAPES: string[];
export const SHAPE_CODE: string[];
/** @type {Op[]} */
export const OP_CODE: Op[];
/** @type {Primitive} */
export const PLAIN: Primitive;
export type Vec3 = import("./pose.js").Vec3;
export type Quat = import("./pose.js").Quat;
/**
 * open and close stand around a group whose cuts stay inside it
 */
export type Op = "add" | "cut" | "keep" | "paint" | "open" | "close";
/**
 * copies that the GPU makes itself; along = the axis of the ring, or one step of the line
 */
export type Copies = {
    way: "ring" | "line";
    count: number;
    middle: Vec3;
    along: Vec3;
};
/**
 * One solid of a checked part. For the shapes with points, `size` is half of the box around them and `points` are relative to its middle.
 */
export type Primitive = {
    shape: string;
    size: number[];
    points: number[][];
    round: number;
    at: Vec3;
    rotation: Quat;
    mirror: boolean;
    op: Op;
    blend: number;
    material: string;
    copies: Copies | null;
};
export type Extent = {
    low: Vec3;
    high: Vec3;
};
export type Box = {
    middle: Vec3;
    half: Vec3;
};
