// <sculpo-scene>: a 3D scene in any page of the box. Load it with <script type="module" src="/lar/sculpo/element.js"></script>.
//   <sculpo-scene scene-id="0123456789abcdef"></sculpo-scene>   a saved scene; while it is being made, the picture grows with it
//   element.scene = {...}                                  scene data; a scene with mistakes leaves the last good one, see .errors
// Attribute "wheel": the wheel zooms (leave it off in a page that scrolls). Event "scene-change": detail = the saved scene.
import { checkScene } from './src/scene.js';
import { createPlayer } from './src/player.js';

/** @typedef {import('./src/player.js').Player} Player */
/** @typedef {{id: string, title: string, brief: string, state: 'building' | 'ready' | 'failed', problem: string, ms: number, scene: unknown, steps: import('./trace.js').Step[], team?: import('./trace.js').Team}} Saved */

const STYLE = ':host{display:block;position:relative;aspect-ratio:16/10;min-height:0}canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:pan-y;cursor:grab;border-radius:inherit}:host([wheel]) canvas{touch-action:none}p{position:absolute;inset:0;margin:0;display:grid;place-items:center;padding:16px;text-align:center;color:var(--muted,#666a73);font:14px/1.4 system-ui,sans-serif;pointer-events:none}p:empty{display:none}';

class SculpoScene extends HTMLElement {
  static observedAttributes = ['scene-id'];

  /** @type {string[]} mistakes in the last scene that was set */
  errors = [];
  /** @type {Player | null} */
  player = null;
  /** @type {EventSource | null} */
  #live = null;
  /** @type {unknown} set before the element was on a page */
  #waiting = null;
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
      this.player = createPlayer(canvas, { wheel: this.hasAttribute('wheel'), playing: !matchMedia('(prefers-reduced-motion: reduce)').matches });
    } catch (problem) { canvas.remove(); this.say(problem instanceof Error ? problem.message : String(problem)); return; }
    if (this.#waiting) this.scene = this.#waiting;
    this.#follow();
  }

  /** @returns {void} */
  disconnectedCallback() {
    this.#live?.close();
    this.player?.dispose();
    this.player = null;
    this.shadowRoot?.querySelector('canvas')?.remove();
  }

  /** @returns {void} */
  attributeChangedCallback() { if (this.player) this.#follow(); }

  /** @param {unknown} raw */
  set scene(raw) {
    this.#waiting = raw;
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
   * Show the saved scene, and every change while it is being made.
   * @returns {void}
   */
  #follow() {
    this.#live?.close();
    const id = this.getAttribute('scene-id');
    if (!id) return;
    const live = new EventSource(new URL(`api/scenes/${encodeURIComponent(id)}/live`, import.meta.url));
    this.#live = live;
    live.addEventListener('message', (event) => {
      /** @type {Saved} */
      const saved = JSON.parse(event.data);
      if (saved.scene) this.scene = saved.scene;
      if (!saved.scene || saved.state === 'failed') this.say(saved.state === 'failed' ? `This scene could not be made. ${saved.problem}` : 'Planning the scene…');
      if (saved.state !== 'building') live.close();
      this.dispatchEvent(new CustomEvent('scene-change', { detail: saved }));
    });
    live.addEventListener('error', () => { if (live.readyState === EventSource.CLOSED) this.say('This scene is gone.'); });
  }
}

if (!customElements.get('sculpo-scene')) customElements.define('sculpo-scene', SculpoScene);
export { SculpoScene };
