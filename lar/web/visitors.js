// The owner's page about the public MCP server: feedback, numbers, mistakes and the latest scenes. Everything visitors wrote
// is set as text, never as HTML.
import { SculpoScene } from './element.js';

/** @typedef {{day: string, shown: number, refused: number, apps: Record<string, number>, mistakes: Record<string, number>}} Day */
/** @typedef {{days: Day[], feedback: {at: string, title: string, text: string}[], scenes: {id: string, at: string, title: string, errors: string[]}[]}} Read */

const part = (/** @type {string} */ id) => {
  const found = document.getElementById(id);
  if (!found) throw new Error(`the page has no ${id}`);
  return found;
};
const stage = part('stage');

/**
 * @param {string} tag
 * @param {(Node | string)[]} inside
 * @param {string} [look]
 * @returns {HTMLElement}
 */
function make(tag, inside, look = '') {
  const node = document.createElement(tag);
  node.className = look;
  node.append(...inside);
  return node;
}

const when = (/** @type {string} */ at) => new Date(at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
const fill = (/** @type {string} */ id, /** @type {HTMLElement[]} */ rows) => { part(id).replaceChildren(...(rows.length ? rows : [make('li', ['Nothing yet.'], 'quiet')])); };
const listed = (/** @type {Record<string, number>} */ counts) => Object.entries(counts).toSorted((one, other) => other[1] - one[1]);

/**
 * The mistakes of all days together.
 * @param {Day[]} days
 * @returns {Record<string, number>}
 */
const together = (days) => days.flatMap((day) => Object.entries(day.mistakes)).reduce((/** @type {Record<string, number>} */ sum, [kind, times]) => ({ ...sum, [kind]: (sum[kind] ?? 0) + times }), {});

const MOST_SENT = 20000; // characters of a refused scene on the page

/**
 * The picture of a scene that was shown. For one that was refused: its mistakes, and what was sent, never the picture before it.
 * @param {string} id
 * @returns {Promise<void>}
 */
async function look(id) {
  const response = await fetch(`api/visits/${id}`);
  const seen = await response.json();
  const refused = response.ok && seen.errors.length > 0;
  stage.hidden = !response.ok || refused;
  part('sent').hidden = !refused;
  if (!response.ok || !(stage instanceof SculpoScene)) { part('notes').textContent = 'This scene is gone.'; return; }
  if (!refused) stage.scene = seen.scene;
  part('sent').textContent = refused ? (JSON.stringify(seen.scene, null, 1) ?? 'No scene was sent.').slice(0, MOST_SENT) : '';
  part('notes').textContent = [seen.title, ...(refused ? ['The visitor saw no picture. The AI got these mistakes back:'] : []), ...seen.errors].join('\n');
  part('notes').scrollIntoView({ block: 'center' });
}

/**
 * @param {Read['scenes'][number]} scene
 * @returns {HTMLElement}
 */
function sceneLine({ id, at, title, errors }) {
  const button = make('button', [title]);
  button.addEventListener('click', () => { look(id); });
  return make('li', [button, make('p', [`${when(at)}${errors.length ? ` · not shown: ${errors[0]}` : ''}`], 'quiet')]);
}

/** @type {Read} our own API */
const { days, feedback, scenes } = await (await fetch('api/visits')).json();
fill('feedback', feedback.map(({ at, title, text }) => make('li', [text, make('p', [[when(at), title].filter(Boolean).join(' · ')], 'quiet')])));
part('days').replaceChildren(...days.map(({ day, shown, refused, apps }) => make('tr', [day, String(shown), String(refused), listed(apps).map(([name, times]) => `${name} ${times}`).join(', ')].map((text) => make('td', [text])))));
fill('mistakes', listed(together(days)).slice(0, 15).map(([kind, times]) => make('li', [`${times} × ${kind}`])));
fill('scenes', scenes.map(sceneLine));
