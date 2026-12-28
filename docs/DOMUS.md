# Sculpo in Domus

Domus is a self-hosted workspace for people and agents. Its apps are called Lares. This repository is one: `lar.json` describes it, and `lar/server.js` runs it. It has no dependencies and no build step.

## Install

In the console of your Domus:

```
lar add git+https://github.com/jveljan/sculpo#v0.3.0 --reason "3D scenes"
```

The Lar has one permission, `llm`, because its agents call the model of your Domus. Scenes are files in the Lar's own folder, and the newest 200 are kept.

## Use

Open `/lar/sculpo/`. Describe a scene and watch it being built, look at every part alone, or change the text of a scene.

Your agents can use these tools:

| Tool | What it does |
|---|---|
| `sculpo.make` | makes a scene from a sentence and answers at once with its address |
| `sculpo.status` | says how far a scene is |
| `sculpo.guide` | gives the scene language to an agent that wants to write a scene itself |
| `sculpo.check` | names the mistakes in a scene without keeping it |
| `sculpo.show` | keeps a scene that an agent wrote |

At most three scenes are made at the same time, with at most twelve parts each.

Another Lar can show a scene that was made here:

```html
<script type="module" src="/lar/sculpo/element.js"></script>
<sculpo-scene scene-id="0123456789abcdef"></sculpo-scene>
```

## Give it a public address

```
lar expose sculpo public --reason "demo"
```

After you approve this, strangers can open the public pages: the scenes, the helpers, the comparison, these documents and the [MCP server](MCP.md) at `/mcp`. They cannot reach the lab, your saved scenes or the tools, and they cannot make scenes. The list `x-public` in `lar.json` says exactly what is open. A request without a signed-in user is sent from `/` to `/site/`.

## Work on it

`npm test` runs all tests. The test that starts the Lar in a real Domus needs a copy of the Domus core, and is skipped without one:

```sh
DOMUS_CORE=../domus-core npm test
```
