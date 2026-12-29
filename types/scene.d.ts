/**
 * Check a raw scene and fill in the defaults. The scene in the answer is always safe to draw; use it only when ok.
 * @param {unknown} raw parsed JSON
 * @returns {Checked}
 */
export function checkScene(raw: unknown): Checked;
export namespace LIMITS {
    let solids: number;
    let parts: number;
    let things: number;
    let cues: number;
    let seconds: number;
}
export { SHAPES };
export type Vec3 = import("./pose.js").Vec3;
export type Primitive = import("./shapes.js").Primitive;
export type Place = import("./read.js").Place;
export type Fields = import("./read.js").Fields;
/**
 * color is linear light, 0..1
 */
export type Material = {
    color: Vec3;
    rough: number;
    metal: number;
    glow: number;
};
export type Thing = {
    id: string;
    part: string;
    on: string;
    at: Vec3;
    turn: Vec3;
    scale: number;
    spin: Vec3;
};
/**
 * wide = the distance in a wide picture, only when something is framed (frame.js)
 */
export type Camera = {
    look: Vec3;
    orbit: number;
    tilt: number;
    distance: number;
    fov: number;
    wide?: number;
};
export type Cue = {
    who: string;
    at: number;
    for: number;
    ease: "linear" | "smooth" | "in" | "out" | "back";
    to: Partial<Omit<Thing, "id" | "part" | "on">> & Partial<Camera>;
};
export type Light = {
    sky: Vec3;
    ground: Vec3;
    sun: {
        orbit: number;
        tilt: number;
        strength: number;
    };
};
export type Scene = {
    light: Light;
    materials: Record<string, Material>;
    parts: Record<string, Primitive[]>;
    things: Thing[];
    camera: Camera;
    cues: Cue[];
    length: number;
};
export type Checked = {
    ok: boolean;
    scene: Scene;
    errors: string[];
};
/**
 * one thing as it was written, or a copy of it
 */
export type Written = {
    given: Fields;
    place: Place;
};
import { SHAPES } from './shapes.js';
