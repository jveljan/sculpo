'use strict';
// What the free planner reads: the scene planner's rules, and how to choose its own team for the work.
const { PLANNER } = require('./guide');

/** @typedef {import('./run/check-run').Agent} Agent */

/** The models a planner may give to an agent, by name. What stands behind a name is the gateway's business. */
const MODELS = Object.freeze({
  'cost-effective': 'quick and cheap: simple solids, small props',
  decision: 'the normal choice',
  coding: 'exact structure: many pieces that must fit, vehicles, machines',
  reasoning: 'slow and careful: only for the hardest piece of work',
});

const LIMITS = Object.freeze({ tokens: 300000, agents: 24, minutes: 15 });

const TEAM = `You also choose who does the work. Put two more fields into the same JSON:
"agents": {"short-name": {"model": "name", "about": "its craft: what it is good at and what it takes care of, 1 to 3 sentences"}}
"steps": a list; each entry is one of
  {"id": "short-name", "ask": "<name of the agent>", "makes": "part", "each": "plan.parts", "only": ["part names"]}   one call per named part, all at the same time
  {"id": "short-name", "ask": "<name of the agent>", "makes": "staging"}   places, lights and moves everything
  {"together": [steps]}   these start at the same time; entries of "steps" itself wait for the one before
Models: ${Object.entries(MODELS).map(([name, use]) => `"${name}" = ${use}`).join('; ')}.
- Give parts of the same kind to one agent, and parts that need a different eye (water, creatures, machines, plants) to different agents. A small scene needs one builder.
- "makes" is a fixed word, "part" or "staging", in every step; which parts goes into "only".
- Every part is made by exactly one step first. The staging needs only your plan, not the finished parts: put it together with the builders.
- An agent that makes a part or the staging a second time, in a later step, gets the first version and improves it. That costs as much time again: do it only when the scene lives from it.
- The agents already know the scene language and your whole plan. Write "about" so that the agent can be used again in another scene: its craft, never this scene's objects, colors or sizes. What is special in this scene belongs in the "what" of a part.
- At most ${LIMITS.agents - 1} calls in all.`;

/**
 * @param {Record<string, Agent>} ready agents from earlier scenes
 * @returns {string} what the free planner reads
 */
function freePlanner(ready) {
  const rows = Object.entries(ready).map(([name, { model, about }]) => `- ${name} (${model}): ${about ?? ''}`);
  const shelf = rows.length ? `\n\nThese agents did good work before. When one fits, use its name in "steps" and leave it out of "agents"; name a new agent only for work that none of them fits:\n${rows.join('\n')}` : '';
  return `${PLANNER}\n\n${TEAM}${shelf}`;
}

module.exports = { freePlanner, MODELS, LIMITS };
