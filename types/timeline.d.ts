export function momentAt(scene: import("./scene.js").Scene, second: number): Moment;
export type Placed = import("./motion/places.js").Placed;
export type Moment = {
    things: Placed[];
    camera: import("./stage/language.js").Camera;
};
