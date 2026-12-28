/**
 * Report a mistake. The same mistake at the same place is told once.
 * @param {Place} place
 * @param {string} words
 * @returns {void}
 */
export function complain(place: Place, words: string): void;
/**
 * Report field names the language does not know, so a typo is an error and not a silent default.
 * @param {Fields} given
 * @param {string[]} known
 * @param {Place} place
 * @returns {void}
 */
export function refuseUnknown(given: Fields, known: string[], place: Place): void;
/**
 * A number within bounds, or the fallback when the field is absent.
 * @param {unknown} value
 * @param {number} fallback
 * @param {[number, number]} bounds
 * @param {Place} place
 * @returns {number}
 */
export function number(value: unknown, fallback: number, bounds: [number, number], place: Place): number;
/**
 * Three numbers, or the fallback when the field is absent.
 * @param {unknown} value
 * @param {Vec3} fallback
 * @param {Place} place
 * @returns {Vec3}
 */
export function vector(value: unknown, fallback: Vec3, place: Place): Vec3;
/**
 * A list of points with the same count of numbers each.
 * @param {unknown} value
 * @param {{wide: number, least: number, most: number, words: string}} wanted words = one point, for the error
 * @param {Place} place
 * @returns {number[][]} empty when anything is wrong
 */
export function points(value: unknown, { wide, least, most, words }: {
    wide: number;
    least: number;
    most: number;
    words: string;
}, place: Place): number[][];
/**
 * One of a few words.
 * @template {string} Word
 * @param {unknown} value
 * @param {readonly Word[]} words the first one is the default
 * @param {Place} place
 * @returns {Word}
 */
export function word<Word extends string>(value: unknown, words: readonly Word[], place: Place): Word;
/**
 * A "#rrggbb" color as linear light.
 * @param {unknown} value
 * @param {string} fallback
 * @param {Place} place
 * @returns {Vec3}
 */
export function color(value: unknown, fallback: string, place: Place): Vec3;
export function fields(value: unknown): Fields;
export function list(value: unknown): unknown[];
export function inside(place: Place, name: string): Place;
export type Vec3 = import("./pose.js").Vec3;
export type Place = {
    path: string;
    errors: string[];
};
export type Fields = Record<string, unknown>;
