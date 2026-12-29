/**
 * The boxes around the parts. A part with cuts is measured exactly while the effort lasts; after that cuts are not subtracted.
 * @param {Record<string, Primitive[]>} parts
 * @returns {Map<string, Box>}
 */
export function boxesOf(parts: Record<string, Primitive[]>): Map<string, Box>;
/**
 * Where every visible thing is at one second, with the room it takes.
 * @param {Scene} scene
 * @param {Map<string, Box>} boxes
 * @param {number} second
 * @returns {Filled[]} in the order of the scene
 */
export function filledAt(scene: Scene, boxes: Map<string, Box>, second: number): Filled[];
export function aroundPoints(points: Vec3[]): {
    low: Vec3;
    high: Vec3;
};
export function secondsOf(scene: Scene): number;
export function spread(from: number, to: number, count: number): number[];
export type Scene = import("./scene.js").Scene;
export type Thing = import("./scene.js").Thing;
export type Box = import("./shapes.js").Box;
export type Primitive = import("./shapes.js").Primitive;
export type Vec3 = import("./pose.js").Vec3;
export type Pose = import("./pose.js").Pose;
/**
 * the room one thing takes at one moment; corners = of its turned box
 */
export type Filled = {
    thing: Thing;
    pose: Pose;
    corners: Vec3[];
    low: Vec3;
    high: Vec3;
};
