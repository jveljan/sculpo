// All modules together, without a GPU.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { GUIDE, makeMovie, momentAt } from '../index.js';

const MODULES = path.join(import.meta.dirname, '..');
const read = (/** @type {string} */ name) => fs.readFileSync(path.join(MODULES, name), 'utf8');

test('every example becomes a movie, and every moment of it can be shown', () => {
  fs.readdirSync(path.join(MODULES, 'examples')).forEach((name) => {
    const { movie, errors } = makeMovie(JSON.parse(read(`examples/${name}`)));
    assert.deepEqual(errors, [], name);
    if (!movie) return;
    [0, 0.5, 1].forEach((share) => {
      const { things, views, fade } = momentAt(movie, share * movie.film.length);
      assert.ok(things.length > 1 && views.length > 0 && fade >= 0, name);
      assert.ok(things.every(({ place }) => [...place.at, ...place.rotation, ...place.scale].every(Number.isFinite)), name);
    });
  });
});

test('a module imports only itself, the base and the contract', () => {
  ['base', 'shape', 'motion', 'stage', 'film', 'render'].forEach((folder) => fs.readdirSync(path.join(MODULES, folder)).filter((name) => name.endsWith('.js')).forEach((name) => {
    [...read(`${folder}/${name}`).matchAll(/(?:from |import\()'([^']+)'/g)].forEach(([, from]) => {
      const target = path.posix.join(folder, from);
      assert.ok(target === 'contract.js' || [folder, 'base'].includes(path.posix.dirname(target)), `${folder}/${name} may not import ${from}`);
    });
  }));
});

test('the guide names every verb, and anything else is refused', async () => {
  const { VERBS } = await import('../motion/verbs.js');
  Object.keys(VERBS).forEach((verb) => assert.match(GUIDE, new RegExp(`\\b${verb}\\b`), verb));
  assert.match(makeMovie({ shape: {}, sound: {} }).errors.join('\n'), /unknown field "sound"/);
});

test('junk never throws', () => {
  [null, 1, [], {}, { shape: 1 }, { shape: { parts: { a: 1 } }, motion: { things: [1], moves: [null] }, stage: { cameras: [1] }, film: { shots: 5 } }].forEach((junk) => assert.equal(makeMovie(junk).ok, false));
});
