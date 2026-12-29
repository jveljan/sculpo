// The lab page as one file, with the engine and the scenes inside: node scripts/pack-lab.js out.html
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const LAB = fileURLToPath(new URL('../modules/lab/', import.meta.url));
const IMPORT = /^import\s+\{([^}]*)\}\s+from\s+'([^']+)';$/gm;
/** @type {Map<string, string>} every file once, those it needs before it */
const files = new Map();

/**
 * @param {string} file
 * @returns {Promise<void>}
 */
async function take(file) {
  if (files.has(file)) return;
  files.set(file, '');
  let source = await readFile(file, 'utf8');
  if (file.endsWith('scenes.js')) {
    const scenes = await Promise.all([...source.matchAll(/^ {2}\['([^']+)', '([^']+)', '([^']+)'\]/gm)].map(async ([, name, example, about]) => ({ name, about, json: JSON.parse(await readFile(resolve(LAB, `../examples/${example}.json`), 'utf8')) })));
    source = `export const SCENES = ${JSON.stringify(scenes)};`;
  }
  for (const [, , from] of source.matchAll(IMPORT)) await take(resolve(dirname(file), from));
  files.delete(file); files.set(file, source); // after what it needs
}

await take(resolve(LAB, 'lab.js'));
const name = (/** @type {string} */ file) => JSON.stringify(file.slice(resolve(LAB, '..').length + 1));
const modules = [...files].map(([file, source]) => {
  const gives = [...source.matchAll(/^export (?:const|function|async function) (\w+)/gm)].map(([, own]) => own);
  const passed = [...source.matchAll(/^export \{([^}]*)\};$/gm)].flatMap(([, own]) => own.split(',').map((one) => one.trim()));
  const body = source.replace(IMPORT, (_, names, from) => `const {${names.replaceAll(' as ', ': ')}} = made[${name(resolve(dirname(file), from))}];`).replace(/^export \{[^}]*\};$/gm, '').replace(/^export /gm, '');
  return `made[${name(file)}] = (() => {\n${body}\nreturn { ${[...gives, ...passed].join(', ')} };\n})();`;
});
const page = await readFile(resolve(LAB, 'index.html'), 'utf8');
await writeFile(process.argv[2], page.replace('<script type="module" src="./lab.js"></script>', () => `<script type="module">\nconst made = {};\n${modules.join('\n').replaceAll('</script', '<\\/script')}\n</script>`));
