// What an agent reads to cut a film.
import { CAMERA_MOVES, FILTERS } from './language.js';

const words = (/** @type {Record<string, unknown>} */ all) => Object.keys(all).map((name) => `"${name}"`).join('|');

export const FILM_GUIDE = `"film": {"shots": [...], "filter": ${words(FILTERS)}, "fadeIn": seconds, "fadeOut": seconds}
- A shot: {"camera": name, "until": second or what happens ("ball.hits + 1"), or "for": seconds, "move": ${words(CAMERA_MOVES)}, "enter": "cut"|"dissolve"|"fade"}. Without until and for, shots share the time that is left.
- Cut on what happens. Start wide, go close for the action, end wide.`;
