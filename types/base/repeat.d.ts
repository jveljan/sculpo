/**
 * The pose of every copy, relative to the first.
 * @param {Copies} copies
 * @returns {Pose[]}
 */
export function posesOf({ way, count, middle, along }: Copies): Pose[];
/**
 * How a repeat makes its copies.
 * @param {Fields} given
 * @param {Place} place
 * @returns {Copies}
 */
export function copiesIn(given: Fields, place: Place): Copies;
export function around(axis: Vec3, angle: number): import("../base/pose.js").Quat;
export type Vec3 = import("./pose.js").Vec3;
export type Pose = import("./pose.js").Pose;
export type Fields = import("./read.js").Fields;
export type Place = import("./read.js").Place;
/**
 * along = the axis of the ring, or one step of the line
 */
export type Copies = {
    way: "ring" | "line";
    count: number;
    middle: Vec3;
    along: Vec3;
};
