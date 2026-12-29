# Sculpo

Sculpo draws small moving 3D scenes in the browser from a short piece of JSON. *Sculpo* is Latin for "I carve".

**[See it live](https://sculpo--demos.pronubis.space/site/)**: play the scenes, turn them, and change their text. There is nothing to install.

![Six scenes: a ferris wheel at night, a teapot with a cup, a bicycle, an octopus, a temple, a chess game](site/pictures/six.jpg)

## What it is about

Language models can write, but they cannot model in 3D. They can describe a thing in simple shapes, though: a mug is a hollow turned shape with a bent tube as its handle. Sculpo is a small language for such descriptions, and an engine that turns them into a picture at once.

So one sentence can become a scene. A planner agent lists the parts, one agent builds each part, and another places and moves them. You can also write a scene by hand, or change one that an agent made.

This repository holds three things:

1. **The engine**, which draws scenes in any web page. It works without agents.
2. **The public pages**, with thirteen scenes, a guide with examples you can change, and a comparison of what several language models built.
3. **An app for Domus**, a self-hosted workspace for people and agents. In it, agents build a scene from your sentence while you watch.

## What is special

- **A scene is data.** A person or a language model writes a list of simple solids, places them and says what moves. No code runs.
- **No dependencies.** Plain JavaScript modules and WebGL2. No build step.
- **Mistakes have an address.** The checker answers `parts.mug[1].size: cylinder needs [radius, height], got [1]`, so a model can repair its own answer.
- **A new scene starts at once.** Scenes are numbers in a texture. The shaders are compiled once per page, not once per scene.

The project is young, so the language may still change.

## Make a scene with your own AI

Sculpo is also a public MCP server, without a login. Add this address to Claude as a custom connector, or to another AI app:

```
https://sculpo--demos.pronubis.space/mcp
```

Then ask: "Use Sculpo to show me a robot drinking coffee." Your AI writes the scene, and it plays in the chat. [More about it](docs/MCP.md), and [what we keep](docs/PRIVACY.md).

## Build it with me

I'm Jovica. Sculpo is my side project. It began as a part of Domus, a self-hosted workspace where people and agents work together, and it grew into something that can stand alone.

I'm looking for people who enjoy this kind of work: graphics, small languages, agents, or just making odd little scenes. If that is you, [start here](CONTRIBUTING.md). There are first tasks of every size.

## Try it

The quickest way is the [live site](https://sculpo--demos.pronubis.space/site/). Its [language guide](https://sculpo--demos.pronubis.space/site/docs.html?page=language) has examples you can change.

To run the same pages on your computer, you need Node 22 or later and a browser with WebGL2.

```sh
npm start
```

Then open http://localhost:4173/site/. It shows the scenes, the helpers, a comparison of scenes that several language models built, and the documents with examples you can change.

## Read about it

- [The scene language](docs/LANGUAGE.md): every field, with examples.
- [How it works](docs/HOW-IT-WORKS.md): how a picture is drawn, and how agents build a scene from one sentence.
- [Sculpo in your own AI](docs/MCP.md): add Sculpo to Claude or another AI app as an MCP server, and see the scenes in the chat. It also says what is kept.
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

`createPlayer` returns `show`, `play`, `pause`, `seek`, `report`, `measure` and `dispose`. `checkScene`, `reviewScene` (what looks wrong in a correct scene), `solidBox` (how large a part really is) and `resized` (make a written part larger) also run in Node.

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

The tests need no browser. The folder `types` is made from the comments in `src`; `npm run types` checks the source and writes it again (it downloads TypeScript with npx). The files in `src` import only each other, and a test keeps it that way. Everything for Domus is in `lar`. The distance formulas exist twice, in `src/render/shaders.js` for the GPU and in `src/shape/distance.js` for the CPU, so change both.

## License

[MIT](LICENSE)
