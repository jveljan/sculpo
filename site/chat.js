// The scene inside a chat (MCP Apps, docs/MCP.md): chat.html is handed out by lar/lib/mcp.js and runs in a frame of the chat
// app. The app and this page talk in JSON-RPC messages; the scene comes with the call of the tool.
import { SculpoScene } from '../src/element.js';
import { find } from './stage.js';

/** @typedef {Record<string, any>} Fields what the chat app sends; its shape is checked where it is used */

const VERSION = '2026-01-26';
const MODES = ['inline', 'fullscreen'];
const view = find(document, 'sculpo-scene', SculpoScene);
const [play, large, about, tell, send, privacy] = ['#play', '#large', '#about', '#tell', '#send', '#privacy'].map((name) => find(document, name, HTMLButtonElement));
const [form, said] = ['#form', '#said'].map((name) => find(document, name, HTMLElement));
const text = find(document, '#text', HTMLTextAreaElement);
/** @type {Map<number, (result: Fields | null) => void>} */
const waiting = new Map();
const state = { asked: 0, title: '', closes: false }; // closes = the app has its own way out of the large view

/**
 * @param {Fields} message
 * @returns {void}
 */
const post = (message) => { window.parent.postMessage({ jsonrpc: '2.0', ...message }, '*'); };

/**
 * @param {string} method
 * @param {Fields} params
 * @returns {Promise<Fields | null>} null when the app refuses
 */
const ask = (method, params) => new Promise((resolve) => {
  state.asked += 1;
  waiting.set(state.asked, resolve);
  post({ id: state.asked, method, params });
});

/** @returns {void} */
const label = () => { play.textContent = view.player?.report().playing ? 'Pause' : 'Play'; };

/**
 * @param {Fields} [context] what the app says about the place of this page; only what changed
 * @returns {void}
 */
function follow({ displayMode, availableDisplayModes } = {}) {
  if (Array.isArray(availableDisplayModes)) large.hidden = !availableDisplayModes.includes('fullscreen');
  if (!displayMode) return;
  document.body.classList.toggle('large', displayMode === 'fullscreen');
  large.textContent = displayMode === 'fullscreen' ? 'Close' : 'Open large';
  large.style.display = displayMode === 'fullscreen' && state.closes ? 'none' : '';
}

/**
 * @param {Fields} [given] the arguments of sculpo_show
 * @returns {void}
 */
function show({ scene, title } = {}) {
  state.title = String(title ?? '');
  view.scene = scene;
  view.shadowRoot?.querySelector('canvas')?.setAttribute('aria-label', `3D scene: ${state.title || 'untitled'}. Drag to look around.`);
  play.hidden = !view.player;
  if (view.errors.length) refused();
  label();
}

/**
 * The server found a mistake, so its AI tries again. The next try gets a page of its own.
 * @returns {void}
 */
function refused() {
  view.player?.pause();
  play.hidden = true;
  view.shadowRoot?.querySelector('canvas')?.style.setProperty('visibility', 'hidden');
  view.say('This try had a mistake. A corrected scene follows.');
}

/** @type {Record<string, (params: Fields) => void>} */
const HEARD = {
  'ui/notifications/tool-input': (params) => show(params.arguments),
  'ui/notifications/tool-result': (params) => { if (params.isError) refused(); },
  'ui/notifications/tool-cancelled': () => view.say('Stopped.'),
  'ui/notifications/host-context-changed': follow,
};

window.addEventListener('message', ({ source, data }) => {
  if (source !== window.parent || data?.jsonrpc !== '2.0') return;
  if (data.method && data.id !== undefined) { post({ id: data.id, result: {} }); return; } // ping, or the end of this page
  if (data.method) { HEARD[data.method]?.(data.params ?? {}); return; }
  waiting.get(data.id)?.(data.result ?? null);
  waiting.delete(data.id);
});

play.addEventListener('click', () => {
  if (view.player?.report().playing) view.player.pause(); else view.player?.play();
  label();
});
large.addEventListener('click', () => {
  const mode = document.body.classList.contains('large') ? 'inline' : 'fullscreen';
  ask('ui/request-display-mode', { mode }).then((result) => follow({ displayMode: result?.mode }));
});
tell.addEventListener('click', () => {
  form.hidden = !form.hidden;
  tell.setAttribute('aria-expanded', String(!form.hidden));
  if (!form.hidden) text.focus();
});
send.addEventListener('click', async () => {
  if (text.value.trim().length < 3) { said.textContent = 'Please write a few words first.'; return; }
  send.disabled = true;
  const result = await ask('tools/call', { name: 'sculpo_feedback', arguments: { text: text.value, title: state.title } });
  const sent = result !== null && !result.isError;
  said.textContent = String(result?.content?.[0]?.text ?? 'Not sent. You can also tell your AI to send it.');
  if (sent) text.value = '';
  send.disabled = false;
});
/** @param {string} page @returns {void} */
const visit = (page) => { ask('ui/open-link', { url: new URL(page, import.meta.url).href }); };
about.addEventListener('click', () => visit('./'));
privacy.addEventListener('click', () => visit('docs.html?page=privacy'));

view.say('The scene is being written.');
ask('ui/initialize', { protocolVersion: VERSION, appInfo: { name: 'sculpo', version: '1' }, appCapabilities: { availableDisplayModes: MODES } }).then((app) => {
  state.closes = /claude/i.test(String(app?.hostInfo?.name));
  follow(app?.hostContext);
  tell.hidden = !app?.hostCapabilities?.serverTools; // without it, feedback goes through the AI
  post({ method: 'ui/notifications/initialized', params: {} });
  new ResizeObserver(() => { if (!document.body.classList.contains('large')) post({ method: 'ui/notifications/size-changed', params: { width: document.body.offsetWidth, height: document.body.offsetHeight } }); }).observe(document.body);
});
