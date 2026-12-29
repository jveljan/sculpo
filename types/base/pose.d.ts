/**
 * Rotation from degrees around x, then y, then z.
 * @param {Vec3} degrees
 * @returns {Quat}
 */
export function rotationOf(degrees: Vec3): Quat;
/**
 * Degrees around x, then y, then z for a rotation: the opposite of rotationOf().
 * @param {Quat} rotation
 * @returns {Vec3}
 */
export function turnOf([x, y, z, w]: Quat): Vec3;
/**
 * The rotation that turns "up" to a direction.
 * @param {Vec3} way of length 1
 * @returns {Quat}
 */
export function rotationTo([x, y, z]: Vec3): Quat;
/**
 * Rotate a vector.
 * @param {Quat} rotation
 * @param {Vec3} vector
 * @returns {Vec3}
 */
export function rotate(rotation: Quat, vector: Vec3): Vec3;
/** @type {Pose} */
export const REST: Pose;
export function add(a: Vec3, b: Vec3): Vec3;
export function subtract(a: Vec3, b: Vec3): Vec3;
export function stretch(a: Vec3, factor: number): Vec3;
export function dot(a: Vec3, b: Vec3): number;
export function cross(a: Vec3, b: Vec3): Vec3;
export function unit(a: Vec3): Vec3;
export function mix(from: number, to: number, share: number): number;
export function mixVec(from: Vec3, to: Vec3, share: number): Vec3;
export function turnAfter(a: Quat, b: Quat): Quat;
export function within(parent: Pose, child: Pose): Pose;
export function direction(orbit: number, tilt: number): Vec3;
export function aroundPoints(points: Vec3[]): {
    low: Vec3;
    high: Vec3;
};
export function spread(from: number, to: number, count: number): number[];
export type Vec3 = [number, number, number];
/**
 * x, y, z, w
 */
export type Quat = [number, number, number, number];
export type Pose = {
    at: Vec3;
    rotation: Quat;
    scale: number;
};
