/**
 * What a cue may change about a thing.
 * @param {Fields} to
 * @param {Place} place
 * @returns {{at: Vec3, turn: Vec3, scale: number}}
 */
export function goal(to: Fields, place: Place): {
    at: Vec3;
    turn: Vec3;
    scale: number;
};
/**
 * @param {Written[]} written
 * @param {string[]} parts the names that exist
 * @returns {Thing[]}
 */
export function readThings(written: Written[], parts: string[]): Thing[];
export namespace LIMITS {
    let things: number;
}
export function writtenThings(raw: unknown, place: Place): Written[];
export function idOf({ given }: Written): string;
export type Vec3 = import("../base/pose.js").Vec3;
export type Place = import("../base/read.js").Place;
export type Fields = import("../base/read.js").Fields;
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
 * one thing as it was written, or a copy of it
 */
export type Written = {
    given: Fields;
    place: Place;
};
