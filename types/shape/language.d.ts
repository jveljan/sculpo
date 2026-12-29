export namespace LIMITS {
    let solids: number;
    let parts: number;
}
export function readMaterials(raw: unknown, place: Place): Record<string, Material>;
export function readParts(raw: unknown, materials: string[], place: Place): Record<string, Primitive[]>;
export type Vec3 = import("../base/pose.js").Vec3;
export type Place = import("../base/read.js").Place;
export type Primitive = import("./shapes.js").Primitive;
/**
 * color is linear light, 0..1
 */
export type Material = {
    color: Vec3;
    rough: number;
    metal: number;
    glow: number;
};
export type Shapes = {
    materials: Record<string, Material>;
    parts: Record<string, Primitive[]>;
};
