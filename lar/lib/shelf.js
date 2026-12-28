'use strict';
// Agents that did good work, kept in <home>/agents.json so that a later planner can use them again by name.
const fs = require('node:fs');
const path = require('node:path');

/** @typedef {import('./run/check-run').Agent} Agent */
/** @typedef {Agent & {uses: number}} Kept uses = scenes it worked on */
/** @typedef {{list: () => Record<string, Kept>, keep: (agents: Record<string, Agent>) => void}} Shelf */

const MOST = 8; // the last used ones stay; every one of them costs the planner some reading

/**
 * @param {string} home
 * @returns {Shelf}
 */
function createShelf(home) {
  const file = path.join(home, 'agents.json');
  const list = () => {
    try { return /** @type {Record<string, Kept>} */ (JSON.parse(fs.readFileSync(file, 'utf8'))); } catch { return {}; } // only keep() writes this file
  };
  return {
    list,
    keep: (agents) => {
      const before = list();
      const used = Object.entries(agents).map(([name, agent]) => [name, { ...agent, uses: (before[name]?.uses ?? 0) + 1 }]);
      const others = Object.entries(before).filter(([name]) => !Object.hasOwn(agents, name));
      fs.mkdirSync(home, { recursive: true });
      fs.writeFileSync(`${file}.new`, JSON.stringify(Object.fromEntries([...used, ...others].slice(0, MOST)), null, 1));
      fs.renameSync(`${file}.new`, file);
    },
  };
}

module.exports = { createShelf };
