# The scene language

A scene is one JSON object. It holds data only, never code, so a scene from a stranger or from a language model is safe to draw.

```json
{
  "materials": {"mint": {"color": "#69b8a0", "rough": 0.45}, "coffee": {"color": "#6b4229"}},
  "parts": {
    "mug": [
      {"turned": [[0.24, 0], [0.3, 0.06], [0.3, 0.62]], "wall": 0.04, "material": "mint"},
      {"tube": [[0.28, 0.5, 0], [0.5, 0.46, 0], [0.5, 0.2, 0], [0.28, 0.16, 0]], "thick": 0.04, "smooth": true, "material": "mint"},
      {"shape": "cylinder", "size": [0.27, 0.44], "stand": true, "at": [0, 0.03, 0], "material": "coffee"}
    ]
  },
  "things": [{"id": "mug", "part": "mug"}],
  "camera": {"look": [0, 0.3, 0], "orbit": 25, "tilt": 20, "distance": 3},
  "cues": [{"who": "mug", "at": 0.5, "for": 1.5, "to": {"turn": [0, 360, 0]}}]
}
```

| Field | What it says |
|---|---|
| `materials` | the colors and surfaces, by name |
| `parts` | what things are: each part is a list of solids |
| `things` | where parts stand; one part can be used many times |
| `camera` | where the viewer looks from |
| `light` | sky, ground and sun |
| `cues` | what moves, and when |

**Space.** x is right, y is up, z is towards the viewer. The ground is y = 0. Angles are degrees, turned around x, then y, then z.

**Mistakes.** `checkScene(raw)` returns `{ok, scene, errors}`. Every error names its place, such as `parts.mug[1].size: cylinder needs [radius, height], got [1]`. An unknown field is an error too, so a typing mistake never goes unnoticed.

**Warnings.** A correct scene can still look wrong. `reviewScene(raw)` measures it and returns a list of what is probably not meant: pieces of a part that almost touch the rest, things that stay in the ground or hang just above it, long things that move sideways, wheels on the wrong axle, and a camera that is too far away. For example: `parts.robot[4]: touches nothing. It is 0.12 above parts.robot[1]; move it closer or join them`. Some of it may be meant, so a warning never stops a scene.

## Materials

`{"color": "#rrggbb", "rough": 0..1, "metal": 0..1, "glow": 0..20}`

`rough` 0.25 looks like glossy paint, 0.8 is matte. Something that glows also lights what is near it; 1.5 to 3 is right for lamps and fire. The eight strongest lights count.

## Solids

A part is a list of entries. The simplest entry is one solid:

```json
[{"shape": "box", "size": [1, 2, 1], "round": 0.05, "at": [0, 1, 0], "turn": [0, 45, 0], "material": "red"}]
```

| Shape | `size` |
|---|---|
| `box` | width, height, depth |
| `ball` | radius |
| `cylinder` | radius, height |
| `cone` | bottom radius, height, top radius |
| `capsule` | radius, height without caps |
| `ring` | ring radius, tube radius |
| `egg` | x radius, y radius, z radius |

All are centered on `at`. Cylinder, cone and capsule stand along y; a ring lies flat.

| Field | What it does |
|---|---|
| `round` | softens the edges of a box, cylinder, cone or outline without making it larger |
| `mirror` | `true` also draws it at -x |
| `blend` | melts it into what is already there, over this distance |
| `op` | `add` (default), `cut`, `keep` or `paint` |

Entries apply in order. `cut` removes its shape from everything **before** it in the list, `keep` leaves only what lies inside both, and `paint` colors the surface inside its shape without adding anything:

```json
[
  {"shape": "ball", "size": 1, "material": "red"},
  {"shape": "box", "size": [3, 0.3, 3], "op": "paint", "material": "white"},
  {"shape": "cylinder", "size": [0.3, 3], "op": "cut"}
]
```

## Helpers

### from, to

A box, cylinder, cone or capsule between two points. Leave out the height, `at` and `turn`.

```json
[{"shape": "cylinder", "size": 0.05, "from": [0, 0, 0], "to": [1, 2, 0], "material": "steel"}]
```

### stand

`at` is the foot of the shape, not its middle.

```json
[{"shape": "box", "size": [1, 2, 1], "stand": true, "material": "wood"}]
```

### repeat

Copies `around` an axis (`y` when left out, `x` or `z`), or along a line with a `step`. `at` and `turn` move the whole repeat.

```json
[
  {"repeat": "ring", "count": 12, "around": "z", "of": [{"shape": "cylinder", "size": 0.02, "from": [0, 0, 0], "to": [0, 1, 0], "material": "steel"}]},
  {"repeat": "line", "count": 6, "step": [0.5, 0, 0], "at": [-1.25, 0, 0.2], "of": [{"shape": "ball", "size": 0.1, "material": "gold"}]}
]
```

From four copies on, the GPU looks only at the two nearest ones, so 200 copies cost as much as five. That works while copies keep to their own place. Copies that reach over each other are written out one by one and count towards the limit.

### tube

A round pipe through points. `thick` is its radius, or `[first, last]`. `smooth` makes a curve of it, `closed` leads it back to the start.

```json
[{"tube": [[0, 0, 0], [1, 0.5, 0], [1, 1, 0]], "thick": [0.1, 0.04], "smooth": true, "material": "clay"}]
```

### turned

A shape as from a lathe: `[radius, height]` from bottom to top. `wall` makes it hollow and open at the top.

```json
[{"turned": [[0.2, 0], [0.45, 0.3], [0.3, 0.8], [0.35, 0.9]], "wall": 0.04, "smooth": true, "material": "clay"}]
```

### outline

A flat drawing `[x, y]` with a `depth` along z, for gables, stars, letters and leaves. The line closes by itself and must not cross itself.

```json
[{"outline": [[-1, 0], [1, 0], [0, 0.8]], "depth": 0.3, "round": 0.02, "material": "white"}]
```

### group

Moves, turns, scales or mirrors several entries together. What a group cuts, keeps or paints stays inside the group. `blend` melts the finished group into the rest. A group that cuts, paints or blends cannot hold another one that does.

```json
[
  {"shape": "box", "size": [2, 0.2, 2], "material": "wood"},
  {"group": [
    {"shape": "box", "size": [0.5, 0.5, 0.5], "round": 0.05},
    {"shape": "box", "size": [0.4, 0.5, 0.4], "at": [0, 0.1, 0], "op": "cut"}
  ], "at": [0, 0.35, 0], "turn": [0, 30, 0], "material": "red"}
]
```

A group or repeat with a `material` gives it to every entry inside that has none.

## Things

`{"id", "part", "on", "at", "turn", "scale", "spin"}`

`on` puts a thing on an earlier one, which then carries it. A thing without a `part` is an invisible handle. `spin` turns it without end, in degrees per second. Things repeat like solids do, and their copies get a number after the id. With `upright` they keep their own direction in a ring:

```json
[
  {"id": "wheel", "part": "wheel", "at": [0, 2.75, 0], "spin": [0, 0, 14]},
  {"repeat": "ring", "count": 10, "around": "z", "upright": true, "of": {"id": "cabin", "part": "cabin", "on": "wheel", "at": [0, 2, 0], "spin": [0, 0, -14]}}
]
```

## Camera and light

`"camera": {"look": [x, y, z], "orbit", "tilt", "distance", "fov"}`. Orbit 0 is the front, 90 is from the right. Tilt is degrees above the ground.

Instead of `look` and `distance`, say what the camera should show with `frame`: the id of a thing, a list of ids, or `"all"`. The engine then finds both, and stands closer on a wide screen than on a narrow one when a wide scene allows it. It keeps these things, and everything that stands `on` them, in the picture from the start until a cue sends the camera elsewhere. A camera cue can `frame` something too, in at most 12 cues.

```json
{
  "materials": {"red": {"color": "#e2674c"}, "white": {"color": "#f6ead2"}},
  "parts": {
    "tower": [{"shape": "cylinder", "size": [0.4, 3], "stand": true, "material": "white"}],
    "ball": [{"shape": "ball", "size": 0.3, "at": [0, 0.3, 0], "material": "red"}]
  },
  "things": [{"id": "tower", "part": "tower"}, {"id": "ball", "part": "ball", "at": [2, 0, 1]}],
  "camera": {"frame": "all", "orbit": 20, "tilt": 15},
  "cues": [{"who": "camera", "at": 1, "for": 2, "to": {"frame": "ball"}}]
}
```

`"light": {"sky": "#rrggbb", "ground": "#rrggbb", "sun": {"orbit", "tilt", "strength"}}`. There is always an endless flat ground.

## Cues

`{"who", "at", "for", "ease", "to"}`

A cue starts at second `at` and takes `for` seconds to bring a thing to a new `at`, `turn` or `scale`, or the camera to a new `frame`, `look`, `orbit`, `tilt`, `distance` or `fov`. The values say where it ends, not how far it moves. `ease` is `smooth` (default), `linear`, `in`, `out` or `back`. A scene starts over one second after its last cue.

## Limits

48 solids per part, 64 parts, 512 things, 200 cues, 120 seconds, 200 copies per repeat, 40 points per line.
