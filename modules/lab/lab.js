// The lab page: pick a scene, watch it, switch between triangles and rays.
import { createPlayer } from './player.js';
import { SCENES } from './scenes.js';

/** @typedef {import('../render/renderer.js').Kind} Kind */

/**
 * @param {string} id
 * @returns {HTMLElement}
 */
function find(id) {
  const found = document.getElementById(id);
  if (!found) throw new Error(`no element ${id}`);
  return found;
}

const [scenes, kinds, play, time, facts, note] = ['scenes', 'kinds', 'play', 'time', 'facts', 'note'].map(find);
const slider = /** @type {HTMLInputElement} */ (time); // an input in index.html
/** @type {{scene: string, kind: Kind}} */
const picked = { scene: SCENES[0].name, kind: 'triangles' };
let shown = 0;

const player = createPlayer(/** @type {HTMLCanvasElement} */ (find('picture')), ({ second, length, frames, sharp }) => { // a canvas in index.html
  slider.max = String(length); slider.value = String(second);
  const now = Math.floor(performance.now() / 500);
  if (now === shown) return;
  shown = now;
  facts.textContent = player.playing() ? `${Math.round(frames)} fps · ${find('picture').getAttribute('width')} px wide · ${Math.round(sharp * 100)}% sharp` : 'Paused';
});

/** @returns {Promise<void>} */
async function show() {
  [...scenes.children].forEach((button) => button.setAttribute('aria-pressed', String(button.textContent === picked.scene)));
  [...kinds.children].forEach((button) => button.setAttribute('aria-pressed', String(button.getAttribute('value') === picked.kind)));
  const scene = SCENES.find(({ name }) => name === picked.scene) ?? SCENES[0];
  note.textContent = 'Building the scene…';
  await new Promise((resolve) => { requestAnimationFrame(() => setTimeout(resolve, 0)); });
  const began = performance.now();
  const errors = await player.show(scene.json, picked.kind);
  note.textContent = errors.length ? errors.join('\n') : `${scene.about} Built on this device in ${((performance.now() - began) / 1000).toFixed(1)} s from ${Math.round(JSON.stringify(scene.json).length / 1024)} KB of JSON.`;
}

/**
 * @param {string} text
 * @param {string} value
 * @param {() => void} pick
 * @returns {HTMLButtonElement}
 */
function button(text, value, pick) {
  const made = document.createElement('button');
  made.type = 'button'; made.textContent = text; made.value = value;
  made.addEventListener('click', () => { pick(); show(); });
  return made;
}

scenes.append(...SCENES.map(({ name }) => button(name, name, () => { picked.scene = name; })));
kinds.append(button('Triangles', 'triangles', () => { picked.kind = 'triangles'; }), button('Rays', 'rays', () => { picked.kind = 'rays'; }));
play.addEventListener('click', () => { player.play(!player.playing()); play.textContent = player.playing() ? 'Pause' : 'Play'; });
slider.addEventListener('input', () => player.seek(Number(slider.value)));
show();
