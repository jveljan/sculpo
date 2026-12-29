// What an agent reads to place and move things.

export const THING_RULES = `"things": [{"id", "part", "on": "id of an earlier thing", "at", "turn", "scale": one number, "spin": [x,y,z] degrees per second}]
- The same part can be used many times. "on" makes a thing ride on another: its "at" and "turn" are then relative to it. A thing without "part" is an invisible handle, good for groups and orbits.
- Many equal things: {"repeat": "ring", "count": 6, "around": "y", "of": {one thing}} or {"repeat": "line", "count": 5, "step": [1,0,0], "of": {one thing}}. The copies get the ids "name 1", "name 2" and so on; cues use those. In a ring they turn along, unless "upright": true.`;

export const CUE_RULES = `"cues": [{"who": "thing id or camera", "at": start second, "for": seconds, "ease": "smooth"|"in"|"out"|"linear"|"back", "to": {fields to reach}}]
- A thing can reach new "at", "turn", "scale"; the camera new "frame" (or "look" and "distance"), "orbit", "tilt", "fov". Values are where it ends, not how far it moves.
- The scene plays in a loop and starts over one second after the last cue. A plain jump back to the start is fine: never shrink or hide things for it.`;
