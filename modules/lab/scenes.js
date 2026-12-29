// The example scenes of the lab page.
/** @typedef {{name: string, about: string, json: unknown}} Scene */

const FILES = [
  ['Dog drive', 'dog-drive', 'A dog drives through a village and stops for a family of ducks.'],
  ['Castle', 'castle', 'A catapult against a wall of 63 loose bricks. Only the shot is given; physics does the rest, worked out before it plays, so this one takes longer to build.'],
  ['Bowling', 'bowling', 'One push. Everything after it is physics.'],
  ['Night fair', 'fair', 'About 200 things at night, lit by lamps.'],
  ['Lemon and apple', 'lemon', 'The smallest scene: the apple attracts the lemon.'],
];

/** @type {Scene[]} */
export const SCENES = await Promise.all(FILES.map(async ([name, file, about]) => ({ name, about, json: await (await fetch(new URL(`../examples/${file}.json`, import.meta.url))).json() })));
