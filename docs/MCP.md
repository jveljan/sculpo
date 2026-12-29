# Sculpo in your own AI

Sculpo is also an MCP server. Add its address to an AI app that supports remote MCP servers, such as Claude, and ask for a scene. Your AI writes the scene; Sculpo explains the language, checks the scene and plays it inside the chat.

There is no login, and no language model runs on our side. [What is kept](#what-is-kept) is said below.

## Add it

The address is the public address of a Sculpo, followed by `/mcp`:

```
https://sculpo--demos.pronubis.space/mcp
```

In Claude, add it as a custom connector. Then ask, for example: "Use Sculpo to show me a lighthouse at night."

In Claude Code:

```
claude mcp add --transport http sculpo https://sculpo--demos.pronubis.space/mcp
```

In Gemini CLI:

```
gemini mcp add --transport http sculpo https://sculpo--demos.pronubis.space/mcp
```

The scene plays inside the chat in apps that support MCP Apps. In other apps, your AI gives you a link that opens the scene in your browser. The scene is written in the link itself, so opening it stores nothing.

## What it offers

| Tool | What it does |
|---|---|
| `sculpo_guide` | explains the scene language and how to make a good scene |
| `sculpo_show` | checks a scene and shows it, or names each mistake so that the AI can correct it; also warns about what looks wrong, such as a head that floats |
| `sculpo_feedback` | sends the makers what you think, when you ask your AI to do so |

## What is kept

Sculpo never sees your chat. It keeps this, on the server you connect to, so that its owner can improve it:

- **Numbers for each day:** how many scenes were shown, how many had mistakes and which kinds, and which AI apps connected.
- **The title and the scene, for 30 days.** Leave private things out of both.
- **Feedback, for 180 days,** only when you send it: with the button on the scene, or through your AI.

Sculpo itself stores no names, no accounts and no internet addresses with this, and shows nothing of it in public. The web server in front of it keeps ordinary logs with internet addresses for a short time. [Privacy](PRIVACY.md) says it in full for our public address.

## How it works

- `lar/lib/mcp.js` answers each POST on its own, with JSON. There are no sessions and no streams.
- `sculpo_show` names a page, `site/chat.html`. The app opens it in a closed frame and hands it the scene from the call. The page loads the engine from the same address and nothing else.
- A request can be at most 256 KB, and a scene has the limits of the [language](LANGUAGE.md).

## Run your own

Every published Sculpo has this address. See [Sculpo in Domus](DOMUS.md) for how to publish one.
