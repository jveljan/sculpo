/**
 * Read the entries of a part, a group or a repeat.
 * @param {unknown} raw
 * @param {Colors} colors
 * @param {Place} place
 * @returns {Primitive[]}
 */
export function entries(raw: unknown, colors: Colors, place: Place): Primitive[];
export type Primitive = import("./shapes.js").Primitive;
export type Vec3 = import("../base/pose.js").Vec3;
export type Place = import("../base/read.js").Place;
export type Fields = import("../base/read.js").Fields;
/**
 * material = the one a surrounding group or repeat gives
 */
export type Colors = {
    materials: string[];
    material: string;
};
export type Reader = (given: Fields, colors: Colors, place: Place) => Primitive[];
