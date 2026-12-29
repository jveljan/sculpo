// Draws the things as triangles: the quick way, for large scenes and small devices. Every part is uploaded once, and all things
// made of it are drawn with one call.
import { TRACK, VERTEX } from '../contract.js';
import { makeProgram } from './gpu.js';
import { MESH_FRAGMENT, MESH_SHADOW_FRAGMENT, MESH_SHADOW_VERTEX, MESH_VERTEX } from './meshShaders.js';

/** @typedef {{corners: WebGLBuffer, triangles: WebGLBuffer, set: WebGLVertexArrayObject, count: number}} Uploaded */

/** @type {[number, number, number][]} slot, numbers, first number of a corner */
const CORNER = [[0, 3, 0], [1, 3, 3], [2, 3, 6], [3, 4, 9]];
/** @type {[number, number, number][]} the same for a thing */
const PLACE = [[4, 3, 0], [5, 4, 3], [6, 3, 7]];

/**
 * @param {WebGL2RenderingContext} gl
 * @param {import('../contract.js').ShapeData} shape
 * @returns {import('./rays.js').Drawer}
 */
export function createMeshes(gl, shape) {
  const [things, shadows] = [makeProgram(gl, MESH_VERTEX, MESH_FRAGMENT), makeProgram(gl, MESH_SHADOW_VERTEX, MESH_SHADOW_FRAGMENT)];
  const places = gl.createBuffer();
  /** @type {Uploaded[]} */
  const parts = [];
  /** @type {{part: number, first: number, count: number}[]} */
  let runs = [];
  const upload = (/** @type {import('../contract.js').Mesh} */ { vertices, triangles }) => {
    const [corners, order, set] = [gl.createBuffer(), gl.createBuffer(), gl.createVertexArray()];
    gl.bindVertexArray(set);
    gl.bindBuffer(gl.ARRAY_BUFFER, corners); gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
    CORNER.forEach(([slot, wide, from]) => { gl.enableVertexAttribArray(slot); gl.vertexAttribPointer(slot, wide, gl.FLOAT, false, VERTEX * 4, from * 4); });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, order); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, triangles, gl.STATIC_DRAW);
    PLACE.forEach(([slot]) => { gl.enableVertexAttribArray(slot); gl.vertexAttribDivisor(slot, 1); });
    gl.bindVertexArray(null);
    parts.push({ corners, triangles: order, set, count: triangles.length });
  };
  /** @type {(program: import('./gpu.js').Program, prepare: import('./rays.js').Prepare) => void} */
  const drawAll = (program, prepare) => {
    gl.useProgram(program.program);
    prepare(program);
    gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
    runs.forEach(({ part, first, count }) => {
      gl.bindVertexArray(parts[part].set);
      gl.bindBuffer(gl.ARRAY_BUFFER, places);
      PLACE.forEach(([slot, wide, from]) => gl.vertexAttribPointer(slot, wide, gl.FLOAT, false, TRACK * 4, (first * TRACK + from) * 4));
      gl.drawElementsInstanced(gl.TRIANGLES, parts[part].count, gl.UNSIGNED_INT, 0, count);
    });
    gl.bindVertexArray(null);
  };
  return {
    samples: 4,
    load: () => { if (parts.length < shape.parts.length) upload(shape.mesh(parts.length)); return parts.length >= shape.parts.length; }, // one part per call
    place: ({ things: placed }) => {
      const byPart = [...Map.groupBy(placed, ({ part }) => part)];
      runs = [];
      let first = 0;
      byPart.forEach(([part, own]) => { runs.push({ part, first, count: own.length }); first += own.length; });
      gl.bindBuffer(gl.ARRAY_BUFFER, places);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(byPart.flatMap(([, own]) => own.flatMap(({ place }) => [...place.at, ...place.rotation, ...place.scale]))), gl.STREAM_DRAW);
    },
    draw: (prepare) => drawAll(things, prepare),
    shadow: (prepare) => drawAll(shadows, prepare),
    free: () => { gl.deleteBuffer(places); parts.forEach(({ corners, triangles, set }) => { gl.deleteBuffer(corners); gl.deleteBuffer(triangles); gl.deleteVertexArray(set); }); },
  };
}
