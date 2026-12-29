'use strict';
// From one sentence to a scene: a planner, then one builder per part and the director, all at the same time. Every answer
// goes through the core's checker; an answer with errors or warnings gets one repair call, and what is still wrong is left out.
// After each answer `onChange` gets a scene that can be drawn: parts that are not there yet stand in as plain blocks.
const { checkScene, LIMITS } = require('../../src/scene.js');
const { reviewScene } = require('../../src/review.js');
const { solidBox } = require('../../src/shape/field.js');
const { resized } = require('../../src/shape/resize.js');
const { PLANNER, BUILDER, DIRECTOR } = require('./guide');
const { askChecked, jsonIn, orFailed } = require('./run/ask');

/** @typedef {import('./store').Step} Step */
/** @typedef {import('./run/ask').Message} Message */
/** @typedef {import('./run/ask').Answer} Answer */
/** @typedef {import('./run/ask').Checked} Checked */
/** @typedef {(role: Step['role'], messages: Message[]) => Promise<Answer>} Ask one model call */
/** @typedef {{name: string, base: 'ground' | 'middle', size: [number, number, number], what: string}} PlannedPart base = what lies at y = 0 */
/** @typedef {Record<string, unknown>} Raw */
/** @typedef {{title: string, materials: Raw, parts: PlannedPart[], staging: string}} Plan */
/** @typedef {{plan: Plan, parts: Record<string, unknown[]>, stage: Raw | null}} Progress */
/** @typedef {{agents: Record<string, import('./run/check-run').Agent>, reused: string[], steps: import('./run/check-run').RunStep[], parts: PlannedPart[], staging: string}} Team what a free planner decided; reused = agents from earlier scenes */
/** @typedef {{title: string, scene: Raw, steps: Step[], team?: Team}} Snapshot */
/** @typedef {(role: Step['role'], name: string) => (outcome: Checked) => void} Begin starts a step; call the result when it ends */

const MOST_PARTS = 12;
const WAITING = '(waiting)'; // material of a stand-in block
const PLAIN = { color: '#a9b0ba', rough: 0.9 };

/**
 * @param {unknown} value
 * @returns {Raw}
 */
const fields = (value) => (value !== null && typeof value === 'object' && !Array.isArray(value) ? Object.fromEntries(Object.entries(value)) : {});

/**
 * @param {unknown} raw
 * @returns {{plan: Plan, errors: string[]}}
 */
function readPlan(raw) {
  const given = fields(raw);
  const materials = fields(given.materials);
  const rows = Array.isArray(given.parts) ? given.parts.slice(0, MOST_PARTS).map(fields) : [];
  const side = (/** @type {unknown} */ value) => (typeof value === 'number' && value > 0 && value <= 100 ? value : 1);
  /** @type {PlannedPart[]} */
  const parts = rows.map((row, index) => {
    const size = Array.isArray(row.size) ? row.size : [];
    return { name: typeof row.name === 'string' && row.name ? row.name : `part-${index + 1}`, base: row.base === 'middle' ? 'middle' : 'ground', size: [side(size[0]), side(size[1]), side(size[2])], what: String(row.what ?? '') };
  });
  const errors = [
    ...checkScene({ materials }).errors, ...(Object.keys(materials).length ? [] : ['materials: needs at least one']), ...(parts.length ? [] : ['parts: needs at least one']),
    ...(new Set(parts.map((part) => part.name)).size < parts.length ? ['parts: every part needs its own name'] : []),
  ];
  return { plan: { title: String(given.title ?? 'Untitled scene').slice(0, 120), materials, parts, staging: String(given.staging ?? '') }, errors };
}

/**
 * @param {unknown} primitives
 * @param {Raw} materials
 * @returns {string[]}
 */
const partErrors = (primitives, materials) => (Array.isArray(primitives) ? checkScene({ materials, parts: { part: primitives } }).errors : ['the answer is not a JSON list of entries']);

/**
 * What is probably wrong in a correct part: pieces that almost touch the rest.
 * @param {unknown} primitives
 * @param {Raw} materials
 * @returns {string[]}
 */
const partWarnings = (primitives, materials) => reviewScene({ materials, parts: { part: primitives } });

/**
 * A block of the planned size, shown until (or instead of) the real part.
 * @param {PlannedPart} part
 * @returns {unknown[]}
 */
const standIn = ({ base, size }) => [{ shape: 'box', size, round: Math.min(...size) * 0.2, at: [0, base === 'ground' ? size[1] / 2 : 0, 0], material: WAITING }];

/**
 * The materials that entries name, also inside groups and repeats.
 * @param {unknown} entries
 * @returns {string[]}
 */
const materialsIn = (entries) => (Array.isArray(entries) ? entries.map(fields).flatMap(({ material, group, of }) => [...(typeof material === 'string' ? [material] : []), ...materialsIn(group), ...materialsIn(of)]) : []);

/**
 * Give a built part its planned size and put its base at y = 0, so that the director's numbers are right: builders come
 * close, but a tower on a rock that is 20 cm lower than planned floats. Flat parts follow their width, others their height.
 * @param {unknown[]} primitives correct ones
 * @param {PlannedPart} part
 * @returns {Raw[]}
 */
function fitToPlan(primitives, { base, size }) {
  const parsed = checkScene({ materials: Object.fromEntries(materialsIn(primitives).map((name) => [name, {}])), parts: { part: primitives } }).scene.parts.part;
  const { middle, half } = solidBox(parsed);
  const axis = size[1] >= 0.4 * Math.max(...size) ? 1 : size[0] >= size[2] ? 0 : 2;
  const scale = Math.min(2, Math.max(0.5, size[axis] / (2 * half[axis])));
  return resized(primitives, { scale, lift: ((base === 'ground' ? half[1] : 0) - middle[1]) * scale });
}

/**
 * A staging with blocks in place of the parts.
 * @param {Raw} stage
 * @param {Plan} plan
 * @returns {Raw}
 */
const onBlocks = ({ light, things, camera, cues }, plan) => ({ materials: { [WAITING]: PLAIN }, parts: Object.fromEntries(plan.parts.map((part) => [part.name, standIn(part)])), light, things, camera, cues });

/**
 * The director's answer, checked against blocks in place of the parts.
 * @param {unknown} raw
 * @param {Plan} plan
 * @returns {string[]}
 */
function stageErrors(raw, plan) {
  const stage = fields(raw);
  if (!Array.isArray(stage.things) || stage.things.length === 0) return ['things: needs at least one'];
  const { light: _light, things: _things, camera: _camera, cues: _cues, ...others } = stage;
  return [...Object.keys(others).map((name) => `unknown field "${name}"`), ...checkScene(onBlocks(stage, plan)).errors];
}

/**
 * What is probably wrong in a correct staging, measured with blocks of the planned sizes: things in the ground, sideways or tiny.
 * @param {unknown} raw
 * @param {Plan} plan
 * @returns {string[]}
 */
const stageWarnings = (raw, plan) => reviewScene(onBlocks(fields(raw), plan));

/**
 * Everything side by side, until the director has answered.
 * @param {PlannedPart[]} parts
 * @returns {Raw}
 */
function lineUp(parts) {
  const gap = 0.4;
  const wide = (/** @type {PlannedPart[]} */ some) => some.reduce((sum, part) => sum + part.size[0] + gap, 0);
  const [total, tall] = [wide(parts) - gap, Math.max(...parts.map((part) => part.size[1]))];
  return {
    things: parts.map((part, index) => ({ id: part.name === 'camera' ? 'camera part' : part.name, part: part.name, at: [wide(parts.slice(0, index)) - total / 2 + part.size[0] / 2, 0, 0] })),
    camera: { look: [0, tall / 2, 0], orbit: 20, tilt: 16, distance: Math.min(400, Math.max(total, tall) * 1.7 + 2), fov: 38 },
  };
}

/**
 * The scene as far as it is known.
 * @param {Progress} progress
 * @returns {Raw}
 */
function assemble({ plan, parts, stage }) {
  const shown = Object.fromEntries(plan.parts.map((part) => [part.name, parts[part.name] ?? standIn(part)]));
  const waits = JSON.stringify(shown).includes(WAITING);
  return { materials: { ...plan.materials, ...(waits ? { [WAITING]: PLAIN } : {}) }, parts: shown, ...(stage ?? lineUp(plan.parts)) };
}

/**
 * @param {string} brief
 * @param {Plan} plan
 * @returns {string} what builders and director read
 */
const outlineOf = (brief, plan) => `The scene: ${brief}\nTitle: ${plan.title}\nMaterials: ${JSON.stringify(plan.materials)}\nParts, with base and size [width, height, depth]:\n${plan.parts.map((part) => `- ${part.name}, base ${part.base}, ${JSON.stringify(part.size)}: ${part.what}`).join('\n')}\nStaging: ${plan.staging}`;

/**
 * What is kept of a builder's answer: its correct entries, as many as a part may have, or a block when nothing solid is left.
 * @param {unknown} raw
 * @param {Plan} plan
 * @param {PlannedPart} part
 * @returns {unknown[]}
 */
function settlePart(raw, plan, part) {
  /** @type {unknown[]} */
  const none = [];
  const good = Array.isArray(raw) ? raw.slice(0, 2 * LIMITS.solids).reduce((kept, entry) => (partErrors([...kept, entry], plan.materials).length ? kept : [...kept, entry]), none) : [];
  return good.some((primitive) => (fields(primitive).op ?? 'add') === 'add') ? fitToPlan(good, part) : standIn(part);
}

/**
 * Build one part.
 * @param {{ask: Ask, begin: Begin, plan: Plan, outline: string, part: PlannedPart}} job
 * @returns {Promise<unknown[]>}
 */
async function buildPart({ ask, begin, plan, outline, part }) {
  const end = begin('builder', part.name);
  const errorsIn = (/** @type {unknown} */ raw) => partErrors(raw, plan.materials);
  const built = await orFailed(askChecked({ ask: (messages) => ask('builder', messages), opening: '[', errorsIn, warningsIn: (raw) => partWarnings(raw, plan.materials),
    messages: [{ role: 'system', content: BUILDER }, { role: 'user', content: `${outline}\n\nBuild only this part: "${part.name}", base ${part.base}, size ${JSON.stringify(part.size)}.` }] }));
  end(built);
  return settlePart(built.raw, plan, part);
}

/**
 * Place, light and move everything. Null when it failed twice; then the parts stay side by side.
 * @param {{ask: Ask, begin: Begin, plan: Plan, outline: string}} job
 * @returns {Promise<Raw | null>}
 */
async function directScene({ ask, begin, plan, outline }) {
  const end = begin('director', 'staging');
  const staged = await orFailed(askChecked({ ask: (messages) => ask('director', messages), opening: '{', errorsIn: (raw) => stageErrors(raw, plan), warningsIn: (raw) => stageWarnings(raw, plan),
    messages: [{ role: 'system', content: DIRECTOR }, { role: 'user', content: outline }] }));
  end(staged);
  return staged.errors.length ? null : fields(staged.raw);
}

/**
 * Make a scene. Fails only when there is no plan; a part or a staging that fails twice is replaced and named in its step.
 * @param {{brief: string, ask: Ask, onChange: (snapshot: Snapshot) => void, now?: () => number}} job
 * @returns {Promise<Snapshot>}
 */
async function makeScene({ brief, ask, onChange, now = Date.now }) {
  /** @type {Step[]} */
  const steps = [];
  /** @type {Begin} */
  const begin = (role, name) => {
    const began = now();
    /** @type {Step} */
    const step = { role, name, state: 'working', ms: 0, tokens: 0, note: '' };
    steps.push(step);
    return ({ errors, tokens, repaired, calls }) => {
      Object.assign(step, { ms: now() - began, tokens, calls, note: (errors.length ? errors : repaired).slice(0, 3).join('; '), state: errors.length ? 'replaced' : repaired.length ? 'repaired' : 'done' });
    };
  };
  const endPlan = begin('planner', 'plan');
  onChange({ title: '', scene: {}, steps });
  const planned = await askChecked({ ask: (messages) => ask('planner', messages), opening: '{', errorsIn: (raw) => readPlan(raw).errors, messages: [{ role: 'system', content: PLANNER }, { role: 'user', content: brief }] });
  endPlan(planned);
  if (planned.errors.length) throw new Error(`no usable plan: ${planned.errors[0]}`);
  const { plan } = readPlan(planned.raw);
  const outline = outlineOf(brief, plan);
  /** @type {Progress} */
  const progress = { plan, parts: {}, stage: null };
  const snapshot = () => ({ title: plan.title, scene: assemble(progress), steps });
  const work = [
    directScene({ ask, begin, plan, outline }).then((stage) => { progress.stage = stage; onChange(snapshot()); }),
    ...plan.parts.map(async (part) => { progress.parts[part.name] = await buildPart({ ask, begin, plan, outline, part }); onChange(snapshot()); }),
  ];
  onChange(snapshot());
  await Promise.all(work);
  return snapshot();
}

module.exports = { makeScene, readPlan, jsonIn, fitToPlan, partErrors, partWarnings, stageErrors, stageWarnings, settlePart, assemble, outlineOf };
