'use strict';
// Which files the server gives out.
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..', '..');
const WEB = path.join(__dirname, '..', 'web');

/**
 * The file behind a path: the lab from web/, the rest from known folders of the repository. Only plain names, so nothing else can be reached.
 * @param {string} pathname
 * @returns {string | null}
 */
function fileFor(pathname) {
  if (pathname === '/' || pathname === '/index.html') return path.join(WEB, 'index.html');
  if (pathname === '/icon.svg') return path.join(ROOT, 'icon.svg');
  if (pathname === '/site/') return path.join(ROOT, 'site', 'index.html');
  const [, folder, name] = /^\/((?:src(?:\/[a-z]+)?|examples|docs|site|site\/pictures)\/)?([A-Za-z0-9-]+\.(?:js|json|css|jpg|md|html))$/.exec(pathname) ?? [];
  const file = name ? path.join(...(folder ? [ROOT, folder] : [WEB]), name) : '';
  return file && fs.existsSync(file) ? file : null;
}

module.exports = { fileFor };
