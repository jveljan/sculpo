// The language of the stage: "light" and "cameras". Like on a film set, all cameras stand ready; the film chooses between them.
import { color, complain, fields, inside, list, number, refuseUnknown, vector, word } from '../base/read.js';

/** @typedef {import('../base/pose.js').Vec3} Vec3 */
/** @typedef {import('../base/read.js').Place} Place */
/** @typedef {import('../base/read.js').Fields} Fields */
/** @typedef {import('../contract.js').Light} Light */
/** @typedef {{name: string, frame: string[], follow: boolean, behind: string, fill: number, look: Vec3 | null, distance: number, orbit: number, tilt: number, fov: number}} CameraPlan frame = the things it shows (empty: look and distance are given); behind = it turns with this thing */
/** @typedef {{light: Light, cameras: CameraPlan[]}} Stage */

export const ALL = 'all';
export const LIMITS = { cameras: 32 };
/** @type {Record<string, {sky: string, horizon: string, ground: string, sun: [number, number, number, string], haze: number}>} sun = orbit, tilt, strength, color */
export const LOOKS = {
  day: { sky: '#7fb4e6', horizon: '#dcebf5', ground: '#cfd3c4', sun: [-40, 50, 2.7, '#fff6e6'], haze: 0.35 },
  studio: { sky: '#dfe6ee', horizon: '#eef1f4', ground: '#d8d5cf', sun: [-40, 52, 2.5, '#fffaf2'], haze: 0.2 },
  'golden hour': { sky: '#8fa6c9', horizon: '#ffcf9a', ground: '#c9b79c', sun: [-65, 20, 3.4, '#ffb869'], haze: 0.6 },
  overcast: { sky: '#b9c2ca', horizon: '#d6dbdf', ground: '#b6b8b4', sun: [-30, 65, 0.9, '#ffffff'], haze: 0.7 },
  night: { sky: '#0b1430', horizon: '#1d2a50', ground: '#2b3148', sun: [35, 45, 0.55, '#9db8ff'], haze: 0.4 },
  candy: { sky: '#ffc3dd', horizon: '#ffe9d6', ground: '#f6c9d8', sun: [-35, 48, 2.6, '#fff0dd'], haze: 0.5 },
};

/**
 * @param {unknown} raw
 * @param {Place} place
 * @returns {Light}
 */
function light(raw, place) {
  const given = fields(raw);
  refuseUnknown(given, ['look', 'sky', 'horizon', 'ground', 'sun', 'haze'], place);
  const look = LOOKS[word(given.look, Object.keys(LOOKS), inside(place, '.look'))];
  const [sun, sunPlace] = [fields(given.sun), inside(place, '.sun')];
  refuseUnknown(sun, ['orbit', 'tilt', 'strength', 'color'], sunPlace);
  const [orbit, tilt, strength, shine] = look.sun;
  return {
    sky: color(given.sky, look.sky, inside(place, '.sky')), horizon: color(given.horizon ?? given.sky, look.horizon, inside(place, '.horizon')), ground: color(given.ground, look.ground, inside(place, '.ground')), haze: number(given.haze, look.haze, [0, 1], inside(place, '.haze')),
    sun: { orbit: number(sun.orbit, orbit, [-360, 360], inside(sunPlace, '.orbit')), tilt: number(sun.tilt, tilt, [10, 90], inside(sunPlace, '.tilt')), strength: number(sun.strength, strength, [0, 20], inside(sunPlace, '.strength')), color: color(sun.color, shine, inside(sunPlace, '.color')) },
  };
}

/**
 * @param {string} name
 * @param {unknown} raw
 * @param {{ids: string[], place: Place}} scene
 * @returns {CameraPlan}
 */
function camera(name, raw, { ids, place }) {
  const given = fields(raw);
  refuseUnknown(given, ['frame', 'follow', 'behind', 'fill', 'look', 'distance', 'orbit', 'tilt', 'fov'], place);
  const placed = given.look !== undefined || given.distance !== undefined;
  if (placed && given.frame !== undefined) complain(place, 'frame already sets look and distance: leave them out');
  if (placed && (given.look === undefined || given.distance === undefined)) complain(place, 'needs both look and distance, or only frame');
  const names = given.frame === undefined ? [ALL] : list(Array.isArray(given.frame) ? given.frame : [given.frame]).map(String);
  names.filter((one) => one !== ALL && !ids.includes(one)).forEach((one) => complain(inside(place, '.frame'), `no thing ${JSON.stringify(one)}`));
  if (given.behind !== undefined && !ids.includes(String(given.behind))) complain(inside(place, '.behind'), `no thing ${JSON.stringify(given.behind)}`);
  const behind = given.behind === undefined ? '' : String(given.behind);
  return {
    name, frame: placed ? [] : names, follow: given.follow === undefined ? !names.includes(ALL) || Boolean(behind) : given.follow === true, behind,
    fill: number(given.fill, 0.75, [0.05, 2], inside(place, '.fill')), look: placed ? vector(given.look, [0, 1, 0], inside(place, '.look')) : null, distance: number(given.distance, 8, [0.1, 500], inside(place, '.distance')),
    orbit: number(given.orbit, behind ? 0 : 30, [-3600, 3600], inside(place, '.orbit')), tilt: number(given.tilt, 16, [-5, 89], inside(place, '.tilt')), fov: number(given.fov, 32, [10, 100], inside(place, '.fov')),
  };
}

/**
 * Check the "stage" section of a scene. Without cameras there is one that shows everything.
 * @param {unknown} raw
 * @param {string[]} ids the things that exist
 * @param {Place} place
 * @returns {Stage}
 */
export function checkStage(raw, ids, place) {
  const given = fields(raw);
  refuseUnknown(given, ['light', 'cameras'], place);
  const written = Object.entries(fields(given.cameras));
  if (written.length > LIMITS.cameras) complain(inside(place, '.cameras'), `at most ${LIMITS.cameras}`);
  const cameras = (written.length ? written : [['main', {}]]).slice(0, LIMITS.cameras).map(([name, value]) => camera(String(name), value, { ids, place: inside(place, `.cameras.${name}`) }));
  return { light: light(given.light, inside(place, '.light')), cameras };
}
