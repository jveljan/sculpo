/**
 * Where every thing and the camera are at one second.
 * @param {Scene} scene
 * @param {number} second
 * @returns {Moment}
 */
export function momentAt(scene: Scene, second: number): Moment;
export type Scene = import("./scene.js").Scene;
export type Cue = import("./scene.js").Cue;
export type Camera = import("./scene.js").Camera;
export type Pose = import("./pose.js").Pose;
export type Placed = {
    part: string;
    pose: Pose;
};
export type Moment = {
    things: Placed[];
    camera: Camera;
};
