'use strict';
// What the agents read: the scene language, and one role text for each step of the pipeline. The sizes and shape names come
// from the core, so the text cannot drift from the checker.
const { LIMITS, SHAPES } = require('../../src/scene.js');

const SHAPE_LINES = Object.entries(SHAPES).map(([name, sizes]) => `- "${name}": size [${sizes.join(', ')}]`).join('\n');

const SPACE = `Space: x is right, y is up, z is towards the viewer. The ground is y = 0. One unit is about the height of a chair. Angles are degrees, turned around x, then y, then z.`;

const PART_RULES = `A part is a JSON list of entries (at most ${LIMITS.solids} solids; 4 to 16 entries is usually right). The simple entry is one solid:
{"shape", "size", "at": [x,y,z], "turn": [x,y,z], "round": 0.05, "op": "add"|"cut"|"keep"|"paint", "blend": 0.1, "mirror": true, "material": "name"}
Shapes, all centred on "at"; cylinder, cone and capsule stand along y, a ring lies flat around y:
${SHAPE_LINES}
- "round" softens the edges of box, cylinder and cone without making them bigger. Use it almost always: hard edges look cheap.
- Entries apply in order. "cut" removes its shape from everything BEFORE it in the list; later entries are not cut. "keep" keeps only the overlap.
- "paint" colours the surface inside its shape and adds nothing: stripes, spots, squares. Never stick thin pieces on for colour.
- "blend" melts an entry softly into what is already there (0.03 to 0.2). Use it where things grow together, not where they are separate pieces.
- "mirror": true also draws the entry at -x. Use it for eyes, ears, legs, wheels.
- Leave out fields you do not need. Everything but "cut" needs a material; a group or repeat with a material gives it to the entries inside.
Helpers save you from calculating. Use them whenever they fit:
- Between two points, for every rod, leg, beam and handle: {"shape": "cylinder"|"box"|"cone"|"capsule", "size": without the height (a cone: [bottom radius, top radius]), "from": [x,y,z], "to": [x,y,z]}, without "at" and "turn".
- "stand": true on a solid: "at" is its foot, not its middle.
- Round things with a profile (vase, bottle, column, bell, tree, chess piece): {"turned": [[radius, height], ...] from bottom to top, "smooth": true for a curve, "wall": 0.04 for a hollow vessel}.
- Bent pipes, arms, tails, handles, ropes: {"tube": [[x,y,z], ...], "thick": radius or [first, last], "smooth": true}.
- Flat drawings with thickness (gable, star, leaf, fin, letter): {"outline": [[x,y], ...], "depth": 0.2, "round": 0.02}. The line closes by itself.
- Copies: {"repeat": "ring", "count": 8, "around": "y"|"x"|"z", "of": [entries]} turns them around that axis; {"repeat": "line", "count": 5, "step": [0.4,0,0], "of": [entries]} puts them in a row. Place the first copy; "at" and "turn" beside "repeat" move all of them. Never write out copies by hand.
- Several entries that belong together at an angle: {"group": [entries], "at", "turn", "scale", "mirror"}. What it cuts or paints stays inside it. Do not put a group that cuts into another one.
"turned", "tube", "outline" and "group" take "at", "turn", "mirror", "blend" and "material" too; all but "group" take "op".`;

const MATERIAL_RULES = `Materials: {"name": {"color": "#rrggbb", "rough": 0..1, "metal": 0 or 1, "glow": 0..4}}. rough 0.25 is glossy paint, 0.8 is matte. Metal reflects the sky. Glow lights things nearby (lamps, windows, fire: 1.5 to 3).`;

const STAGE_RULES = `"things": [{"id", "part", "on": "id of an earlier thing", "at", "turn", "scale": one number, "spin": [x,y,z] degrees per second}]
- The same part can be used many times. "on" makes a thing ride on another: its "at" and "turn" are then relative to it. A thing without "part" is an invisible handle, good for groups and orbits.
- Many equal things: {"repeat": "ring", "count": 6, "around": "y", "of": {one thing}} or {"repeat": "line", "count": 5, "step": [1,0,0], "of": {one thing}}. The copies get the ids "name 1", "name 2" and so on; cues use those. In a ring they turn along, unless "upright": true.
"camera": {"look": [x,y,z], "orbit": 0 is the front and 90 is from the right, "tilt": degrees above the ground, "distance", "fov"}
- Better than "look" and "distance": "frame": "thing id", or a list of ids, or "all". The camera then finds both itself, and keeps those things and what rides on them in the picture wherever they go. A camera cue can "frame" too.
"light": {"sky": "#rrggbb", "ground": "#rrggbb", "sun": {"orbit": -40, "tilt": 45, "strength": 2.6}}. For night: sky about #1b2a4a, ground about #1a2536, strength about 1.2; darker shows nothing.
"cues": [{"who": "thing id or camera", "at": start second, "for": seconds, "ease": "smooth"|"in"|"out"|"linear"|"back", "to": {fields to reach}}]
- A thing can reach new "at", "turn", "scale"; the camera new "frame" (or "look" and "distance"), "orbit", "tilt", "fov". Values are where it ends, not how far it moves.
- The scene plays in a loop and starts over one second after the last cue. A plain jump back to the start is fine: never shrink or hide things for it.`;

// Which way things face and go. Everybody who sizes, builds or places something reads the same rule.
const LENGTH = 'Everything with a front faces +z. So a train, car, boat, cat or fish is longest along z: its depth is larger than its width.';
const FACING_RULES = `- Facing: a part looks at the viewer (+z). To look right (+x) use "turn" [0,90,0], left (-x) [0,-90,0], away [0,180,0]. Whoever moves looks where it goes; whoever stands looks at the viewer or at what matters.
- To run in a circle, put the thing "on" an invisible handle in the middle, at [radius,0,0] without "turn", and give the handle "spin" [0,-40,0].
- A wheel is built with its axle along x and rolls towards +z: on a vehicle it needs no "turn", only "spin" [300,0,0].`;

const EXAMPLE = '{"materials":{"mint":{"color":"#69b8a0","rough":0.45},"coffee":{"color":"#6b4229"},"cream":{"color":"#f5ead2","rough":0.5}},"parts":{"mug":[{"turned":[[0.24,0],[0.3,0.06],[0.3,0.62]],"wall":0.04,"material":"mint"},{"tube":[[0.28,0.5,0],[0.5,0.46,0],[0.5,0.2,0],[0.28,0.16,0]],"thick":0.04,"smooth":true,"material":"mint"},{"shape":"cylinder","size":[0.27,0.44],"stand":true,"at":[0,0.03,0],"material":"coffee"},{"repeat":"ring","count":9,"of":[{"shape":"ball","size":0.05,"at":[0.3,0.32,0],"op":"paint"}],"material":"cream"}]},"things":[{"id":"mug","part":"mug"}],"camera":{"frame":"mug","orbit":25,"tilt":20},"cues":[{"who":"mug","at":0.5,"for":1.5,"to":{"turn":[0,360,0]}}]}';

const GUIDE = `# Scene language\nA scene is one JSON object: {"light", "materials", "parts", "things", "camera", "cues"}.\n${SPACE}\n\n## materials\n${MATERIAL_RULES}\n\n## parts\n"parts" maps a name to a part. ${PART_RULES}\n\n## things, camera, light, cues\n${STAGE_RULES}\n\n## Example\n${EXAMPLE}`;

// For one AI that writes the whole scene in one go: what the planner, the builders and the director are told, in short.
const ALONE = `# Making a good scene
Take one clear idea and make it look like a well made toy: rounded forms, few clear colours.
- 2 to 7 parts, 4 to 10 materials. What moves by itself (a wheel, an arm, a lid) is a part of its own; everything that stands still together is one part with more detail. Trees, windows and wheels are one part used many times.
- The ground is already there, endless and flat, in the colour of "light": never build a ground, floor, sea or sky.
- Build a part around x = 0 and z = 0, facing +z. If it stands, its lowest point is y = 0; if it turns, its middle is 0.
- ${LENGTH}
${FACING_RULES}
- Start with a clear silhouette, then add details that make it recognisable. They stick out by at least 0.02, or they flicker. Let pieces overlap a little.
- Things touch what they stand on and do not run through each other. The main subject is at least 2 units tall, the whole scene within about 8 units.
- Let the camera "frame" the main subject, tilt 8 to 25, orbit within -45 to 45.
- 6 to 14 seconds, one clear action, at most one slow camera move. "spin" is for what never stops.
Then call sculpo_show with the whole scene. When the user wants a change, send the whole changed scene again.`;

const PLANNER = `You plan a small, charming 3D scene in the style of a well made toy: rounded forms, few clear colours, one idea. Others build the parts and direct the action from your plan, at the same time, so your sizes must be exact.
${SPACE}
${MATERIAL_RULES}
Answer with JSON only:
{"title": "2 to 5 words", "materials": {4 to 10 materials with simple names}, "parts": [{"name": "short-name", "base": "ground"|"middle", "size": [width, height, depth], "what": "how it looks, which materials go where, 1 to 3 sentences"}], "staging": "where things stand and what happens, 2 to 4 sentences"}
- 2 to 7 parts. A part is one solid piece that never bends. Only what must move by itself (a wheel, an arm, a lid, a flame) is a part of its own; everything that stands still together is ONE part with more detail (a lighthouse with its rock and roof, a house with its garden).
- "size" is [side to side, height, front to back]. ${LENGTH} A wheel is thin along x.
- "base": "ground" for a part that stands on something, "middle" for a part that turns around its own middle (wheel, propeller, planet, lamp head).
- There is already an endless flat ground, in any colour the light gives it: never plan a ground, floor, sea, lake or sky as a part.
- Repeated things (trees, windows of a street, wheels) are one part used many times.
- Keep the whole scene within about 8 units. Make the main subject at least 2 units tall and give it the best part descriptions. A small companion is at least 0.6 units, or nobody sees it.
Decide quickly: take your first good idea and answer at once, without comparing alternatives.`;

const BUILDER = `You build ONE part of a 3D scene from simple solids. Aim for a clear silhouette first, then two or three details that make it recognisable and charming.
${SPACE}
${PART_RULES}
- The part is centred on x = 0, z = 0 and faces +z. With base "ground" its lowest point is y = 0; with base "middle" its middle is y = 0.
- ${LENGTH}
- The axle of a wheel runs along x (a cylinder with "turn" [0,0,90]), so that it rolls towards +z.
- Fill the planned size. Use only the given materials. Details must stick out by at least 0.02 from the surface under them, or they flicker.
Do not calculate exact joints; let pieces overlap a little. Work it out once and answer at once.
Answer with the JSON list only. Example (a mug): ${JSON.stringify(JSON.parse(EXAMPLE).parts.mug)}`;

const DIRECTOR = `You direct a 3D scene: you place parts, light them, and move them and the camera over time. The parts are built by others at the same time; you know their names and sizes.
${SPACE} A part is centred on x and z, faces +z and has exactly its planned height. With base "ground" its lowest point is at its "at"; with base "middle" its middle is, so lift it by half its height to stand it on something.
${STAGE_RULES}
${FACING_RULES}
- A planned size is [width along x, height, depth along z]. If something is longer in width than in depth, its length lies along x: turn it so that it still moves along its length.
- Use every part. Things must touch what they stand on and must not run through each other: use the sizes. A thing on top of another needs "at" y = the height of the lower one.
- Let the camera "frame" what matters. Prefer tilt 8 to 25 and orbit within -45 to 45.
- 6 to 14 seconds. One clear action with a beginning and an end, small movements that overlap, and at most one slow camera move. Use "spin" for things that never stop.
- Take your first good idea. Round numbers are fine. Work each position out once and answer at once, without checking it again.
Answer with JSON only: {"light", "things", "camera", "cues"}`;

module.exports = { GUIDE, ALONE, PLANNER, BUILDER, DIRECTOR };
