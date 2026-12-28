/** @typedef {{program: WebGLProgram, at: (name: string) => WebGLUniformLocation | null}} Program */
/** @typedef {{texture: WebGLTexture, frame: WebGLFramebuffer, depth: WebGLRenderbuffer | null, width: number, height: number}} Picture */
/** @typedef {number | ArrayLike<number>} Value one number, 2 or 3 numbers, or a 4x4 matrix */
/**
 * @param {WebGL2RenderingContext} gl
 * @param {string} vertex
 * @param {string} fragment
 * @returns {Program}
 */
export function makeProgram(gl: WebGL2RenderingContext, vertex: string, fragment: string): Program;
/**
 * Set float uniforms by name; the number of values decides the kind.
 * @param {WebGL2RenderingContext} gl
 * @param {Program} program the one in use
 * @param {Record<string, Value>} values
 * @returns {void}
 */
export function setValues(gl: WebGL2RenderingContext, program: Program, values: Record<string, Value>): void;
/**
 * @param {WebGL2RenderingContext} gl
 * @param {Program} program the one in use
 * @param {string} name
 * @param {number} unit texture unit
 * @param {WebGLTexture | null} texture
 * @returns {void}
 */
export function setTexture(gl: WebGL2RenderingContext, program: Program, name: string, unit: number, texture: WebGLTexture | null): void;
/**
 * A picture to draw into, with or without a depth buffer.
 * @param {WebGL2RenderingContext} gl
 * @param {number} width
 * @param {number} height
 * @param {{half: boolean, depth: boolean}} kind half = 16 bit floats
 * @returns {Picture}
 */
export function makePicture(gl: WebGL2RenderingContext, width: number, height: number, kind: {
    half: boolean;
    depth: boolean;
}): Picture;
/**
 * A square depth picture that shaders compare against (a shadow map).
 * @param {WebGL2RenderingContext} gl
 * @param {number} size
 * @returns {Picture}
 */
export function makeShadow(gl: WebGL2RenderingContext, size: number): Picture;
/**
 * @param {WebGL2RenderingContext} gl
 * @param {Picture | null} picture
 * @returns {void}
 */
export function freePicture(gl: WebGL2RenderingContext, picture: Picture | null): void;
export type Program = {
    program: WebGLProgram;
    at: (name: string) => WebGLUniformLocation | null;
};
export type Picture = {
    texture: WebGLTexture;
    frame: WebGLFramebuffer;
    depth: WebGLRenderbuffer | null;
    width: number;
    height: number;
};
/**
 * one number, 2 or 3 numbers, or a 4x4 matrix
 */
export type Value = number | ArrayLike<number>;
