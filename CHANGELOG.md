# Changes

## Unreleased

- The engine is split into modules: shape, motion, stage, render, and a shared base. Scenes, pictures and what `sculpo` exports stay the same. Programs that import single files from `src` find most of them in the folder of their module.

## 0.4.0

- Camera: `frame` names what to show, and the engine finds `look` and `distance`, also for things that move.
- `reviewScene` measures a correct scene and warns about pieces that float, things in the ground, things that move sideways and a camera too far away. The agents get these warnings back once, and so does an AI that uses the MCP server.
- The planner, the builders and the MCP guide now have the same rule for which way things face: a train is longest along z.

## 0.3.1

- A page for people who want to build Sculpo together, with first tasks (CONTRIBUTING.md), and an invitation on the front page.
- MCP: the scene in the chat says that it is kept for 30 days.
- Visitors page: a scene that was refused shows its mistakes and what was sent, not an empty picture or the one before it.

## 0.3.0

- The front page shows how to use Sculpo in your own AI.
- A privacy page. It corrects an earlier text: the web server in front of Sculpo does log internet addresses for a short time.
- Shared links have a picture.
- Links between the documents work on the site.
- Opening a kept scene reads one day at a time, so a busy month cannot fill the memory.

## 0.2.1

- MCP: the answer says clearly that the scene is done, so the AI does not go on working on it.
- MCP: no second Close button in Claude, which has its own.

## 0.2.0

- A public MCP server at `/mcp`: add it to your own AI, and it shows the scenes it writes inside the chat (docs/MCP.md), or gives a link that holds the whole scene.
- A page for the owner with what visitors make and say: numbers, scenes of the last 30 days, and feedback.

## 0.1.0

First version.

- The scene language with its checker: materials, parts, things, camera, light and cues.
- Helpers: `from`/`to`, `stand`, `repeat`, `tube`, `turned`, `outline`, `group` and `paint`.
- The WebGL2 renderer, a player, and the element `<sculpo-scene>`.
- The public pages, with the documents and examples you can change.
- The app for Domus: agents that build a scene from one sentence, tools, saved scenes.
