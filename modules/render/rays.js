// Draws the things by walking rays through their solids: exact at any distance, and the cost follows the pixels covered.
import { makeProgram, setTexture } from './gpu.js';
import { BOX_VERTEX, SHADOW_FRAGMENT, THING_FRAGMENT, withGroups } from './rayShaders.js';

/** @typedef {import('../contract.js').Solids} Solids */
/** @typedef {import('./gpu.js').Program} Program */
/** @typedef {import('./moment.js').Moment} Moment */
/** @typedef {(program: Program) => void} Prepare sets the uniforms a pass needs */
/**
 * What both ways of drawing have in common. `load` may take several calls until it answers true, so a page stays awake.
 * `place` takes a moment; `draw` and `shadow` draw it.
 * @typedef {{samples: number, load: () => boolean, place: (moment: Moment) => void, draw: (prepare: Prepare) => void, shadow: (prepare: Prepare) => void, free: () => void}} Drawer
 */

const FLOATS = 20; // numbers per thing
const SCENE_UNIT = 0;

/**
 * @param {WebGL2RenderingContext} gl
 * @param {string} fragment
 * @returns {(grouped: boolean) => Program} the program for a kind of part, compiled when it is first needed
 */
function makeBoxes(gl, fragment) {
  /** @type {Map<boolean, Program>} */
  const made = new Map();
  return (grouped) => {
    const program = made.get(grouped) ?? makeProgram(gl, BOX_VERTEX, grouped ? withGroups(fragment) : fragment);
    made.set(grouped, program);
    return program;
  };
}

/**
 * @param {WebGL2RenderingContext} gl
 * @param {import('../contract.js').ShapeData} shape
 * @returns {Drawer}
 */
export function createRays(gl, shape) {
  const [things, shadows] = [makeBoxes(gl, THING_FRAGMENT), makeBoxes(gl, SHADOW_FRAGMENT)];
  const [buffer, boxes, texture] = [gl.createBuffer(), gl.createVertexArray(), gl.createTexture()];
  const solids = shape.solids();
  let [plain, count] = [0, 0];
  /** @type {(kind: typeof things, prepare: Prepare) => void} */
  const drawAll = (kind, prepare) => {
    gl.bindVertexArray(boxes);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enable(gl.CULL_FACE); gl.cullFace(gl.FRONT);
    [{ grouped: false, first: 0, last: plain }, { grouped: true, first: plain, last: count }].filter(({ first, last }) => last > first).forEach(({ grouped, first, last }) => {
      const program = kind(grouped);
      gl.useProgram(program.program);
      setTexture(gl, program, 'uScene', SCENE_UNIT, texture);
      prepare(program);
      [0, 1, 2, 3, 4].forEach((slot) => { gl.enableVertexAttribArray(slot); gl.vertexAttribDivisor(slot, 1); gl.vertexAttribPointer(slot, 4, gl.FLOAT, false, FLOATS * 4, first * FLOATS * 4 + slot * 16); });
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, last - first);
    });
  };
  return {
    samples: 0,
    load: () => {
      gl.activeTexture(gl.TEXTURE0 + SCENE_UNIT);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, solids.width, solids.height, 0, gl.RGBA, gl.FLOAT, solids.texels);
      [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach((side) => gl.texParameteri(gl.TEXTURE_2D, side, gl.NEAREST));
      return true;
    },
    place: (moment) => {
      const drawn = moment.things.map(({ part, place }) => ({ own: solids.parts[part], place }));
      const sorted = [...drawn.filter(({ own }) => !own.grouped), ...drawn.filter(({ own }) => own.grouped)]; // those with groups come last
      const rows = sorted.flatMap(({ own, place }) => [...place.at, own.first, ...place.rotation, ...place.scale, own.count, ...own.middle, 0, ...own.half, 0]);
      [plain, count] = [drawn.filter(({ own }) => !own.grouped).length, drawn.length];
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(rows), gl.STREAM_DRAW);
    },
    draw: (prepare) => drawAll(things, prepare),
    shadow: (prepare) => drawAll(shadows, prepare),
    free: () => { gl.deleteBuffer(buffer); gl.deleteVertexArray(boxes); gl.deleteTexture(texture); },
  };
}
