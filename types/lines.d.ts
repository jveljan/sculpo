/**
 * A soft curve through the given points (Catmull-Rom).
 * @param {number[][]} points any number of values each
 * @param {boolean} closed the last point leads back to the first
 * @param {number} [most] sides at most
 * @returns {number[][]}
 */
export function curve(points: number[][], closed: boolean, most?: number): number[][];
/**
 * The outline that is turned around the axis: from the axis at the bottom, along the outside, back to the axis at the top.
 * With a wall it comes back down along the inside, which leaves a vessel that is open at the top.
 * @param {number[][]} profile [radius, height] from bottom to top
 * @param {number} wall 0 = solid
 * @returns {number[][]}
 */
export function profileOf(profile: number[][], wall: number): number[][];
export function boundsOf(points: number[][]): {
    low: number[];
    high: number[];
};
