/**
 * Check a raw scene and fill in the defaults. The scene in the answer is always safe to draw; use it only when ok.
 * @param {unknown} raw parsed JSON
 * @returns {Checked}
 */
export function checkScene(raw: unknown): Checked;
/** @typedef {import('./shape/shapes.js').Primitive} Primitive */
/** @typedef {import('./shape/language.js').Material} Material */
/** @typedef {import('./motion/language.js').Thing} Thing */
/** @typedef {import('./stage/language.js').Camera} Camera */
/** @typedef {import('./stage/language.js').Light} Light */
/** @typedef {import('./base/cue.js').Cue} Cue */
/** @typedef {{light: Light, materials: Record<string, Material>, parts: Record<string, Primitive[]>, things: Thing[], camera: Camera, cues: Cue[], length: number}} Scene */
/** @typedef {{ok: boolean, scene: Scene, errors: string[]}} Checked */
export const LIMITS: {
    cues: number;
    seconds: number;
    things: number;
    solids: number;
    parts: number;
};
export { SHAPES };
export type Primitive = import("./shape/shapes.js").Primitive;
export type Material = import("./shape/language.js").Material;
export type Thing = import("./motion/language.js").Thing;
export type Camera = import("./stage/language.js").Camera;
export type Light = import("./stage/language.js").Light;
export type Cue = import("./base/cue.js").Cue;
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
import { SHAPES } from './shape/shapes.js';
