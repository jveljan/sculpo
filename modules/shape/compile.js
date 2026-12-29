// From the words of the shape language to data: facts for the other modules, solids for rays, triangles for meshes.
import { bodyOf } from './body.js';
import { packSolids, glowsOf } from './pack.js';
import { solidBox } from './field.js';
import { meshOf } from './mesh.js';

/**
 * Make something for a part when it is first asked for, and keep it.
 * @template Made
 * @param {(part: number) => Made} make
 * @returns {(part: number) => Made}
 */
function once(make) {
  /** @type {Map<number, Made>} */
  const made = new Map();
  return (part) => {
    const known = made.get(part) ?? make(part);
    made.set(part, known);
    return known;
  };
}

/**
 * @param {import('./language.js').Shapes} shapes checked
 * @returns {import('../contract.js').ShapeData}
 */
export function compileShape(shapes) {
  const all = Object.entries(shapes.parts);
  const mesh = once((part) => meshOf(all[part][1], shapes.materials)); // physics and the renderer both ask for it
  const body = once((part) => bodyOf(all[part][1], mesh(part)));
  return {
    parts: all.map(([name, primitives], index) => ({ name, box: solidBox(primitives), glows: glowsOf(primitives, shapes.materials), spots: shapes.spots[name], body: () => body(index) })),
    solids: () => packSolids(shapes), mesh,
  };
}
