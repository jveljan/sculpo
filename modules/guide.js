// The whole language in one text, for an agent that writes a scene alone. A team can give each agent only the part it needs.
import { FILM_GUIDE } from './film/guide.js';
import { MOTION_GUIDE } from './motion/guide.js';
import { SHAPE_GUIDE } from './shape/guide.js';
import { STAGE_GUIDE } from './stage/guide.js';

export const GUIDE = `A scene is one JSON object: {"shape", "motion", "stage", "film"}. It holds data only, never code.\n\n${[SHAPE_GUIDE, MOTION_GUIDE, STAGE_GUIDE, FILM_GUIDE].join('\n\n')}`;
