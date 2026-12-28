// The documents as pages (?page=language, how, mcp or domus). An example in JSON can be changed and looked at. There is one stage,
// which moves to the example that is shown, so the page never holds more than one WebGL canvas.
import { sceneFrom } from './alone.js';
import { draw, parse } from './markdown.js';
import { createStage, find } from './stage.js';

/** @type {Record<string, string>} */
const PAGES = { language: 'LANGUAGE', how: 'HOW-IT-WORKS', mcp: 'MCP', domus: 'DOMUS' };
const wanted = new URLSearchParams(location.search).get('page') ?? '';
const chosen = Object.hasOwn(PAGES, wanted) ? wanted : 'language';
const page = find(document, '#page', HTMLElement);
const box = find(find(document, '#live', HTMLTemplateElement).content, '.stage', HTMLElement);
const stage = createStage(box);

/**
 * An example that can be changed and looked at.
 * @param {string} text
 * @returns {HTMLElement}
 */
function example(text) {
  const [whole, source, button, notes] = [document.createElement('div'), document.createElement('textarea'), document.createElement('button'), document.createElement('pre')];
  Object.assign(source, { value: text, spellcheck: false, rows: Math.min(18, text.split('\n').length + 1) });
  source.setAttribute('aria-label', 'Example as JSON');
  notes.setAttribute('role', 'status');
  Object.assign(button, { type: 'button', textContent: 'Show in 3D' });
  whole.className = 'example';
  whole.append(source, button, notes);
  const show = () => {
    try {
      const errors = stage.show(sceneFrom(JSON.parse(source.value)));
      notes.textContent = errors.slice(0, 5).join('\n');
      if (!errors.length) stage.start();
    } catch (problem) { notes.textContent = problem instanceof Error ? problem.message : String(problem); }
  };
  button.addEventListener('click', () => {
    page.querySelectorAll('.example > button').forEach((other) => other.toggleAttribute('hidden', other === button));
    button.after(box);
    show();
  });
  source.addEventListener('input', () => { if (box.parentElement === whole) show(); });
  return whole;
}

document.querySelectorAll('nav a').forEach((link) => { if (link.getAttribute('href') === `docs.html?page=${chosen}`) link.setAttribute('aria-current', 'page'); });
const response = await fetch(new URL(`../docs/${PAGES[chosen]}.md`, import.meta.url));
if (response.ok) page.replaceChildren(...parse(await response.text()).map((block) => (block.kind === 'code' && block.language === 'json' ? example(block.text) : draw(block))));
else page.textContent = `This document could not be loaded: HTTP ${response.status}`;
document.title = `Sculpo: ${page.querySelector('h1')?.textContent ?? 'documents'}`;
if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
