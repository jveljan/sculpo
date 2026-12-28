// The lab: pick a scene, describe a new one and watch it being built, or edit the scene data and see it change.
// The address is the state: ?id=<saved scene> or ?example=<name>; &embed=1 shows only the picture.
import { SculpoScene } from './element.js';
import { partAlone, workersOf } from './trace.js';

/** @typedef {import('./element.js').Saved} Saved */

/**
 * @template {Element} Kind
 * @param {string} id
 * @param {new () => Kind} kind
 * @returns {Kind}
 */
function element(id, kind) {
  const found = document.getElementById(id);
  if (!(found instanceof kind)) throw new Error(`the page has no ${id}`);
  return found;
}

const stage = element('stage', SculpoScene);
const [pick, way, brief, source] = [element('pick', HTMLSelectElement), element('way', HTMLSelectElement), element('brief', HTMLInputElement), element('source', HTMLTextAreaElement)];
const [play, edit, keep, go, whole] = ['play', 'edit', 'keep', 'go', 'whole'].map((id) => element(id, HTMLButtonElement));
const [work, editor, notes, steps, workTitle] = ['work', 'editor', 'notes', 'steps', 'work-title'].map((id) => element(id, HTMLElement));
const FIRST = 'planets';

/**
 * JSON from this Lar; a refused request throws its reason.
 * @param {string} route
 * @param {Record<string, unknown>} [body]
 * @returns {Promise<Record<string, unknown>>}
 */
async function api(route, body) {
  const response = await fetch(route, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {});
  const answer = await response.json();
  if (!response.ok) throw new Error(String(answer.error ?? `HTTP ${response.status}`));
  return answer;
}

/**
 * @param {unknown} problem
 * @returns {string}
 */
const wordsOf = (problem) => (problem instanceof Error ? problem.message : String(problem));

/**
 * @param {string} label
 * @param {{value: string, text: string}[]} rows
 * @returns {HTMLOptGroupElement}
 */
function group(label, rows) {
  const box = document.createElement('optgroup');
  box.label = label;
  box.append(...rows.map(({ value, text }) => new Option(text, value)));
  return box;
}

/**
 * Fill the list of scenes and mark the one in the address.
 * @returns {Promise<void>}
 */
async function fillPick() {
  const [saved, given] = await Promise.all([api('api/scenes'), api('api/examples')]);
  const scenes = /** @type {{id: string, title: string}[]} */ (saved.scenes); // our own API
  const examples = /** @type {string[]} */ (given.examples); // our own API
  pick.replaceChildren(...(scenes.length ? [group('Made here', scenes.map(({ id, title }) => ({ value: `id=${id}`, text: title })))] : []),
    group('Examples', examples.map((name) => ({ value: `example=${name}`, text: name[0].toUpperCase() + name.slice(1) }))));
  const query = new URLSearchParams(location.search);
  pick.value = query.get('id') ? `id=${query.get('id')}` : `example=${query.get('example') ?? FIRST}`;
}

/**
 * Show scene data in the editor, with what the checker says about it.
 * @param {unknown} [raw] leave out to keep the text
 * @returns {void}
 */
function report(raw) {
  if (raw !== undefined) source.value = JSON.stringify(raw, null, 1);
  notes.textContent = stage.errors.slice(0, 12).join('\n') || 'No mistakes. The picture follows what you type.';
}

/**
 * Show what the address names.
 * @returns {Promise<void>}
 */
async function open() {
  const query = new URLSearchParams(location.search);
  const id = query.get('id');
  work.hidden = true;
  stage.player?.seek(0);
  if (id) { stage.setAttribute('scene-id', id); return; }
  stage.removeAttribute('scene-id');
  const raw = await api(`examples/${encodeURIComponent(query.get('example') ?? FIRST)}.json`);
  stage.scene = raw;
  report(raw);
}

/**
 * @param {string} query such as "id=0123456789abcdef"
 * @returns {Promise<void>}
 */
async function go_to(query) {
  history.pushState(null, '', `?${query}`);
  await Promise.all([fillPick(), open()]);
}

/**
 * What one step made: its name (a button that shows a finished part alone) and how it went.
 * @param {Saved} saved
 * @param {Saved['steps'][number]} step
 * @returns {HTMLLIElement}
 */
function stepLine(saved, step) {
  const alone = saved.state === 'ready' ? partAlone(Object(saved.scene), step.name) : null;
  const [line, name, state] = [document.createElement('li'), document.createElement(alone ? 'button' : 'span'), document.createElement('span')];
  name.textContent = step.name;
  if (alone) name.addEventListener('click', () => { stage.scene = alone; whole.hidden = false; });
  state.textContent = step.state === 'working' ? 'working…' : `${(step.ms / 1000).toFixed(1)} s${step.state === 'done' ? '' : `, ${step.state}`}`;
  line.className = step.state;
  line.title = step.note;
  line.append(name, state);
  return line;
}

/**
 * The agents at work, each with what it makes.
 * @param {Saved} saved
 * @returns {void}
 */
function showWork(saved) {
  work.hidden = !saved.steps.length;
  whole.hidden = true;
  whole.onclick = () => { stage.scene = saved.scene; whole.hidden = true; };
  workTitle.textContent = saved.state === 'building' ? 'Making the scene' : saved.state === 'ready' ? `Made in ${(saved.ms / 1000).toFixed(0)} s, ${saved.steps.reduce((sum, step) => sum + step.tokens, 0).toLocaleString()} tokens` : 'Not made';
  steps.replaceChildren(...workersOf(saved).flatMap((worker) => {
    const who = document.createElement('li');
    who.className = 'who';
    who.textContent = [worker.name, worker.model, worker.reused ? 'used again' : ''].filter(Boolean).join(' · ');
    who.title = worker.about;
    return [who, ...worker.steps.map((step) => stepLine(saved, step))];
  }));
}

stage.addEventListener('scene-change', (event) => {
  /** @type {Saved} */
  const saved = event instanceof CustomEvent ? event.detail : null;
  showWork(saved);
  if (saved.scene) report(saved.scene);
  if (saved.state !== 'building') fillPick();
});
source.addEventListener('input', () => {
  try { stage.scene = JSON.parse(source.value); report(); } catch (problem) { notes.textContent = wordsOf(problem); }
});
pick.addEventListener('change', () => go_to(pick.value));
edit.addEventListener('click', () => { editor.hidden = !editor.hidden; edit.setAttribute('aria-expanded', String(!editor.hidden)); });
play.addEventListener('click', () => { const playing = stage.player?.report().playing; if (playing) stage.player?.pause(); else stage.player?.play(); play.textContent = playing ? 'Play' : 'Pause'; });
keep.addEventListener('click', async () => {
  try {
    const { id } = await api('api/show', { scene: JSON.parse(source.value), title: `${pick.selectedOptions[0]?.textContent ?? 'Scene'}, edited` });
    await go_to(`id=${id}`);
  } catch (problem) { notes.textContent = wordsOf(problem); }
});
element('make', HTMLFormElement).addEventListener('submit', async (event) => {
  event.preventDefault();
  go.disabled = true;
  try {
    const { id } = await api('api/make', { brief: brief.value, way: way.value });
    brief.value = '';
    await go_to(`id=${id}`);
  } catch (problem) { work.hidden = false; workTitle.textContent = wordsOf(problem); steps.replaceChildren(); }
  go.disabled = false;
});
addEventListener('popstate', () => { fillPick(); open(); });
if (stage.player?.report().playing === false) play.textContent = 'Play';
await Promise.all([fillPick(), open()]);
