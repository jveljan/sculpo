// The comparison: five sentences, five teams, and what every agent made. The runs are saved data (compare.json).
import { checkScene } from '../src/scene.js';
import { solidBox } from '../src/field.js';
import { createStage, find } from './stage.js';

/** @typedef {{name: string, ms: number, tokens: number, state: string}} Made */
/** @typedef {{name: string, model: string, about: string, again: boolean, made: Made[]}} Worker again = it was named in an earlier scene */
/** @typedef {{scene: string, team: string, title: string, brief: string, ms: number, tokens: number, cost: number, workers: Worker[], data: Record<string, Record<string, unknown>>}} Run */
/** @typedef {{teams: Record<string, string>, runs: Run[]}} Saved */
/** @typedef {(tag: string, text?: string, className?: string) => HTMLElement} Make */

const seconds = (/** @type {number} */ ms) => `${Math.round(ms / 1000).toLocaleString('en')} s`;
const tokens = (/** @type {number} */ count) => `${Math.round(count / 1000).toLocaleString('en')}k tokens`;
const money = (/** @type {number} */ dollars) => `$${dollars.toFixed(dollars < 0.1 ? 3 : 2)}`;
const total = (/** @type {Run[]} */ runs, /** @type {'ms' | 'tokens' | 'cost'} */ name) => runs.reduce((sum, run) => sum + run[name], 0);

/**
 * @param {Saved} saved
 * @param {Make} make
 * @returns {HTMLElement[]} the rows of the table
 */
function totals({ teams, runs }, make) {
  const row = (/** @type {string[]} */ cells, /** @type {string} */ tag) => { const line = make('tr'); line.append(...cells.map((text) => make(tag, text))); return line; };
  return [row(['Team', 'Scenes', 'Time', 'Tokens', 'Cost'], 'th'), ...Object.entries(teams).map(([team, label]) => {
    const own = runs.filter((run) => run.team === team);
    return row([label, String(own.length), seconds(total(own, 'ms')), `${Math.round(total(own, 'tokens') / 1000)}k`, money(total(own, 'cost'))], 'td');
  })];
}

/**
 * One agent with a button for everything it made.
 * @param {Worker} worker
 * @param {Make} make
 * @param {(name: string) => (() => void) | null} alone shows a part alone; null when it is not a part
 * @returns {HTMLElement}
 */
function workerRow({ name, model, about, again, made }, make, alone) {
  const [row, buttons] = [make('div', '', 'worker'), make('div', '', 'made')];
  buttons.append(...made.map((piece) => {
    const show = alone(piece.name);
    const button = make('button', piece.name);
    button.append(make('small', `${seconds(piece.ms)}, ${tokens(piece.tokens)}${piece.state === 'repaired' ? ', corrected once' : piece.state === 'replaced' ? ', failed' : ''}`));
    if (show) button.addEventListener('click', show); else button.setAttribute('disabled', '');
    return button;
  }));
  row.append(make('h3', `${name}, ${model}`), ...(about ? [make('p', about, 'soft')] : []), ...(again ? [make('p', 'Used again from an earlier scene.', 'soft')] : []), buttons);
  return row;
}

/**
 * One part of a run alone, seen from a distance that fits its size.
 * @param {Run['data']} data
 * @param {string} name
 * @returns {object}
 */
function partAlone({ materials, parts }, name) {
  const alone = { materials, parts: { [name]: parts[name] }, things: [{ id: 'part', part: name }] };
  const { middle, half } = solidBox(checkScene(alone).scene.parts[name]);
  const lift = Math.max(0, half[1] - middle[1]); // a wheel is built around its middle; stand it on the ground
  return { ...alone, things: [{ id: 'part', part: name, at: [0, lift, 0] }], camera: { look: [middle[0], middle[1] + lift, middle[2]], orbit: 28, tilt: 14, distance: Math.max(0.6, Math.hypot(...half) * 4), fov: 34 } };
}

/**
 * Fill the comparison and follow its buttons.
 * @param {Make} make
 * @returns {Promise<void>}
 */
export async function startCompare(make) {
  const response = await fetch(new URL('compare.json', import.meta.url));
  if (!response.ok) { find(document, '#brief', HTMLElement).textContent = `The comparison could not be loaded: HTTP ${response.status}`; return; }
  const saved = /** @type {Saved} */ (await response.json()); // our own file
  const stage = createStage(find(document, '#proof', HTMLElement));
  const [topics, results, workers] = ['#topics', '#results', '#workers'].map((selector) => find(document, selector, HTMLElement));
  const chosen = { scene: saved.runs[0].scene, team: 'opus-free' };
  const press = (/** @type {HTMLElement} */ box, /** @type {string} */ value) => box.querySelectorAll('button').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.value === value)));

  const showRun = () => {
    const run = saved.runs.find(({ scene, team }) => scene === chosen.scene && team === chosen.team);
    if (!run) return;
    press(results, chosen.team);
    stage.show(run.data, `pictures/${run.team}-${run.scene}.jpg`);
    find(document, '#title', HTMLElement).textContent = `“${run.title}” by ${saved.teams[run.team]}`;
    workers.replaceChildren(...run.workers.map((worker) => workerRow(worker, make, (name) => {
      if (!Object.hasOwn(run.data.parts, name)) return null;
      return () => {
        stage.show(partAlone(run.data, name));
        stage.start();
        find(document, '#title', HTMLElement).textContent = `${name}, by ${worker.name}`;
        find(document, '#proof', HTMLElement).scrollIntoView({ block: 'center' });
      };
    })));
  };
  const showTopic = () => {
    const runs = saved.runs.filter(({ scene }) => scene === chosen.scene);
    press(topics, chosen.scene);
    find(document, '#brief', HTMLElement).textContent = `“${runs[0].brief}”`;
    results.replaceChildren(...runs.map((run) => {
      const button = make('button');
      button.dataset.value = run.team;
      button.append(Object.assign(new Image(), { src: `pictures/${run.team}-${run.scene}.jpg`, alt: run.title, loading: 'lazy' }), make('span', saved.teams[run.team]), make('small', `${seconds(run.ms)}, ${tokens(run.tokens)}, ${money(run.cost)}`));
      button.addEventListener('click', () => { chosen.team = run.team; showRun(); });
      return button;
    }));
    showRun();
  };
  topics.append(...[...new Set(saved.runs.map(({ scene }) => scene))].map((scene) => {
    const button = make('button', scene[0].toUpperCase() + scene.slice(1));
    button.dataset.value = scene;
    button.addEventListener('click', () => { chosen.scene = scene; showTopic(); });
    return button;
  }));
  find(document, '#totals', HTMLElement).append(...totals(saved, make));
  showTopic();
}
