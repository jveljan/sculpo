// The documents must not lie: every JSON block in them is read by the checker.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { checkScene, SHAPES } from '../src/scene.js';
import { sceneFrom } from '../site/alone.js';
import { addressOf, parse, piecesOf } from '../site/markdown.js';

const ROOT = path.join(import.meta.dirname, '..');
const DOCUMENTS = ['README.md', 'CONTRIBUTING.md', 'docs/LANGUAGE.md', 'docs/HOW-IT-WORKS.md', 'docs/MCP.md', 'docs/DOMUS.md', 'docs/PRIVACY.md'];

test('every JSON block in the documents is correct', () => {
  const blocks = DOCUMENTS.flatMap((name) => [...fs.readFileSync(path.join(ROOT, name), 'utf8').matchAll(/```json\r?\n([\s\S]*?)```/g)].map(([, text]) => ({ name, text })));
  assert.ok(blocks.length > 8);
  blocks.forEach(({ name, text }) => assert.deepEqual(checkScene(sceneFrom(JSON.parse(text))).errors, [], `${name}: ${text.slice(0, 80)}`));
});

test('the language guide names every shape', () => {
  const guide = fs.readFileSync(path.join(ROOT, 'docs', 'LANGUAGE.md'), 'utf8');
  Object.entries(SHAPES).forEach(([name, sizes]) => assert.ok(guide.includes(`| \`${name}\` | ${sizes.join(', ')} |`), name));
});

test('the page reads the documents: nothing is left as raw marks', () => {
  DOCUMENTS.forEach((name) => {
    const blocks = parse(fs.readFileSync(path.join(ROOT, name), 'utf8'));
    const words = blocks.flatMap((block) => (block.kind === 'code' ? [] : block.kind === 'table' ? block.rows.flat() : block.kind === 'list' ? block.items : [block.text]));
    const plain = words.flatMap(piecesOf).filter(({ kind }) => kind === 'text').map(({ text }) => text).join(' ');
    assert.doesNotMatch(plain.replace(/!Six scenes.*?jpg\)/, ''), /`|\*\*|\]\(|^#|\n/, name);
    assert.ok(blocks.filter(({ kind }) => kind === 'heading').length > 3, name);
  });
});

test('on the site, a link to another document opens its page', () => {
  assert.deepEqual(['PRIVACY.md', 'docs/MCP.md#add-it', 'https://x.example/A.md'].map(addressOf), ['docs.html?page=privacy', 'docs.html?page=mcp#add-it', 'https://x.example/A.md']);
});

test('links between the documents lead somewhere', () => {
  DOCUMENTS.forEach((name) => [...fs.readFileSync(path.join(ROOT, name), 'utf8').matchAll(/\]\((?!https?:|mailto:|#)([^)#?]+)/g)].forEach(([, target]) => assert.ok(fs.existsSync(path.join(ROOT, path.dirname(name), target)), `${name}: ${target}`)));
});

test('the entry for the MCP registry names this version and keeps to the limits', () => {
  const read = (/** @type {string} */ name) => JSON.parse(fs.readFileSync(path.join(ROOT, name), 'utf8'));
  const entry = read('server.json');
  assert.deepEqual([entry.version, read('lar.json').version], [read('package.json').version, read('package.json').version]);
  assert.ok(entry.description.length <= 100);
});
