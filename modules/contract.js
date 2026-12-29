// What passes between the modules: plain data, and nothing else. A module may import these types, itself and the base.
// To change one of them is the only work that needs two modules at once.

/** @typedef {import('./base/pose.js').Vec3} Vec3 */
/** @typedef {import('./base/pose.js').Quat} Quat */

/** @typedef {{middle: Vec3, half: Vec3}} Box */
/** @typedef {{at: Vec3, light: Vec3, power: number}} Glow a glowing solid as a lamp in part space; light = color times strength times size */

// ---- shape gives ----

/** @typedef {{first: number, count: number, middle: Vec3, half: Vec3, grouped: boolean}} SolidRows one part: its rows in the texture and its box; grouped = it has a group that cuts or paints */
/** @typedef {{texels: Float32Array<ArrayBuffer>, width: number, height: number, parts: SolidRows[]}} Solids every part as numbers for the ray renderer */
/**
 * A part as triangles. `vertices` has 13 numbers per corner: place, normal, color, then rough, metal, glow, openness (1 = nothing near).
 * @typedef {{vertices: Float32Array<ArrayBuffer>, triangles: Uint32Array<ArrayBuffer>}} Mesh
 */
/**
 * What physics needs about a part. `away` is its distance field (negative inside), `points` lie spread just under its surface, `skin` deep: what they feel is
 * felt there. ball = its radius when it is one plain ball, else 0. middle = center of mass, volume, and spin = how hard it is to turn around x, y, z, per unit of volume.
 * @typedef {{ball: number, skin: number, points: Vec3[], away: (x: number, y: number, z: number) => number, middle: Vec3, volume: number, spin: Vec3}} Body
 */
/** @typedef {{name: string, box: Box, glows: Glow[], spots: Record<string, {at: Vec3, turn: Vec3}>, body: () => Body}} PartFacts what the other modules may know about a part; spots = named places such as a seat or a hand; body is made when it is asked for */
/** @typedef {{parts: PartFacts[], solids: () => Solids, mesh: (part: number) => Mesh}} ShapeData solids and meshes are made when a renderer asks for them; mesh takes the index in parts */

// ---- motion gives ----

/**
 * Where one thing is, RATE times a second. A row has 10 numbers: place, rotation, scale along x, y, z. A thing that never moves has one row.
 * @typedef {{id: string, part: number, on: string, rows: Float32Array<ArrayBuffer>}} Track part = index in ShapeData.parts, or -1 for an invisible handle
 */
/** @typedef {{tracks: Track[], events: Record<string, number>, length: number}} MotionData events: name -> second */

// ---- stage gives ----

/** @typedef {{sky: Vec3, horizon: Vec3, ground: Vec3, sun: {orbit: number, tilt: number, strength: number, color: Vec3}, haze: number}} Light colors are linear light; haze 0..1 */
/** @typedef {{look: Vec3, orbit: number, tilt: number, distance: number, fov: number}} Camera */
/** @typedef {{name: string, rows: Float32Array<ArrayBuffer>}} CameraTrack 7 numbers per row: look, orbit, tilt, distance, fov; one row when it stands still */
/** @typedef {{light: Light, cameras: CameraTrack[]}} StageData */

// ---- film gives ----

/** @typedef {{exposure: number, contrast: number, saturation: number, warmth: number, vignette: number, grain: number, glow: number, bands: number, outline: number}} Filter bands: steps of light (0 = smooth); outline: strength of drawn edges */
/** @typedef {{orbit: number, tilt: number, distance: number}} CameraMove what is added during the shot; distance is a factor at its end */
/** @typedef {{camera: number, from: number, to: number, enter: 'cut' | 'fade' | 'dissolve', enterFor: number, move: CameraMove}} Shot camera = index in StageData.cameras */
/** @typedef {{shots: Shot[], filter: Filter, length: number, fadeIn: number, fadeOut: number}} FilmData */

/** @typedef {{shape: ShapeData, motion: MotionData, stage: StageData, film: FilmData}} Movie everything a renderer needs */

export const RATE = 60; // rows per second in a track
export const TRACK = 10; // numbers in a row of a thing
export const VIEW = 7; // numbers in a row of a camera
export const VERTEX = 13; // numbers per corner of a mesh
