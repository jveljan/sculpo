// What an agent reads to light a scene and set up cameras.
import { LOOKS } from './language.js';

export const STAGE_GUIDE = `"stage": {"light": {"look": ${Object.keys(LOOKS).map((name) => `"${name}"`).join('|')}}, "cameras": {"name": {...}}}
- A light can change its look: "sky", "horizon", "ground": "#rrggbb", "haze": 0..1, "sun": {"orbit", "tilt", "strength", "color"}.
- A camera says what it shows: "frame": "all", an id, or a list of ids; the distance is worked out, and it follows them. "orbit": degrees around (0 looks from the front, 90 from the right), "tilt": degrees above the ground (5 to 25 is natural), "fill": 0..1 how much of the picture they take.
- "behind": "car" turns the camera with that thing.`;
