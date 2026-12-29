# Build Sculpo with me

Sculpo is young and small: about 2,500 lines for the engine, no dependencies, no build step. You can read all of it in an evening. You do not need to know everything here. A good example scene, a bug report from your phone or a question helps too.

## Say hello

Open an [issue](https://github.com/jveljan/sculpo/issues) and say what you would like to do, or what you find interesting. For a large change, please write before you build, so that we agree on the way first. You may work with an AI, as I do. Please read and try what it wrote before you send it.

## Start

You need Node 22.13 or later and a browser with WebGL2.

```sh
git clone https://github.com/jveljan/sculpo.git
cd sculpo
npm start
npm test
```

`npm start` opens the pages at http://localhost:4173/site/. Edit a file and load the page again; nothing has to be built.

Read [How it works](docs/HOW-IT-WORKS.md) first, then [the scene language](docs/LANGUAGE.md). [AGENTS.md](AGENTS.md) has the short rules for people and for AI helpers.

## First tasks

**Small**

- **A new example scene.** Write one by hand or with your AI. It should show something that the thirteen scenes do not.
- **How fast is it on your device?** Play the scenes on your phone or an old laptop. Tell us the device, the browser and which scenes are slow.
- **Save a picture.** A button on the page that opens from a link, which saves the scene as a PNG.

**Medium**

- **A shape that you miss.** It needs a formula for the GPU and the same one for the CPU. AGENTS.md lists the places.
- **Better mistakes.** Give wrong scenes to the checker and improve the messages that do not help.

**Large, please talk to me first**

- **Figures that bend,** so that arms and legs can move at the joints without gaps.
- **Text on things,** such as a sign or a label.
- **Drawing with triangles,** for rich scenes on small GPUs.

## A good change

- It does one thing, and says why.
- `npm test` passes. New behavior has a test.
- `src` imports only itself, and a module in it only itself and `base`. Nothing is downloaded from elsewhere.
- Every function has a JSDoc comment with types. `npm run types` checks them.
- If something new is stored about visitors, [Privacy](docs/PRIVACY.md) says so.

Your change is published under the [MIT license](LICENSE).
