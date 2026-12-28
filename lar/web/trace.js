// What each agent of a scene was asked for and what it made. No page parts here, so any page can use it.

/** @typedef {{role: string, name: string, model?: string, state: string, ms: number, tokens: number, note: string}} Step */
/** @typedef {{agents: Record<string, {model: string, about?: string}>, reused: string[], parts: {name: string, what: string}[], staging: string}} Team what the planner decided */
/** @typedef {{name: string, model: string, about: string, reused: boolean, steps: Step[]}} Worker one agent with everything it did */

/**
 * The agents in the order they started, each with its work.
 * @param {{steps: Step[], team?: Team}} saved
 * @returns {Worker[]}
 */
export function workersOf({ steps, team }) {
  return [...new Set(steps.map((step) => step.role))].map((name) => {
    const own = steps.filter((step) => step.role === name);
    return { name, model: own[0].model ?? '', about: team?.agents[name]?.about ?? '', reused: Boolean(team?.reused.includes(name)), steps: own };
  });
}

/**
 * A scene with one part alone, to look at a builder's work.
 * @param {Record<string, unknown>} scene
 * @param {string} name
 * @returns {Record<string, unknown> | null} null when the scene has no such part
 */
export function partAlone(scene, name) {
  const parts = Object(scene.parts);
  if (!Object.hasOwn(parts, name)) return null;
  return { materials: scene.materials, parts: { [name]: parts[name] }, things: [{ id: 'part', part: name }] };
}
