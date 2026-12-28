'use strict';
// The description of a run and its checker. A run is data: which temporary agents there are, and who makes what in which
// order. A planner may write it, so every mistake is named with its place and nothing runs before the check passes.

/** @typedef {{model: string, about?: string}} Agent about = what this agent should care about, on top of the rules for what it makes */
/** @typedef {{id: string, ask: string, makes: string, each?: string, only?: string[], needed?: boolean, adds?: boolean}} AskStep each = "<step id>.<field>", a list: one call per entry; only = the names in it; needed = the run fails without it; adds = its answer brings more agents and steps */
/** @typedef {AskStep | {together: AskStep[]}} RunStep */
/** @typedef {{limits: import('./limits').Limits, agents: Record<string, Agent>, steps: RunStep[]}} Run */
/** @typedef {{agents: Record<string, Agent>, steps: RunStep[]}} Addition what a step with `adds` brings */
/** @typedef {{kinds: string[], models: string[], agents?: string[], ids?: string[]}} Known agents and ids = the ones that are there already (for an addition) */

const NAME = /^[a-z][a-z0-9-]{0,39}$/;
const MOST = { steps: 20, agents: 12, about: 1200 };
const CEILING = { tokens: 400000, agents: 30, minutes: 15 };
const STEP_FIELDS = ['id', 'ask', 'makes', 'each', 'only', 'needed', 'adds'];

/**
 * @param {unknown} value
 * @returns {Record<string, unknown>} empty when it is not an object
 */
const fields = (value) => (value !== null && typeof value === 'object' && !Array.isArray(value) ? Object.fromEntries(Object.entries(value)) : {});

/**
 * @param {unknown} raw
 * @param {Known} known
 * @returns {string[]}
 */
function agentErrors(raw, { models, agents = [] }) {
  const rows = Object.entries(fields(raw));
  return [
    ...(rows.length > MOST.agents ? [`agents: at most ${MOST.agents}`] : []),
    ...rows.flatMap(([name, value]) => {
      const { model, about, ...others } = fields(value);
      return [
        ...(NAME.test(name) ? [] : [`agents.${name}: a name has lower-case letters, digits and -`]),
        ...(agents.includes(name) ? [`agents.${name}: this name is taken`] : []),
        ...(models.includes(String(model)) ? [] : [`agents.${name}.model: one of ${models.join(', ')}`]),
        ...(about === undefined || (typeof about === 'string' && about.length <= MOST.about) ? [] : [`agents.${name}.about: text of at most ${MOST.about} characters`]),
        ...Object.keys(others).map((field) => `agents.${name}: unknown field "${field}"`),
      ];
    }),
  ];
}

/**
 * @param {Record<string, unknown>} step
 * @param {string} place such as steps[1]
 * @param {{kinds: string[], agents: string[], before: string[], mayAdd: boolean}} known before = ids of the steps that are done by then
 * @returns {string[]}
 */
function stepErrors(step, place, { kinds, agents, before, mayAdd }) {
  const { id, ask, makes, each, only } = step;
  return [
    ...(typeof id === 'string' && NAME.test(id) ? [] : [`${place}.id: lower-case letters, digits and -`]),
    ...(agents.includes(String(ask)) ? [] : [`${place}.ask: no agent "${ask}"`]),
    ...(kinds.includes(String(makes)) ? [] : [`${place}.makes: write exactly ${kinds.map((kind) => `"${kind}"`).join(' or ')}, got ${JSON.stringify(makes)}`]),
    ...(each === undefined || (typeof each === 'string' && /^[a-z0-9-]+\.\w+$/.test(each) && before.includes(each.split('.')[0])) ? [] : [`${place}.each: "<id of an earlier step>.<field>"`]),
    ...(only === undefined || (each !== undefined && Array.isArray(only) && only.length > 0 && only.every((name) => typeof name === 'string')) ? [] : [`${place}.only: a list of names, together with "each"`]),
    ...(step.adds === undefined || mayAdd ? [] : [`${place}.adds: added steps cannot add more`]),
    ...Object.keys(step).filter((field) => !STEP_FIELDS.includes(field)).map((field) => `${place}: unknown field "${field}"`),
  ];
}

/**
 * The steps in the order they start, each with what is done before it.
 * @param {unknown[]} steps
 * @param {string[]} done
 * @returns {{step: Record<string, unknown>, place: string, before: string[]}[]}
 */
function laidOut(steps, done) {
  return steps.flatMap((raw, index) => {
    const idsOf = (/** @type {unknown} */ one) => (Array.isArray(fields(one).together) ? /** @type {unknown[]} */ (fields(one).together) : [one]).map((inner) => String(fields(inner).id)); // checked by isArray on the same value
    const before = [...done, ...steps.slice(0, index).flatMap(idsOf)];
    const { together } = fields(raw);
    if (!Array.isArray(together)) return [{ step: fields(raw), place: `steps[${index}]`, before }];
    return together.map((inner, inside) => ({ step: fields(inner), place: `steps[${index}].together[${inside}]`, before }));
  });
}

/**
 * @param {unknown} raw agents and steps
 * @param {Known} known
 * @param {boolean} [mayAdd]
 * @returns {string[]}
 */
function additionErrors(raw, known, mayAdd = false) {
  const { agents, steps } = fields(raw);
  if (!Array.isArray(steps) || !steps.length) return ['steps: needs at least one'];
  const rows = laidOut(steps, known.ids ?? []);
  const ids = [...(known.ids ?? []), ...rows.map(({ step }) => String(step.id))];
  const names = [...(known.agents ?? []), ...Object.keys(fields(agents))];
  return [
    ...agentErrors(agents, known),
    ...(rows.length > MOST.steps ? [`steps: at most ${MOST.steps}`] : []),
    ...(new Set(ids).size < ids.length ? ['steps: every step needs its own id'] : []),
    ...rows.flatMap(({ step, place, before }) => stepErrors(step, place, { kinds: known.kinds, agents: names, before, mayAdd })),
  ];
}

/**
 * @param {unknown} raw
 * @param {Known} known
 * @returns {string[]} nothing when the run may start
 */
function runErrors(raw, known) {
  const limits = fields(fields(raw).limits);
  const wrong = Object.entries(CEILING).filter(([name, most]) => !(typeof limits[name] === 'number' && limits[name] > 0 && limits[name] <= most));
  return [...wrong.map(([name, most]) => `limits.${name}: a number up to ${most}`), ...additionErrors(raw, known, true)];
}

module.exports = { runErrors, additionErrors, fields };
