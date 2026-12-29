# Sculpo engine 2

Five modules, each with one job. Plain data passes between them, described in [contract.js](contract.js). The engine in `src/` is the current one; this one replaces it later and does not read its scenes.

| Module | Reads | Gives |
| --- | --- | --- |
| `shape` | `"shape"`: materials and parts | solids for rays, triangles, sizes, spots, bodies for physics |
| `motion` | `"motion"`: things and moves | where everything is, 60 times a second, and what happens when |
| `stage` | `"stage"`: light and cameras | the light, and where every camera is |
| `film` | `"film"`: shots and filter | which camera when, and how the picture is finished |
| `render` | all of that | the picture at any second, drawn with triangles or with rays |

- Every language module has `language.js` (the checker), `compile.js` (words to data) and `guide.js` (what an agent reads).
- A module imports only itself, `base/` and `contract.js`. A test guards that. Only `scene.js` knows them all.
- No model takes part in compiling, and the same scene always gives the same movie. Physics is worked out before anything is drawn, so any second can be shown.

```js
import { makeMovie, createRenderer } from './index.js';

const { movie, errors } = makeMovie(scene);
const renderer = createRenderer(canvas);
renderer.load(movie, 'triangles'); // or 'rays'
renderer.resize(canvas.width, canvas.height);
while (!renderer.prepare());
renderer.draw(1.5, false);
```

- Watch the examples: `npm start`, then http://localhost:4173/modules/lab/index.html
- Test one module: `node --test modules/motion/test/*.test.js`
- Check the types: `npm run types:modules`
