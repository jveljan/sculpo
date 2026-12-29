'use strict';
// Browsers load the engine file by file, so every one of its files must be given out, and nothing beside the known folders.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { fileFor } = require('../lib/files.js');

const ROOT = path.join(__dirname, '..', '..');

test('every file of the engine and of the site can be loaded', () => {
  const names = ['src', 'site'].flatMap((folder) => fs.readdirSync(path.join(ROOT, folder), { recursive: true, encoding: 'utf8' }).map((name) => path.posix.join(folder, name.replaceAll('\\', '/')))).filter((name) => path.extname(name));
  assert.ok(names.includes('src/shape/pack.js') && names.includes('site/chat.js'));
  names.forEach((name) => assert.equal(fileFor(`/${name}`), path.join(ROOT, name), name));
});

test('nothing else can be reached', () => {
  ['/lar.json', '/server.js', '/package.json', '/lar/server.js', '/src/../package.json', '/src/shape/../../package.json', '/src/shape/', '/src//scene.js', '/types/index.d.ts'].forEach((name) => assert.equal(fileFor(name), null, name));
});
