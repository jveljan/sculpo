'use strict';
// A scene made by a run (lib/run): the same work as pipeline.js, but written as data. `run` = the usual flow as a
// description. `free` = only the planner is given; it names the other agents and their steps itself.
const { runAgents } = require('./run/run');
const { additionErrors, fields } = require('./run/check-run');
const { freePlanner, LIMITS, MODELS } = require('./run-guide');
const { PLANNER, BUILDER, DIRECTOR } = require('./guide');
const { readPlan, partErrors, partWarnings, stageErrors, stageWarnings, settlePart, assemble, outlineOf } = require('./pipeline');

/** @typedef {import('./pipeline').PlannedPart} PlannedPart */
/** @typedef {import('./pipeline').Snapshot} Snapshot */
/** @typedef {import('./run/run').Kind} Kind */
/** @typedef {import('./run/check-run').Run} Run */
/** @typedef {{brief: string, ask: import('./run/run').AskModel, onChange: (snapshot: Snapshot) => void, now?: () => number, ready?: Record<string, Agent>}} Job ready = agents from earlier scenes, for the free planner */
/** @typedef {import('./run/check-run').Agent} Agent */
/** @typedef {import('./pipeline').Team} Team */
/** @typedef {{current: import('./pipeline').Progress | null, team: Team | null, ready: Record<string, Agent>}} Bench the scene as far as it is made, and who makes it */

/** @type {Run} */
const FLOW = {
  limits: LIMITS,
  agents: { planner: { model: 'decision' }, builder: { model: 'decision' }, director: { model: 'decision' } },
  steps: [
    { id: 'plan', ask: 'planner', makes: 'plan', needed: true },
    { together: [{ id: 'staging', ask: 'director', makes: 'staging' }, { id: 'parts', ask: 'builder', makes: 'part', each: 'plan.parts' }] },
  ],
};

/** @type {Run} */
const FREE = { limits: LIMITS, agents: { planner: { model: 'decision' } }, steps: [{ id: 'plan', ask: 'planner', makes: 'team-plan', needed: true, adds: true }] };

/**
 * What is wrong with the team a planner chose: the run's own rules, and that everything gets made.
 * @param {unknown} raw
 * @param {PlannedPart[]} parts
 * @param {string[]} [ready] names of agents from earlier scenes
 * @returns {string[]}
 */
function teamErrors(raw, parts, ready = []) {
  const { agents, steps } = fields(raw);
  const mistakes = additionErrors({ agents, steps }, { kinds: ['part', 'staging'], models: Object.keys(MODELS), agents: ['planner', ...ready], ids: ['plan'] });
  if (mistakes.length) return mistakes;
  const rows = /** @type {import('./run/check-run').RunStep[]} */ (steps).flatMap((step) => ('together' in step ? step.together : [step])); // additionErrors proved the shape
  const [building, names] = [rows.filter((step) => step.makes === 'part'), parts.map((part) => part.name)];
  const made = building.flatMap((step) => step.only ?? names);
  return [
    ...building.filter((step) => step.each !== 'plan.parts').map((step) => `step ${step.id}: "each" must be "plan.parts"`),
    ...made.filter((name) => !names.includes(name)).map((name) => `only: no part "${name}"`),
    ...names.filter((name) => !made.includes(name)).map((name) => `steps: nobody makes the part "${name}"`),
    ...(rows.some((step) => step.makes === 'staging') ? [] : ['steps: nobody makes the staging']),
  ];
}

/**
 * Who works on this scene: the agents the planner named, and the ready ones it chose.
 * @param {unknown} raw a checked plan
 * @param {import('./pipeline').Plan} plan
 * @param {Record<string, Agent>} ready
 * @returns {Team}
 */
function teamOf(raw, plan, ready) {
  const { agents, steps } = /** @type {import('./run/check-run').Addition} */ (raw); // teamErrors proved the shape
  const asked = steps.flatMap((step) => ('together' in step ? step.together : [step])).map((step) => step.ask);
  const reused = Object.keys(ready).filter((name) => asked.includes(name));
  return { agents: { ...agents, ...Object.fromEntries(reused.map((name) => [name, { model: ready[name].model, about: ready[name].about }])) }, reused, steps, parts: plan.parts, staging: plan.staging };
}

/**
 * How each thing of a scene is asked for, checked and kept.
 * @param {string} brief
 * @param {Bench} bench
 * @returns {Record<string, Kind>}
 */
function sceneKinds(brief, bench) {
  const progress = () => { if (!bench.current) throw new Error('there is no plan yet'); return bench.current; };
  const partOf = (/** @type {import('./run/run').Order} */ { entry }) => /** @type {PlannedPart} */ (progress().plan.parts.find((part) => part.name === entry?.name)); // entries come from this list
  const special = (/** @type {string} */ about) => (about ? `\n\nYour own task in this scene: ${about}` : '');
  const planner = (/** @type {string} */ guide, /** @type {(raw: unknown) => string[]} */ errorsIn, /** @type {(raw: unknown) => object} */ extra) => (/** @type {Kind} */ ({
    opening: '{', tokens: 8000, errorsIn, messages: () => [{ role: 'system', content: guide }, { role: 'user', content: brief }],
    settle: (raw, _order, errors) => {
      if (errors.length) return undefined;
      const { plan } = readPlan(raw);
      bench.current = { plan, parts: {}, stage: null };
      if (fields(raw).steps) bench.team = teamOf(raw, plan, bench.ready);
      return { ...plan, ...extra(raw) };
    },
  }));
  return {
    plan: planner(PLANNER, (raw) => readPlan(raw).errors, () => ({})),
    'team-plan': planner(freePlanner(bench.ready), (raw) => { const { plan, errors } = readPlan(raw); return errors.length ? errors : teamErrors(raw, plan.parts, Object.keys(bench.ready)); }, (raw) => ({ agents: fields(raw).agents, steps: fields(raw).steps })),
    part: {
      opening: '[', tokens: 8000, errorsIn: (raw) => partErrors(raw, progress().plan.materials), warningsIn: (raw) => partWarnings(raw, progress().plan.materials),
      messages: (order) => {
        const [part, earlier] = [partOf(order), progress().parts[partOf(order).name]];
        const wish = `Build only this part: "${part.name}", base ${part.base}, size ${JSON.stringify(part.size)}.`;
        return [{ role: 'system', content: BUILDER }, { role: 'user', content: `${outlineOf(brief, progress().plan)}${special(order.about)}\n\n${wish}${earlier ? `\nThis is the first version. Improve it and answer with the whole part:\n${JSON.stringify(earlier)}` : ''}` }];
      },
      settle: (raw, order, errors) => {
        const part = partOf(order);
        if (errors.length && progress().parts[part.name]) return progress().parts[part.name]; // a failed second version leaves the first
        progress().parts[part.name] = settlePart(raw, progress().plan, part);
        return progress().parts[part.name];
      },
    },
    staging: {
      opening: '{', tokens: 14000, errorsIn: (raw) => stageErrors(raw, progress().plan), warningsIn: (raw) => stageWarnings(raw, progress().plan),
      messages: ({ about }) => [{ role: 'system', content: DIRECTOR }, { role: 'user', content: `${outlineOf(brief, progress().plan)}${special(about)}${progress().stage ? `\n\nThis is the first version. Improve it and answer with the whole staging:\n${JSON.stringify(progress().stage)}` : ''}` }],
      settle: (raw, _order, errors) => { if (!errors.length) progress().stage = fields(raw); return progress().stage ?? undefined; },
    },
  };
}

/**
 * @param {Run} run
 * @returns {(job: Job) => Promise<Snapshot>}
 */
const sceneBy = (run) => async ({ brief, ask, onChange, now, ready = {} }) => {
  /** @type {Bench} */
  const bench = { current: null, team: null, ready };
  const snapshot = (/** @type {import('./run/run').Row[]} */ steps) => (bench.current ? { title: bench.current.plan.title, scene: assemble(bench.current), steps, ...(bench.team ? { team: bench.team } : {}) } : { title: '', scene: {}, steps });
  const { rows } = await runAgents({ run: { ...run, agents: { ...run.agents, ...ready } }, kinds: sceneKinds(brief, bench), models: Object.keys(MODELS), ask, now, onChange: (steps) => onChange(snapshot(steps)) });
  return snapshot(rows);
};

module.exports = { makeByRun: sceneBy(FLOW), makeByFreeRun: sceneBy(FREE), teamErrors };
