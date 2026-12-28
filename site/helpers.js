// The helpers the page explains: words, and a small part that shows each one. The pictures are made from the same parts.

/** @typedef {{key: string, name: string, what: string, part: object[], distance?: number, look?: number, orbit?: number}} Helper distance, look (height) and orbit are for its picture */

export const MATERIALS = { teal: { color: '#3aa79a', rough: 0.35 }, red: { color: '#e2674c', rough: 0.4 }, cream: { color: '#f6ead2', rough: 0.45 }, gold: { color: '#e3aa3c', rough: 0.3 }, dark: { color: '#2f4a5a', rough: 0.5 } };

/** @type {Helper[]} */
export const HELPERS = [
  { key: 'repeat', name: 'repeat', what: 'Copies in a ring or along a line. From four copies on, the graphics card looks only at the nearest two, so 200 cost as much as five. Copies that reach over each other are the exception.', distance: 5, look: 1.05, orbit: 24,
    part: [{ shape: 'ring', size: [1, 0.09], at: [0, 1.1, 0], turn: [90, 0, 0], material: 'dark' }, { repeat: 'ring', count: 14, around: 'z', at: [0, 1.1, 0], of: [{ shape: 'cylinder', size: 0.03, from: [0, 0, 0], to: [0, 1, 0], material: 'gold' }] }, { shape: 'cylinder', size: 0.14, from: [0, 1.1, -0.14], to: [0, 1.1, 0.14], round: 0.03, material: 'red' }] },
  { key: 'tube', name: 'tube', what: 'A round pipe through points, straight or curved, as thick at the end as you say.', distance: 4.4, look: 0.8,
    part: [{ tube: [[-1.1, 0.2, 0], [-0.5, 1.4, 0], [0.4, 0.3, 0.2], [1.1, 1.3, 0]], thick: [0.2, 0.07], smooth: true, material: 'red' }] },
  { key: 'turned', name: 'turned', what: 'A shape as from a lathe: radius and height, from bottom to top. With a wall it is hollow.', distance: 4.4, look: 0.72, orbit: 20,
    part: [{ turned: [[0.35, 0], [0.75, 0.45], [0.4, 1.05], [0.52, 1.4]], wall: 0.07, smooth: true, material: 'teal' }] },
  { key: 'outline', name: 'outline', what: 'A flat drawing with thickness: gables, stars, letters, leaves.', distance: 4.4, look: 0.95, orbit: 28,
    part: [{ outline: [[0, 1], [0.26, 0.36], [0.95, 0.31], [0.42, -0.14], [0.59, -0.81], [0, -0.44], [-0.59, -0.81], [-0.42, -0.14], [-0.95, 0.31], [-0.26, 0.36]], depth: 0.35, round: 0.06, at: [0, 0.85, 0], material: 'gold' }] },
  { key: 'from-to', name: 'from, to', what: 'A rod, box or cone between two points. No middle, no length, no angle.', distance: 5, look: 0.95, orbit: 58,
    part: [{ shape: 'cylinder', size: 0.07, from: [0, 1.9, 0], to: [0.8, 0, 0.5], material: 'cream' }, { shape: 'cylinder', size: 0.07, from: [0, 1.9, 0], to: [-0.8, 0, 0.5], material: 'cream' }, { shape: 'cylinder', size: 0.07, from: [0, 1.9, 0], to: [0, 0, -0.9], material: 'cream' }, { shape: 'ball', size: 0.17, at: [0, 1.9, 0], material: 'red' }] },
  { key: 'stand', name: 'stand', what: 'Says where the foot of a shape is, not its middle. Good for everything that stands on something.', distance: 4.8, look: 0.8, orbit: 30,
    part: [{ shape: 'box', size: [1.8, 0.4, 1.4], round: 0.06, stand: true, material: 'dark' }, { shape: 'box', size: [1.2, 0.6, 0.9], round: 0.06, stand: true, at: [0, 0.4, 0], material: 'teal' }, { shape: 'cone', size: [0.4, 0.8, 0], stand: true, at: [0, 1, 0], material: 'red' }] },
  { key: 'group', name: 'group', what: 'Moves, turns and scales several shapes as one. What a group cuts stays inside it, so the table keeps its top.', distance: 4.8, look: 0.75, orbit: 28,
    part: [{ shape: 'box', size: [2.2, 0.3, 1.5], round: 0.05, stand: true, material: 'cream' }, { group: [{ shape: 'box', size: [0.9, 0.9, 0.9], round: 0.08 }, { shape: 'cylinder', size: [0.3, 2], op: 'cut' }, { shape: 'cylinder', size: [0.3, 2], turn: [90, 0, 0], op: 'cut' }], at: [0, 0.8, 0], turn: [0, 0, 18], material: 'red' }] },
  { key: 'paint', name: 'paint', what: 'Colors a surface without adding anything: stripes, spots, squares. Nothing thin that could flicker.', distance: 4.6, look: 0.95,
    part: [{ shape: 'egg', size: [0.75, 1, 0.75], stand: true, material: 'cream' }, { repeat: 'line', count: 3, step: [0, 0.5, 0], at: [0, 0.5, 0], of: [{ shape: 'cylinder', size: [2, 0.16], op: 'paint', material: 'teal' }] }, { repeat: 'ring', count: 7, turn: [0, 12, 0], of: [{ shape: 'ball', size: 0.13, at: [0.73, 1.24, 0], op: 'paint', material: 'red' }] }] },
];

/**
 * A helper's part as a scene of its own.
 * @param {Helper} helper
 * @returns {object}
 */
export const sceneOf = ({ part, distance = 4.5, look = 0.8, orbit = 16 }) => ({
  light: { sky: '#d9ebea', ground: '#dcd3bd', sun: { orbit: -40, tilt: 48, strength: 2.6 } }, materials: MATERIALS, parts: { part }, things: [{ id: 'part', part: 'part' }],
  camera: { look: [0, look, 0], orbit, tilt: 16, distance, fov: 32 },
});
