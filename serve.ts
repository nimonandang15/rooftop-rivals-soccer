// Serve game/ on http://localhost:8080 for play-testing: plain static files, no
// build step, no network beyond the loopback. Run with `node serve.ts`, then open
// http://localhost:8080/game/index.html in desktop Chrome.

import { createReadStream, existsSync, lstatSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const root = join(here, 'game');
const port = Number(process.env.PORT ?? 8080);

const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
};

const server = createServer((request, response) => {
  const rawPath = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname);
  // Both /index.html and /game/index.html open the game, like the README says.
  const path = rawPath === '/game' || rawPath.startsWith('/game/') ? rawPath.slice(5) || '/' : rawPath;
  const file = join(root, path === '/' ? 'index.html' : path);
  if (!file.startsWith(root) || !existsSync(file) || !lstatSync(file).isFile()) {
    response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    response.end('Not found\n');
    return;
  }
  response.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(response);
});

server.listen(port, () => {
  console.log(`Rooftop Rivals on http://localhost:${port}/game/index.html`);
});
