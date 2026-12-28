'use strict';
// What the owner learns from the public MCP server (docs/MCP.md says all of it to visitors): numbers per day, the scenes of
// the last 30 days, and feedback that people chose to send. Never who it was: no addresses, no names, no ids of people.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

/** @typedef {{day: string, shown: number, refused: number, apps: Record<string, number>, mistakes: Record<string, number>}} Day apps = starts per AI app; mistakes = how often each kind was made */
/** @typedef {{id: string, at: string, title: string, errors: string[], scene: unknown}} Seen errors is empty for a scene that was shown */
/** @typedef {{at: string, title: string, text: string}} Feedback */
/** @typedef {{app: (name: unknown) => void, scene: (given: {title: unknown, scene: unknown, errors: string[]}) => void, feedback: (given: {title: unknown, text: string}) => boolean, read: () => {days: Day[], feedback: Feedback[], scenes: Omit<Seen, 'scene'>[]}, find: (id: string) => Seen | null}} Visits feedback answers false when today's list is full */

const KEEP_DAYS = Object.freeze({ scenes: 30, feedback: 180 });
const MOST_BYTES = Object.freeze({ scenes: 20e6, feedback: 1e6 }); // per day, so that nobody can fill the disk
const MOST_KINDS = 40;
const LISTED = 200;
const DAY_MS = 86400000;
const FIELDS = 'size|shape|material|turned|thick|tube|outline|of|count|step|repeat|id|part|on|who|at|turn|from|to|ease|for|color|rough|metal|glow|round|blend|op|scale|spin';

const dayOf = (/** @type {Date} */ date) => date.toISOString().slice(0, 10);
const wordsOf = (/** @type {unknown} */ value, /** @type {number} */ most) => (typeof value === 'string' ? value.trim().slice(0, most) : '');

/**
 * What kind of mistake it was, without anything the visitor named: "parts.cake[2].size: … got [1]" becomes "size: …".
 * @param {string} error
 * @returns {string}
 */
function kindOf(error) {
  const cut = error.indexOf(': ');
  const [place, words] = [error.slice(0, Math.max(0, cut)), error.slice(cut + 2)];
  const field = new RegExp(`\\.(${FIELDS})(\\[\\d+\\])*$`).exec(place)?.[1];
  const plain = words.replace(/, got .*$/s, '').replace(/ ?\(known: .*$/s, '').replace(/, has \d+.*$/s, '');
  const kept = /^unknown field "[a-z]{1,16}"$/i.test(plain) ? plain : plain.replace(/"(?!#rrggbb")[^"]*"/g, '"…"');
  return `${field ? `${field}: ` : ''}${kept}`.slice(0, 160);
}

/**
 * @param {Record<string, number>} counts
 * @param {string} name
 * @returns {void}
 */
const add = (counts, name) => { if (Object.hasOwn(counts, name) || Object.keys(counts).length < MOST_KINDS) counts[name] = (counts[name] ?? 0) + 1; };

/**
 * @param {string} home
 * @param {() => Date} [now]
 * @returns {Visits}
 */
function createVisits(home, now = () => new Date()) {
  const folder = path.join(home, 'visits');
  fs.mkdirSync(folder, { recursive: true });
  const daysFile = path.join(folder, 'days.json');
  /** @type {Day[]} only this module writes the file */
  const days = fs.existsSync(daysFile) ? JSON.parse(fs.readFileSync(daysFile, 'utf8')) : [];
  const filesOf = (/** @type {string} */ kind) => fs.readdirSync(folder).filter((name) => name.startsWith(`${kind}-`)).toSorted().reverse();
  const clean = () => Object.entries(KEEP_DAYS).forEach(([kind, most]) => {
    const oldest = dayOf(new Date(now().getTime() - most * DAY_MS));
    filesOf(kind).filter((name) => name.slice(kind.length + 1, kind.length + 11) < oldest).forEach((name) => fs.rmSync(path.join(folder, name), { force: true }));
  });
  const count = (/** @type {(day: Day) => void} */ change) => {
    const day = dayOf(now());
    if (days[days.length - 1]?.day !== day) { days.push({ day, shown: 0, refused: 0, apps: {}, mistakes: {} }); clean(); }
    change(days[days.length - 1]);
    fs.writeFileSync(`${daysFile}.new`, JSON.stringify(days));
    fs.renameSync(`${daysFile}.new`, daysFile);
  };
  const keep = (/** @type {'scenes' | 'feedback'} */ kind, /** @type {Record<string, unknown>} */ row) => {
    const file = path.join(folder, `${kind}-${dayOf(now())}.jsonl`);
    const line = `${JSON.stringify(row)}\n`;
    if ((fs.existsSync(file) ? fs.statSync(file).size : 0) + line.length > MOST_BYTES[kind]) return false;
    fs.appendFileSync(file, line);
    return true;
  };
  const linesOf = (/** @type {string} */ name) => fs.readFileSync(path.join(folder, name), 'utf8').split('\n').filter(Boolean).reverse(); // newest first
  const newest = (/** @type {string} */ kind) => filesOf(kind).reduce((/** @type {any[]} */ found, name) => (found.length < LISTED ? [...found, ...linesOf(name).slice(0, LISTED - found.length).map((line) => JSON.parse(line))] : found), []);
  clean();
  setInterval(clean, DAY_MS / 4).unref(); // also on days without visitors
  return {
    app: (name) => count((day) => add(day.apps, wordsOf(name, 40).replace(/[^\w .-]/g, '') || 'unknown')),
    scene: ({ title, scene, errors }) => {
      count((day) => { day[errors.length ? 'refused' : 'shown'] += 1; [...new Set(errors.map(kindOf))].forEach((kind) => add(day.mistakes, kind)); });
      keep('scenes', { id: crypto.randomBytes(8).toString('hex'), at: now().toISOString(), title: wordsOf(title, 120) || 'Untitled', errors: errors.slice(0, 20), scene });
    },
    feedback: ({ title, text }) => keep('feedback', { at: now().toISOString(), title: wordsOf(title, 120), text }),
    read: () => ({ days: days.slice(-30).reverse(), feedback: newest('feedback'), scenes: newest('scenes').map(({ scene: _, ...row }) => row) }),
    find: (id) => {
      for (const name of filesOf('scenes')) { // one day at a time: a month can be 600 MB
        const line = linesOf(name).find((one) => one.startsWith(`{"id":"${id}"`));
        if (line) return JSON.parse(line);
      }
      return null;
    },
  };
}

module.exports = { createVisits, kindOf, KEEP_DAYS };
