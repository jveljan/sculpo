// The demo page: scenes with their text, the helpers, and the comparison (compare.js).
import { checkScene } from '../src/scene.js';
import { createStage, find } from './stage.js';
import { HELPERS } from './helpers.js';
import { startCompare } from './compare.js';

const SCENES = {
  octopus: 'Octopus', ferris: 'Ferris wheel', tea: 'Tea time', temple: 'Temple', bicycle: 'Bicycle', chess: 'Chess', robot: 'Robot',
  island: 'Island', gears: 'Gears', rocket: 'Rocket', planets: 'Planets', cradle: 'Cradle', mushroom: 'Mushroom',
};
const [picks, source, notes] = [find(document, '#picks', HTMLElement), find(document, '#source', HTMLTextAreaElement), find(document, '#notes', HTMLElement)];
const stage = createStage(find(document, '#stage', HTMLElement));

/**
 * @param {string} tag
 * @param {string} [text]
 * @param {string} [className]
 * @returns {HTMLElement}
 */
const make = (tag, text = '', className = '') => Object.assign(document.createElement(tag), { textContent: text, className });

/**
 * How many entries a person wrote, counting those inside groups and repeats.
 * @param {unknown} entries
 * @returns {number}
 */
const written = (entries) => (Array.isArray(entries) ? entries.reduce((sum, entry) => sum + (written(entry.of) + written(entry.group) || 1), 0) : 0);

/**
 * @param {keyof typeof SCENES} name
 * @returns {Promise<void>}
 */
async function choose(name) {
  const response = await fetch(new URL(`../examples/${name}.json`, import.meta.url));
  if (!response.ok) { notes.textContent = `This scene could not be loaded: HTTP ${response.status}`; return; }
  const text = await response.text();
  const raw = JSON.parse(text);
  picks.querySelectorAll('button').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.name === name)));
  source.value = text;
  source.scrollTop = 0;
  notes.textContent = '';
  stage.show(raw, `pictures/${name}.jpg`);
  const { parts, things } = checkScene(raw).scene;
  find(document, '#name', HTMLElement).textContent = SCENES[name];
  find(document, '#count', HTMLElement).textContent = `${written(Object.values(raw.parts).flat())} shapes make ${Object.keys(parts).length} ${Object.keys(parts).length === 1 ? 'part' : 'parts'}, which stand in ${things.length} ${things.length === 1 ? 'place' : 'places'}. The whole text has ${JSON.stringify(raw).length.toLocaleString('en')} characters.`;
}

/** @returns {void} */
function followText() {
  try {
    const errors = stage.show(JSON.parse(source.value));
    notes.textContent = errors.length ? errors.slice(0, 8).join('\n') : 'No mistakes.';
    if (!errors.length) stage.start();
  } catch (problem) { notes.textContent = problem instanceof Error ? problem.message : String(problem); }
}

picks.append(...Object.entries(SCENES).map(([name, label]) => {
  const button = make('button', label);
  button.dataset.name = name;
  button.prepend(Object.assign(new Image(), { src: `pictures/${name}.jpg`, alt: '' }));
  button.addEventListener('click', () => choose(/** @type {keyof typeof SCENES} */ (name))); // a key of SCENES
  return button;
}));
source.addEventListener('input', followText);
const [address, copy] = [find(document, '#address', HTMLElement), find(document, '#copy', HTMLButtonElement)];
copy.addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(address.textContent ?? ''); copy.textContent = 'Copied'; } catch { getSelection()?.selectAllChildren(address); copy.textContent = 'Selected'; } // the browser does not let us copy
});
find(document, '#helpers', HTMLElement).append(...HELPERS.map(({ key, name, what, part }) => {
  const [row, words] = [make('article', '', 'helper'), make('div')];
  const spaced = (/** @type {object} */ entry) => JSON.stringify(entry).replaceAll('":', '": ').replaceAll(',"', ', "');
  words.append(make('h3', name), make('p', what), make('pre', part.map(spaced).join('\n')));
  row.append(Object.assign(new Image(), { src: `pictures/helper-${key}.jpg`, alt: `Made with ${name}`, loading: 'lazy' }), words);
  return row;
}));
await Promise.all([choose('octopus'), startCompare(make)]);
