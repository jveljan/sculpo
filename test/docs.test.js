// The documents must not lie: every JSON block in them is read by the checker.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { checkScene, SHAPES } from '../src/scene.js';

const ROOT = path.join(import.meta.dirname, '..');
const COLORS = { red: {}, blue: {}, white: {}, wood: {}, steel: {}, gold: {}, clay: {} };

/**
 * A block is a whole scene, a list of entries of a part, or one list of things.
 * @param {string} text
 * @returns {string[]} mistakes
 */
function errorsIn(text) {
  const given = JSON.parse(text);
  if (!Array.isArray(given)) return checkScene(given).errors;
  if (given.some((entry) => entry.id || entry.of?.id)) return checkScene({ materials: COLORS, parts: { wheel: [{ shape: 'ball', size: 1, material: 'red' }], cabin: [{ shape: 'ball', size: 1, material: 'red' }] }, things: given }).errors;
  return checkScene({ materials: COLORS, parts: { part: given } }).errors;
}

test('every JSON block in the documents is correct', () => {
  const blocks = ['README.md', 'docs/LANGUAGE.md'].flatMap((name) => [...fs.readFileSync(path.join(ROOT, name), 'utf8').matchAll(/```json\r?\n([\s\S]*?)```/g)].map(([, text]) => ({ name, text })));
  assert.ok(blocks.length > 8);
  blocks.forEach(({ name, text }) => assert.deepEqual(errorsIn(text), [], `${name}: ${text.slice(0, 80)}`));
});

test('the language guide names every shape', () => {
  const guide = fs.readFileSync(path.join(ROOT, 'docs', 'LANGUAGE.md'), 'utf8');
  Object.entries(SHAPES).forEach(([name, sizes]) => assert.ok(guide.includes(`| \`${name}\` | ${sizes.join(', ')} |`), name));
});
