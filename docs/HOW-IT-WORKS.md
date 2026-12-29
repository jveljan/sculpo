# How it works

Sculpo has two halves. The engine draws a scene that is written as data. The agents write such a scene from one sentence. The engine never calls a model, so you can use it alone.

| Where | What | Needs |
|---|---|---|
| `src` | the scene language, its checker, and the WebGL2 renderer | a browser; the checker also runs in Node |
| `examples` | thirteen scenes as JSON | nothing |
| `site` | the public pages | `src`, `examples`, `docs` |
| `lar/lib` | the agents and what they read | the checker, and a function that asks a model |
| `lar/lib/run` | runs agents and steps that are written as data | nothing |
| `lar/server.js`, `lar/web` | the app for Domus: the lab, saved scenes, tools | Domus |

## The modules of the engine

Each step from data to picture is a module, a folder in `src`. A language module has its own sections of the scene, a checker for them (`language.js`) and a text that explains them to an agent (`guide.js`).

| Module | Its sections of the scene | What it gives to the others |
|---|---|---|
| `src/shape` | `materials`, `parts` | the solids, how large a part really is, and the numbers for the GPU |
| `src/motion` | `things`, and `cues` that move them | where every thing is at any second |
| `src/stage` | `light`, `camera`, and `cues` that move the camera | where the camera is at any second |
| `src/render` | none: it never sees the language | the picture |
| `src/base` | none | vectors, reading JSON, `repeat` and cues, for all of them |

A module imports only itself and `base`; a test guards that. The files directly in `src` join the modules: `scene.js` checks a whole scene, `timeline.js` gives one moment of it, `renderer.js` and `player.js` draw it, and `review.js` looks for things that are correct but probably wrong.

## From numbers to a picture

Every solid is a signed distance field: a formula that says how far a point is from its surface. To draw a pixel, the GPU walks along a line into the scene. At every step it asks how far the nearest surface is, and goes that far, until it touches something. That makes cuts and soft blends cheap.

The usual way puts the whole scene into one long formula and compiles a shader for it. Both are slow for scenes that are made on the fly. Here:

1. The solids of every part are rows in one texture. A new scene is an upload of numbers, and the shaders stay the same.
2. Every thing is one box on the GPU. The pixels of that box walk through the formula of that one part only, so the cost follows the pixels it covers.
3. A repeated solid is looked at only through its two nearest copies.
4. The same boxes seen from the sun make the shadows. The eight strongest glowing solids light what is around them.
5. While something moves, the picture gets as many pixels as the GPU can finish in time. When everything stands still, 48 slightly shifted pictures are averaged, and then drawing stops. Nothing is drawn while the canvas is out of sight.

The distance formulas exist twice: in `src/render/shaders.js` for the GPU, and in `src/shape/distance.js` for the CPU, which uses them to find out how large a part really is after its cuts.

## From a sentence to a scene

1. The **planner** gives the scene a title, its materials, a list of parts with exact sizes, and says in words what happens.
2. One **builder** per part and the **director** start together. A builder writes only its part. The director places the parts and moves them, and knows them by name and size.
3. Every answer goes through the checker. An answer with mistakes goes back once, with the place of each mistake. A correct answer is measured too: when pieces float or a train moves sideways, it goes back once with the numbers, and the better of the two answers is kept. After that, a part keeps its correct entries or stays a plain block.

A finished part is scaled to its planned size and put on the ground, because the director works with the planned sizes. After every answer the scene is saved and drawn again. A part that is not there yet is a grey block. So the first picture appears after one model call, and the whole scene takes about as long as the planner plus the slowest of the others.

## A team that the planner chooses

With "own team" only the planner is given. Its one answer holds the plan and the team: which agents are needed, what each is good at, which model it uses, and in which order they work. `lar/lib/run` then runs these steps. A run has limits for tokens, agents and minutes, and an agent reserves the tokens it expects before it starts.

Agents have no tools. Each gives one answer, and the checker reads it. An agent whose answers could all be used is kept, and the next planner may ask for it by name.

## What it cannot do

- Text, pictures on surfaces, bending figures, physics, sound.
- Shadows from glowing things.
- Changing a finished scene by asking for it. You can change its text yourself.
- Rich scenes are slow on small GPUs. Drawing the same scenes as triangles is planned.
