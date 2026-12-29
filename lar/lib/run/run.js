'use strict';
// Runs a description (check-run.js): temporary agents, one model call each, side by side where the description says so.
// It knows nothing about what is made: `kinds` says how to ask for a thing, how to check it and what to keep of it.
// Nothing here touches Domus or files; the caller passes the model call in and gets every change out.
const { askChecked, orFailed } = require('./ask');
const { createPurse } = require('./limits');
const { runErrors, additionErrors } = require('./check-run');

/** @typedef {import('./ask').Message} Message */
/** @typedef {import('./check-run').Run} Run */
/** @typedef {import('./check-run').AskStep} AskStep */
/** @typedef {import('./check-run').RunStep} RunStep */
/** @typedef {import('./check-run').Agent} Agent */
/** @typedef {{role: string, name: string, model: string, state: 'working' | 'done' | 'repaired' | 'replaced', ms: number, tokens: number, note: string, calls?: import('./ask').Call[]}} Row one agent at work; replaced = it failed, something simpler stands in */
/** @typedef {{name: string} & Record<string, unknown>} Entry one entry of an `each` list */
/** @typedef {{about: string, entry: Entry | null}} Order what one call is about */
/** @typedef {{opening: '{' | '[', tokens: number, messages: (order: Order) => Message[], errorsIn: (raw: unknown, order: Order) => string[], warningsIn?: (raw: unknown, order: Order) => string[], settle: (raw: unknown, order: Order, errors: string[]) => unknown}} Kind tokens = what one call usually takes; warningsIn = what is probably wrong in a correct answer; settle keeps what is good and returns the result, undefined when there is none */
/** @typedef {(role: string, messages: Message[], how: {model: string, signal: AbortSignal}) => Promise<import('./ask').Answer>} AskModel */
/** @typedef {{run: Run, kinds: Record<string, Kind>, models: string[], ask: AskModel, onChange: (rows: Row[]) => void, now?: () => number}} Job */
/** @typedef {{rows: Row[], results: Record<string, unknown>, tokens: number, agents: number}} Outcome */

/**
 * The entries a step works on: the list an earlier step made, or one call without an entry.
 * @param {AskStep} step
 * @param {Record<string, unknown>} results
 * @returns {(Entry | null)[]}
 */
function entriesOf({ each, only }, results) {
  if (!each) return [null];
  const [id, field] = each.split('.');
  const list = Object(results[id])[field];
  const entries = /** @type {Entry[]} */ (Array.isArray(list) ? list.filter((entry) => typeof entry?.name === 'string') : []); // the filter proves the name
  return only ? entries.filter((entry) => only.includes(entry.name)) : entries;
}

/**
 * @param {Row[]} rows
 * @param {{role: string, name: string, model: string}} who
 * @param {() => number} now
 * @returns {(outcome: import('./ask').Checked) => void} call it when the agent is done
 */
function beginRow(rows, who, now) {
  const began = now();
  /** @type {Row} */
  const row = { ...who, state: 'working', ms: 0, tokens: 0, note: '' };
  rows.push(row);
  return ({ errors, tokens, repaired, calls }) => {
    Object.assign(row, { ms: now() - began, tokens, calls, note: (errors.length ? errors : repaired).slice(0, 3).join('; '), state: errors.length ? 'replaced' : repaired.length ? 'repaired' : 'done' });
  };
}

/**
 * Run a description to its end. Throws when the description is wrong or a needed step brings nothing.
 * @param {Job} job
 * @returns {Promise<Outcome>}
 */
async function runAgents({ run, kinds, models, ask, onChange, now = Date.now }) {
  const wrong = runErrors(run, { kinds: Object.keys(kinds), models });
  if (wrong.length) throw new Error(`the run is not right: ${wrong.slice(0, 5).join('; ')}`);
  const purse = createPurse(run.limits);
  /** @type {Row[]} */
  const rows = [];
  /** @type {Map<string, Agent>} */
  const agents = new Map(Object.entries(run.agents));
  /** @type {Record<string, unknown>} */
  const results = {};

  /**
   * One agent makes one thing.
   * @param {AskStep} step
   * @param {Entry | null} entry
   * @returns {Promise<unknown>}
   */
  const makeOne = async (step, entry) => {
    const { model, about = '' } = /** @type {Agent} */ (agents.get(step.ask)); // the check proves the name
    const [kind, order] = [kinds[step.makes], { about, entry }];
    const end = beginRow(rows, { role: step.ask, name: entry?.name ?? step.id, model }, now);
    const held = purse.reserve(kind.tokens);
    onChange(rows);
    const checked = typeof held === 'string' ? { raw: undefined, errors: [held], tokens: 0, repaired: [], calls: [] } : await orFailed(askChecked({
      ask: (messages) => ask(step.ask, messages, { model, signal: purse.signal }), messages: kind.messages(order), opening: kind.opening,
      errorsIn: (raw) => kind.errorsIn(raw, order), warningsIn: (raw) => kind.warningsIn?.(raw, order) ?? [], mayRepair: held.more,
    }));
    if (typeof held !== 'string') held.release(checked.tokens);
    end(checked);
    const made = kind.settle(checked.raw, order, checked.errors);
    onChange(rows);
    if (step.needed && made === undefined) throw new Error(`no usable ${step.id}: ${checked.errors[0]}`);
    return made;
  };

  /**
   * @param {AskStep} step
   * @returns {Promise<void>}
   */
  const doStep = async (step) => {
    const entries = entriesOf(step, results);
    const made = await Promise.all(entries.map((entry) => makeOne(step, entry)));
    results[step.id] = step.each ? Object.fromEntries(entries.map((entry, index) => [entry?.name, made[index]])) : made[0];
    if (step.adds) await addWork(step.id);
  };

  /**
   * Take in the agents and steps a planner wrote, and do them.
   * @param {string} id of the planner's step
   * @returns {Promise<void>}
   */
  const addWork = async (id) => {
    const added = /** @type {import('./check-run').Addition} */ (results[id]); // checked in the next line, before any use
    const mistakes = additionErrors(added, { kinds: Object.keys(kinds), models, agents: [...agents.keys()], ids: Object.keys(results) });
    if (mistakes.length) throw new Error(`the added work is not right: ${mistakes.slice(0, 5).join('; ')}`);
    Object.entries(added.agents ?? {}).forEach(([name, agent]) => agents.set(name, agent));
    await doSteps(added.steps);
  };

  /**
   * @param {RunStep[]} steps
   * @returns {Promise<void>}
   */
  const doSteps = async (steps) => {
    for (const step of steps) await ('together' in step ? Promise.all(step.together.map(doStep)) : doStep(step));
  };

  await doSteps(run.steps);
  return { rows, results, ...purse.report() };
}

module.exports = { runAgents, entriesOf };
