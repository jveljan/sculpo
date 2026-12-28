// The part of Markdown that the documents of this project use: headings, paragraphs, lists, tables, code. parse gives data, so
// a test can read it; draw makes elements of it and never uses innerHTML.

/** @typedef {{kind: 'heading', level: number, text: string} | {kind: 'text', text: string} | {kind: 'list', ordered: boolean, items: string[]} | {kind: 'table', rows: string[][]} | {kind: 'code', language: string, text: string}} Block */
/** @typedef {{kind: 'text' | 'code' | 'strong' | 'link', text: string, address?: string}} Piece */

const cells = (/** @type {string} */ line) => line.replace(/^\||\|$/g, '').split('|').map((cell) => cell.trim());

/**
 * One block of lines without an empty line between them.
 * @param {string} text
 * @returns {Block}
 */
function blockOf(text) {
  const lines = text.split('\n');
  const [, marks, title] = /^(#{1,4}) (.*)$/.exec(text) ?? [];
  if (marks) return { kind: 'heading', level: marks.length, text: title };
  if (lines.every((line) => line.startsWith('|'))) return { kind: 'table', rows: lines.filter((line) => !/^[|\s:-]+$/.test(line)).map(cells) };
  if (lines.every((line) => /^(-|\d+\.) /.test(line))) return { kind: 'list', ordered: /^\d/.test(text), items: lines.map((line) => line.replace(/^(-|\d+\.) /, '')) };
  return { kind: 'text', text: lines.join(' ') };
}

/**
 * @param {string} source
 * @returns {Block[]}
 */
export const parse = (source) => source.replaceAll('\r\n', '\n').split(/^(```[\s\S]*?^```)$/m).flatMap((/** @type {string} */ stretch) => {
  const [, language, code] = /^```(\w*)\n([\s\S]*?)\n?```$/.exec(stretch) ?? [];
  if (code !== undefined) return [/** @type {Block} */ ({ kind: 'code', language, text: code })];
  return stretch.split(/\n{2,}/).map((text) => text.trim()).filter(Boolean).map(blockOf);
});

/**
 * @param {string} text
 * @returns {Piece[]}
 */
export const piecesOf = (text) => text.split(/(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/).filter(Boolean).map((piece) => {
  const [, words, address] = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(piece) ?? [];
  if (address) return { kind: 'link', text: words, address };
  if (/^`.+`$/.test(piece)) return { kind: 'code', text: piece.slice(1, -1) };
  if (/^\*\*.+\*\*$/.test(piece)) return { kind: 'strong', text: piece.slice(2, -2) };
  return { kind: 'text', text: piece };
});

/** @param {string} title @returns {string} what a link to this heading ends with */
export const anchorOf = (title) => title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** The documents that are pages of the site: docs.html?page=<key>. @type {Record<string, string>} */
export const PAGES = { language: 'LANGUAGE', how: 'HOW-IT-WORKS', mcp: 'MCP', domus: 'DOMUS', privacy: 'PRIVACY' };

/**
 * Where a link in a document leads on the site: another document becomes its page.
 * @param {string} address
 * @returns {string}
 */
export function addressOf(address) {
  const [, name, rest = ''] = /^(?:docs\/)?([A-Z-]+)\.md(#.*)?$/.exec(address) ?? [];
  const key = Object.keys(PAGES).find((one) => PAGES[one] === name);
  return key ? `docs.html?page=${key}${rest}` : address;
}

/**
 * @param {string} tag
 * @param {string} text
 * @returns {HTMLElement}
 */
function line(tag, text) {
  const made = document.createElement(tag);
  made.append(...piecesOf(text).map(({ kind, text: words, address = '' }) => {
    if (kind === 'text') return words;
    const piece = Object.assign(document.createElement(kind === 'link' ? 'a' : kind), { textContent: words });
    if (/^(https:|#|\?|[a-z./]+)/.test(addressOf(address))) piece.setAttribute('href', addressOf(address));
    return piece;
  }));
  return made;
}

/**
 * @param {Block} block
 * @returns {HTMLElement}
 */
export function draw(block) {
  if (block.kind === 'heading') return Object.assign(line(`h${block.level}`, block.text), { id: anchorOf(block.text) });
  if (block.kind === 'text') return line('p', block.text);
  if (block.kind === 'code') return Object.assign(document.createElement('pre'), { textContent: block.text });
  const whole = document.createElement(block.kind === 'table' ? 'table' : block.ordered ? 'ol' : 'ul');
  if (block.kind === 'list') { whole.append(...block.items.map((item) => line('li', item))); return whole; }
  whole.append(...block.rows.map((row, index) => { const made = document.createElement('tr'); made.append(...row.map((cell) => line(index ? 'td' : 'th', cell))); return made; }));
  return Object.assign(document.createElement('div'), { className: 'wide' }).appendChild(whole).parentElement ?? whole;
}
