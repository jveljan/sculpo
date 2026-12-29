// The WebGL2 plumbing: programs, pictures to draw into, and setting uniforms by name. Knows nothing about scenes.

/** @typedef {{program: WebGLProgram, at: (name: string) => WebGLUniformLocation | null}} Program */
/** @typedef {{texture: WebGLTexture, frame: WebGLFramebuffer, depth: WebGLRenderbuffer | null, buffer: WebGLRenderbuffer | null, width: number, height: number}} Picture */
/** @typedef {number | ArrayLike<number>} Value one number, 2 or 3 numbers, or a 4x4 matrix */

/**
 * @param {WebGL2RenderingContext} gl
 * @param {string} vertex
 * @param {string} fragment
 * @returns {Program}
 */
export function makeProgram(gl, vertex, fragment) {
  const program = gl.createProgram();
  const sources = /** @type {[number, string][]} */ ([[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]); // literal rows
  const shaders = sources.flatMap(([kind, source]) => {
    const shader = gl.createShader(kind);
    if (!shader) return [];
    gl.shaderSource(shader, source); gl.compileShader(shader); gl.attachShader(program, shader);
    return [shader];
  });
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(`shader: ${shaders.map((shader) => gl.getShaderInfoLog(shader)).join(' ')} ${gl.getProgramInfoLog(program)}`);
  /** @type {Map<string, WebGLUniformLocation | null>} */
  const places = new Map();
  return { program, at: (name) => { if (!places.has(name)) places.set(name, gl.getUniformLocation(program, name)); return places.get(name) ?? null; } };
}

/**
 * Set float uniforms by name; the number of values decides the kind.
 * @param {WebGL2RenderingContext} gl
 * @param {Program} program the one in use
 * @param {Record<string, Value>} values
 * @returns {void}
 */
export function setValues(gl, program, values) {
  Object.entries(values).forEach(([name, value]) => {
    const place = program.at(name);
    if (typeof value === 'number') gl.uniform1f(place, value);
    else if (value.length === 2) gl.uniform2f(place, value[0], value[1]);
    else if (value.length === 3) gl.uniform3f(place, value[0], value[1], value[2]);
    else gl.uniformMatrix4fv(place, false, Float32Array.from(value));
  });
}

/**
 * @param {WebGL2RenderingContext} gl
 * @param {Program} program the one in use
 * @param {string} name
 * @param {number} unit texture unit
 * @param {WebGLTexture | null} texture
 * @returns {void}
 */
export function setTexture(gl, program, name, unit, texture) {
  gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, texture); gl.uniform1i(program.at(name), unit);
}

/**
 * A picture to draw into. With samples it is smooth at its edges, but has to be settled into a plain one before it can be read.
 * @param {WebGL2RenderingContext} gl
 * @param {number} width
 * @param {number} height
 * @param {{half: boolean, depth: boolean, samples: number}} kind half = 16 bit floats
 * @returns {Picture}
 */
export function makePicture(gl, width, height, { half, depth: deep, samples }) {
  const format = half ? gl.RGBA16F : gl.RGBA8;
  const texture = gl.createTexture();
  const frame = gl.createFramebuffer();
  const buffer = samples > 1 ? gl.createRenderbuffer() : null;
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
  if (buffer) {
    gl.bindRenderbuffer(gl.RENDERBUFFER, buffer);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, width, height);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, buffer);
  } else {
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, format, width, height);
    [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach((side) => gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  }
  const depth = deep ? gl.createRenderbuffer() : null;
  if (depth) {
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    if (buffer) gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, width, height);
    else gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, width, height);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
  }
  return { texture, frame, depth, buffer, width, height };
}

/**
 * Copy a picture into a plain one of the same size, its samples averaged.
 * @param {WebGL2RenderingContext} gl
 * @param {Picture} from
 * @param {Picture} to
 * @returns {void}
 */
export function settlePicture(gl, from, to) {
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from.frame); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to.frame);
  gl.blitFramebuffer(0, 0, from.width, from.height, 0, 0, to.width, to.height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
}

/**
 * Draw something over what is there, only partly covering it.
 * @param {WebGL2RenderingContext} gl
 * @param {number} share 0..1
 * @param {() => void} draw
 * @returns {void}
 */
export function blendPicture(gl, share, draw) {
  gl.enable(gl.BLEND); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA); gl.blendColor(0, 0, 0, share);
  draw();
  gl.disable(gl.BLEND);
}

/**
 * A square depth picture that shaders compare against (a shadow map).
 * @param {WebGL2RenderingContext} gl
 * @param {number} size
 * @returns {Picture}
 */
export function makeShadow(gl, size) {
  const texture = gl.createTexture();
  const frame = gl.createFramebuffer();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, size, size);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach((side) => gl.texParameteri(gl.TEXTURE_2D, side, gl.LINEAR));
  [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach((side) => gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE));
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, texture, 0);
  gl.drawBuffers([gl.NONE]);
  return { texture, frame, depth: null, buffer: null, width: size, height: size };
}

/**
 * @param {WebGL2RenderingContext} gl
 * @param {Picture | null} picture
 * @returns {void}
 */
export function freePicture(gl, picture) {
  if (!picture) return;
  gl.deleteTexture(picture.texture); gl.deleteFramebuffer(picture.frame); gl.deleteRenderbuffer(picture.depth); gl.deleteRenderbuffer(picture.buffer);
}
