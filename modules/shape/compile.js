// From the words of the shape language to data: facts for the other modules, solids for rays, triangles for meshes.
import { bodyOf } from './body.js';
import { packSolids, glowsOf } from './pack.js';
import { solidBox } from './field.js';
import { meshOf } from './mesh.js';

/**
 * @param {import('./language.js').Shapes} shapes checked
 * @returns {import('../contract.js').ShapeData}
 */
export function compileShape(shapes) {
  const all = Object.entries(shapes.parts);
  /** @type {Map<number, import('../contract.js').Mesh>} */
  const made = new Map(); // physics and the renderer both ask for it
  const mesh = (/** @type {number} */ part) => {
    const known = made.get(part) ?? meshOf(all[part][1], shapes.materials);
    made.set(part, known);
    return known;
  };
  return {
    parts: all.map(([name, primitives], index) => ({ name, box: solidBox(primitives), glows: glowsOf(primitives, shapes.materials), body: () => bodyOf(primitives, mesh(index)) })),
    solids: () => packSolids(shapes), mesh,
  };
}
