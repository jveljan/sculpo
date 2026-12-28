'use strict';
// Saved scenes, one JSON file each in <home>/scenes. The newest KEEP stay.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

/** @typedef {{role: string, name: string, model?: string, state: 'working' | 'done' | 'repaired' | 'replaced', ms: number, tokens: number, note: string, calls?: import('./run/ask').Call[]}} Step role = the agent; replaced = the agent failed twice; a plain stand-in or only its correct pieces are shown */
/** @typedef {{id: string, title: string, brief: string, way?: 'fixed' | 'run' | 'free', at: string, state: 'building' | 'ready' | 'failed', problem: string, ms: number, scene: Record<string, unknown> | null, steps: Step[], team?: import('./pipeline').Team}} Saved team = what a free planner decided */
/** @typedef {{create: (start: {title: string, brief: string, way?: Saved['way']}) => Saved, save: (saved: Saved) => void, get: (id: string) => Saved | null, list: () => Saved[], remove: (id: string) => void}} Store */

const KEEP = 200;
const ID = /^[0-9a-f]{16}$/;

/**
 * @param {string} home
 * @returns {Store}
 */
function createStore(home) {
  const folder = path.join(home, 'scenes');
  fs.mkdirSync(folder, { recursive: true });
  const fileOf = (/** @type {string} */ id) => path.join(folder, `${id}.json`);
  const get = (/** @type {string} */ id) => {
    if (!ID.test(id)) return null;
    try { return /** @type {Saved} */ (JSON.parse(fs.readFileSync(fileOf(id), 'utf8'))); } catch { return null; } // only save() writes these files
  };
  const save = (/** @type {Saved} */ saved) => {
    fs.writeFileSync(`${fileOf(saved.id)}.new`, JSON.stringify(saved));
    fs.renameSync(`${fileOf(saved.id)}.new`, fileOf(saved.id));
  };
  const remove = (/** @type {string} */ id) => { if (ID.test(id)) fs.rmSync(fileOf(id), { force: true }); };
  const list = () => fs.readdirSync(folder).filter((name) => name.endsWith('.json')).flatMap((name) => get(name.slice(0, -5)) ?? []).toSorted((one, other) => other.at.localeCompare(one.at));
  return {
    get, save, list, remove,
    create: ({ title, brief, way }) => {
      list().slice(KEEP - 1).forEach((old) => remove(old.id));
      /** @type {Saved} */
      const saved = { id: crypto.randomBytes(8).toString('hex'), title, brief, ...(way ? { way } : {}), at: new Date().toISOString(), state: 'building', problem: '', ms: 0, scene: null, steps: [] };
      save(saved);
      return saved;
    },
  };
}

module.exports = { createStore };
