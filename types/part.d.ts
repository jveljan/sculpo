/**
 * How a repeat makes its copies.
 * @param {Fields} given
 * @param {Place} place
 * @returns {import('./shapes.js').Copies}
 */
export function copiesIn(given: Fields, place: Place): import("./shapes.js").Copies;
/**
 * Read the entries of a part, a group or a repeat.
 * @param {unknown} raw
 * @param {Colors} colors
 * @param {Place} place
 * @returns {Primitive[]}
 */
export function entries(raw: unknown, colors: Colors, place: Place): Primitive[];
export type Primitive = import("./shapes.js").Primitive;
export type Vec3 = import("./pose.js").Vec3;
export type Place = import("./read.js").Place;
export type Fields = import("./read.js").Fields;
/**
 * material = the one a surrounding group or repeat gives
 */
export type Colors = {
    materials: string[];
    material: string;
};
export type Reader = (given: Fields, colors: Colors, place: Place) => Primitive[];
