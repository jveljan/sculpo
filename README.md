# Sculpo

Small moving 3D scenes, written as JSON and drawn on the viewer's GPU. *Sculpo* is Latin for "I carve".

![Six scenes: a ferris wheel at night, a teapot with a cup, a bicycle, an octopus, a temple, a chess game](site/pictures/six.jpg)

- **A scene is data.** A person or a language model writes a list of simple solids, places them and says what moves. No code runs.
- **No dependencies.** Plain JavaScript modules and WebGL2. No build step.
- **Mistakes have an address.** The checker answers `parts.mug[1].size: cylinder needs [radius, height], got [1]`, so a model can repair its own answer.
- **A new scene starts at once.** Scenes are numbers in a texture. The shaders are compiled once per page, not once per scene.

This is version 0.1. The language may still change.

## Try it

You need Node 22 or later and a browser with WebGL2.

```sh
npm start
```

Then open http://localhost:4173/site/. It shows the scenes, the helpers, a comparison of scenes that several language models built, and the documents with examples you can change.

## Read about it

- [The scene language](docs/LANGUAGE.md): every field, with examples.
- [How it works](docs/HOW-IT-WORKS.md): how a picture is drawn, and how agents build a scene from one sentence.
- [Sculpo in Domus](docs/DOMUS.md): install it as an app in Domus, and give it a public address.

## Use it in a page

Copy the `src` folder next to your page, or import it from the package.

```html
<script type="module" src="./src/element.js"></script>
<sculpo-scene src="./examples/octopus.json"></sculpo-scene>
```

Or with a canvas of your own:

```js
import { checkScene, createPlayer } from 'sculpo';

const { ok, scene, errors } = checkScene(raw);
if (!ok) throw new Error(errors.join('\n'));
const player = createPlayer(document.querySelector('canvas'));
player.show(scene);
```

`createPlayer` returns `show`, `play`, `pause`, `seek`, `report`, `measure` and `dispose`. `checkScene`, `solidBox` (how large a part really is) and `resized` (make a written part larger) also run in Node.

## Write a scene

```json
{
  "materials": {"red": {"color": "#e2574c", "rough": 0.4}, "steel": {"color": "#dfe4ea", "rough": 0.2, "metal": 1}},
  "parts": {
    "wheel": [
      {"shape": "ring", "size": [1, 0.08], "turn": [90, 0, 0], "material": "red"},
      {"repeat": "ring", "count": 12, "around": "z", "of": [{"shape": "cylinder", "size": 0.02, "from": [0, 0, 0], "to": [0, 1, 0], "material": "steel"}]}
    ]
  },
  "things": [{"id": "wheel", "part": "wheel", "at": [0, 1.1, 0], "spin": [0, 0, -60]}],
  "camera": {"look": [0, 1.1, 0], "distance": 5}
}
```

Besides the simple solids there are helpers: `from`/`to`, `stand`, `repeat`, `tube`, `turned`, `outline`, `group` and `paint`. [docs/LANGUAGE.md](docs/LANGUAGE.md) explains all of them. It is also the text to give to a language model.

## Speed

Time for one picture at 1280 × 960 on a laptop with a Qualcomm Adreno X1-45:

| Scene | Milliseconds |
|---|---|
| Octopus | 77 |
| Bicycle | 73 |
| Ferris wheel | 69 |
| Tea | 50 |
| Temple | 48 |
| Chess | 18 |

That GPU needs 17 ms or less for smooth motion, so these scenes play with fewer pixels there.

## Limits

- No text, no pictures on surfaces, no bending figures.
- Glowing things light others but throw no shadow.
- Rich scenes are slow on small GPUs. Drawing the same scenes as triangles is planned.
- A `tube` or `turned` curve is made of short straight pieces, which show very close up.

## Work on it

```sh
npm test
```

The tests need no browser. The folder `types` is made from the comments in `src`; `npm run types` checks the source and writes it again (it downloads TypeScript with npx). The files in `src` import only each other, and a test keeps it that way. Everything for Domus is in `lar`. The distance formulas exist twice, in `src/shaders.js` for the GPU and in `src/distance.js` for the CPU, so change both.

## License

[MIT](LICENSE)
