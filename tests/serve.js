// Serves the project under a sub-path, and api/chat.js the way Vercel does.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { text } from 'node:stream/consumers';
import { POST } from '../api/chat.js';

const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', webmanifest: 'application/manifest+json' };

export async function serve() {
  const server = createServer(async (req, res) => {
    const path = new URL(req.url, 'http://x').pathname.replace(/^\/Track-dive\//, '') || 'index.html';
    if (path === 'api/chat' && req.method === 'POST') {
      const answer = await POST(new Request(`http://${req.headers.host}${req.url}`, { method: 'POST', headers: req.headers, body: await text(req) }));
      res.writeHead(answer.status, { 'content-type': 'application/json' }).end(await answer.text());
      return;
    }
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
