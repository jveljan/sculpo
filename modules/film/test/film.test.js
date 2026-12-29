import test from 'node:test';
import assert from 'node:assert/strict';
import { compileFilm } from '../compile.js';
import { checkFilm } from '../language.js';

/**
 * @param {object} raw
 * @returns {{errors: string[], film: import('../../contract.js').FilmData}}
 */
function cut(raw) {
  /** @type {string[]} */
  const errors = [];
  return { film: compileFilm(checkFilm(raw, ['wide', 'close'], { path: 'film', errors }), { cameras: ['wide', 'close'], events: { 'ball.hits': 4 }, length: 10 }), errors };
}

test('shots end when something happens, and share the time that is left', () => {
  const { film, errors } = cut({ shots: [{ camera: 'wide', until: 'ball.hits - 0.5' }, { camera: 'close', for: 1.5 }, { camera: 'wide' }, { camera: 'close' }] });
  assert.deepEqual(errors, []);
  assert.deepEqual(film.shots.map(({ camera, from, to }) => [camera, from, to]), [[0, 0, 3.5], [1, 3.5, 5], [0, 5, 7.5], [1, 7.5, 10]]);
});

test('without shots the first camera is seen all the time', () => {
  assert.deepEqual(cut({}).film.shots.map(({ camera, from, to }) => [camera, from, to]), [[0, 0, 10]]);
});

test('mistakes are named with their place', () => {
  assert.match(cut({ shots: [{ until: 'cat.lands' }] }).errors[0], /film\.shots\[0\]\.until.*cat\.lands.*never happens/);
  assert.match(cut({ shots: [{ camera: 'side' }] }).errors[0], /film\.shots\[0\]\.camera.*side/);
});
