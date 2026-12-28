// <sculpo-scene src="scene.json"></sculpo-scene>: a 3D scene in any page. Load this file with <script type="module">.
//   element.scene = {...}   scene data; one with mistakes leaves the last good picture, see element.errors
// Attribute "wheel": the wheel zooms (leave it off in a page that scrolls). Attribute "paused": starts without moving.
import { checkScene } from './scene.js';
import { createPlayer } from './player.js';

const STYLE = ':host{display:block;position:relative;aspect-ratio:16/10;min-height:0}canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:pan-y;cursor:grab;border-radius:inherit}:host([wheel]) canvas{touch-action:none}p{position:absolute;inset:0;margin:0;display:grid;place-items:center;padding:16px;text-align:center;font:14px/1.4 system-ui,sans-serif;pointer-events:none}p:empty{display:none}';

export class SculpoScene extends HTMLElement {
  static observedAttributes = ['src'];

  /** @type {string[]} mistakes in the last scene that was set */
  errors = [];
  /** @type {import('./player.js').Player | null} */
  player = null;
  /** @type {unknown} the last scene that was set, also before the element was on a page */
  #given = null;
  #words = document.createElement('p');

  constructor() {
    super();
    const style = document.createElement('style');
    style.textContent = STYLE;
    this.attachShadow({ mode: 'open' }).append(style, this.#words);
  }

  /** @returns {void} */
  connectedCallback() {
    const canvas = document.createElement('canvas');
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', this.getAttribute('aria-label') ?? '3D scene. Drag to look around.');
    this.#words.before(canvas);
    try {
      this.player = createPlayer(canvas, { wheel: this.hasAttribute('wheel'), playing: !this.hasAttribute('paused') && !matchMedia('(prefers-reduced-motion: reduce)').matches });
    } catch (problem) { canvas.remove(); this.say(problem instanceof Error ? problem.message : String(problem)); return; }
    if (this.#given) this.scene = this.#given;
    else this.#load();
  }

  /** @returns {void} */
  disconnectedCallback() {
    this.player?.dispose();
    this.player = null;
    this.shadowRoot?.querySelector('canvas')?.remove();
  }

  /** @returns {void} */
  attributeChangedCallback() { if (this.player) this.#load(); }

  /** @param {unknown} raw */
  set scene(raw) {
    this.#given = raw;
    const { ok, errors, scene } = checkScene(raw);
    this.errors = errors;
    if (!ok || !this.player) return;
    this.say('');
    this.player.show(scene);
  }

  /**
   * Words in place of the picture.
   * @param {string} words
   * @returns {void}
   */
  say(words) { this.#words.textContent = words; }

  /**
   * Fetch the scene that "src" names. A slow answer never replaces a later one.
   * @returns {Promise<void>}
   */
  async #load() {
    const address = this.getAttribute('src');
    if (!address) return;
    try {
      const response = await fetch(address);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const raw = await response.json();
      if (this.getAttribute('src') !== address) return;
      this.scene = raw;
      if (this.errors.length) this.say(this.errors[0]);
    } catch (problem) { this.say(`This scene could not be loaded. ${problem instanceof Error ? problem.message : String(problem)}`); }
  }
}

if (!customElements.get('sculpo-scene')) customElements.define('sculpo-scene', SculpoScene);
