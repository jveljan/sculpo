# Sculpo

3D scenes as data, drawn on the viewer's GPU. Read docs/HOW-IT-WORKS.md for the engine and the agents, docs/LANGUAGE.md for the scene language, docs/DOMUS.md for the Lar, docs/MCP.md for the public MCP server. When something new is stored, docs/PRIVACY.md and docs/MCP.md must say so.

- `src` = the engine. It imports only itself and knows nothing about Domus or agents (a test guards that). After a change: `npm test`, and `npm run types`.
- A new shape needs: a size row in `SHAPES`, its box in `src/pack.js`, its distance in `src/shaders.js` and `src/distance.js`, a row in docs/LANGUAGE.md, a test.
- `site` = the public pages, static files. They must also work from a plain file server under any path, so every address in them is relative.
- `lar` = everything for Domus, in CommonJS. `lar/lib/guide.js` is all that the agents read; a change needs a restart.
- `lar/lib/pipeline.js` gets its model call as the argument `ask`, so tests run without a model.
- `x-public` in lar.json is what strangers can reach. Never add `/api` or the lab to it.
- Every JSON block in the documents is checked by a test and can be opened on the site.
- `server.json` is the entry in the MCP registry. Its version must be that of package.json. The workflow "MCP registry" sends it, only when a person starts it.
