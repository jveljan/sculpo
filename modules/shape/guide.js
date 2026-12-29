// What an agent reads to write shapes. The sizes and names come from the checker, so the text cannot drift from it.
import { LIMITS } from './language.js';
import { SHAPES } from './shapes.js';

const SHAPE_LINES = Object.entries(SHAPES).map(([name, sizes]) => `- "${name}": size [${sizes.join(', ')}]`).join('\n');

const MATERIALS = `Materials: {"name": {"color": "#rrggbb", "rough": 0..1, "metal": 0 or 1, "glow": 0..4}}. rough 0.25 is glossy paint, 0.8 is matte. Metal reflects the sky. Glow lights things nearby (lamps, windows, fire: 1.5 to 3).`;

export const SHAPE_GUIDE = `"shape": {"materials": {...}, "parts": {"name": [entries]}}. It says what things look like, never where they are.
${MATERIALS}
Build every part standing on y = 0, around x = 0 and z = 0, with its front facing +z.
A part is a JSON list of entries (at most ${LIMITS.solids} solids; 4 to 16 entries is usually right). The simple entry is one solid:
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
"turned", "tube", "outline" and "group" take "at", "turn", "mirror", "blend" and "material" too; all but "group" take "op".
Place entries against each other instead of calculating: give one a "name", then {"next": "that name", "side": "top"|"bottom"|"right"|"left"|"front"|"back", "sink": 0.05} puts another against it, so much inside; "at" then only moves it aside. Without "side" it is on top.
Name the places where others sit or are held: {"spot": "seat", "next": "bench", "side": "top"} or {"spot": "hand", "at": [x,y,z], "turn"}. A spot shows nothing; things use it with "on" and "spot".`;
