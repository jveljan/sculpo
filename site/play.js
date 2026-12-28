// Plays the scene that is written in the link itself, after the "#". Browsers do not send that part to the server, so it is
// not stored by opening the link. lar/lib/mcp.js makes these links: JSON, deflated, base64url.
import { SculpoScene } from '../src/element.js';
import { find } from './stage.js';

const MOST_CHARS = 262144; // as much as the server takes
const view = find(document, 'sculpo-scene', SculpoScene);
const play = find(document, '#play', HTMLButtonElement);

/**
 * @param {string} packed
 * @returns {Promise<unknown>} the scene; throws when the link was cut or changed
 */
async function unpack(packed) {
  const bytes = Uint8Array.from(atob(packed.replaceAll('-', '+').replaceAll('_', '/')), (char) => char.charCodeAt(0));
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).pipeThrough(new TextDecoderStream()).getReader();
  const more = async (/** @type {string} */ text) => {
    const { done, value } = await reader.read();
    if (done) return text;
    if (text.length + value.length > MOST_CHARS) throw new Error('too large');
    return more(text + value);
  };
  return JSON.parse(await more(''));
}

/** @returns {Promise<void>} */
async function open() {
  const packed = location.hash.slice(1);
  const scene = await unpack(packed).catch(() => null);
  if (scene) view.scene = scene;
  const good = scene !== null && !view.errors.length;
  play.hidden = !good || !view.player;
  if (!good) view.say(packed ? 'This link is not complete. Please copy the whole link and try again.' : 'There is no scene in this link.');
}

play.addEventListener('click', () => {
  const playing = view.player?.report().playing;
  if (playing) view.player?.pause(); else view.player?.play();
  play.textContent = playing ? 'Play' : 'Pause';
});
addEventListener('hashchange', open);
if (view.player?.report().playing === false) play.textContent = 'Play';
await open();
