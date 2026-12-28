'use strict';
// The scenes being made right now: saves every change and tells the pages that are looking. The one place with that state.
const { makeScene } = require('./pipeline');
const { makeByRun, makeByFreeRun } = require('./scene-run');

/** @typedef {import('./store').Saved} Saved */
/** @typedef {(saved: Saved) => void} Watcher */
/** @typedef {{start: (brief: string, way?: keyof typeof WAYS) => Saved, watch: (id: string, watcher: Watcher) => () => void}} Makes */

const MOST_AT_ONCE = 3;
/** fixed = the pipeline; run = the same work as a description; free = the planner chooses its own agents and steps */
const WAYS = Object.freeze({ fixed: makeScene, run: makeByRun, free: makeByFreeRun });

/**
 * @param {Record<string, import('./shelf').Kept>} kept
 * @returns {Record<string, import('./run/check-run').Agent>} without what only the shelf needs
 */
const agentsOf = (kept) => Object.fromEntries(Object.entries(kept).map(([name, { model, about }]) => [name, { model, about }]));

/**
 * The agents of a team whose every answer could be used.
 * @param {import('./pipeline').Team} team
 * @param {import('./store').Step[]} steps
 * @returns {Record<string, import('./run/check-run').Agent>}
 */
const goodOnes = ({ agents }, steps) => Object.fromEntries(Object.entries(agents).filter(([name]) => steps.some((step) => step.role === name) && !steps.some((step) => step.role === name && step.state === 'replaced')));

/**
 * @param {{store: import('./store').Store, shelf: import('./shelf').Shelf, ask: import('./run/run').AskModel & import('./pipeline').Ask}} parts
 * @returns {Makes}
 */
function createMakes({ store, shelf, ask }) {
  /** @type {Map<string, Set<Watcher>>} */
  const watchers = new Map();
  /** @type {Set<string>} */
  const running = new Set();
  // A scene that was being made when the Lar stopped will never finish.
  store.list().filter((saved) => saved.state === 'building').forEach((saved) => store.save({ ...saved, state: 'failed', problem: 'The app stopped while this scene was being made.' }));

  const tell = (/** @type {Saved} */ saved) => {
    if (store.get(saved.id)) store.save(saved); // a scene deleted while it was being made stays deleted
    watchers.get(saved.id)?.forEach((watcher) => watcher(saved));
  };

  return {
    start: (brief, way = 'fixed') => {
      if (running.size >= MOST_AT_ONCE) throw new Error(`${MOST_AT_ONCE} scenes are being made already; try again when one is ready`);
      const began = Date.now();
      const saved = store.create({ title: brief.slice(0, 60), brief, way });
      running.add(saved.id);
      const change = (/** @type {import('./pipeline').Snapshot} */ { title, scene, steps, team }) => {
        Object.assign(saved, { title: title || saved.title, steps, ...(team ? { team } : {}), ms: Date.now() - began, scene: Object.keys(scene).length ? scene : null });
        tell(saved);
      };
      const fail = (/** @type {Error} */ problem) => {
        Object.assign(saved, { state: 'failed', problem: problem.message, ms: Date.now() - began });
        tell(saved);
      };
      WAYS[way]({ brief, ask, onChange: change, ...(way === 'free' ? { ready: agentsOf(shelf.list()) } : {}) }).then((done) => { saved.state = 'ready'; change(done); if (done.team) shelf.keep(goodOnes(done.team, done.steps)); }).catch(fail)
        .catch((problem) => console.error(`make ${saved.id}: ${problem.message}`)).finally(() => running.delete(saved.id));
      return saved;
    },
    watch: (id, watcher) => {
      const looking = watchers.get(id) ?? new Set();
      watchers.set(id, looking.add(watcher));
      return () => { looking.delete(watcher); if (!looking.size) watchers.delete(id); };
    },
  };
}

module.exports = { createMakes, WAYS };
