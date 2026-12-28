// The demo site on this computer: npm start, then open http://localhost:4173/site/
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PORT = Number(process.env.PORT ?? 4173);
/** @type {Record<string, string>} */
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.jpg': 'image/jpeg', '.md': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml' };

createServer(async (request, response) => {
  const { pathname } = new URL(request.url ?? '/', 'http://localhost');
  if (pathname === '/') { response.writeHead(302, { location: '/site/' }).end(); return; }
  const file = normalize(join(ROOT, decodeURIComponent(pathname), pathname.endsWith('/') ? 'index.html' : ''));
  const open = file.startsWith(ROOT) && !file.slice(ROOT.length).split(sep).some((name) => name.startsWith('.')) && TYPES[extname(file)];
  const content = open ? await readFile(file).catch(() => null) : null;
  if (!content) { response.writeHead(404).end('not found'); return; }
  response.writeHead(200, { 'content-type': String(open), 'cache-control': 'no-cache' }).end(content);
}).listen(PORT, '127.0.0.1', () => console.log(`http://localhost:${PORT}/site/`));
