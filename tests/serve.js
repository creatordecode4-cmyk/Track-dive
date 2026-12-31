// Serves the project the way GitHub Pages does, under a sub-path.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', webmanifest: 'application/manifest+json' };

export async function serve() {
  const server = createServer(async (req, res) => {
    const path = new URL(req.url, 'http://x').pathname.replace(/^\/Track-dive\//, '') || 'index.html';
    try {
      const body = await readFile(new URL(`../${path}`, import.meta.url));
      res.writeHead(200, { 'content-type': TYPES[path.split('.').pop()] }).end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  return { server, base: `http://127.0.0.1:${server.address().port}/Track-dive/` };
}
