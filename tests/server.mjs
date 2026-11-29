// Serves app/ for the tests, with the test hook added to index.html.
// Usage: node tests/server.mjs [port]
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../app/', import.meta.url));
const HOOK = fileURLToPath(new URL('./hook.js', import.meta.url));
const PORT = Number(process.argv[2] ?? 4173);
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ttf': 'font/ttf', '.ico': 'image/x-icon', '.txt': 'text/plain',
};

createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = path === '/js/test-hook.js' ? HOOK : join(ROOT, normalize(path.endsWith('/') ? `${path}index.html` : path));
  if (!file.startsWith(ROOT) && file !== HOOK) return res.writeHead(403).end();
  try {
    if (!(await stat(file)).isFile()) throw new Error('not a file');
    let body = await readFile(file);
    if (file.endsWith('index.html') && path.split('/').length <= 2) {
      body = body.toString().replace('<script type="module" src="js/main.js"></script>',
        '<script type="module" src="js/main.js"></script>\n  <script type="module" src="js/test-hook.js"></script>');
    }
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' }).end(body);
  } catch {
    res.writeHead(404).end('not found');
  }
}).listen(PORT, () => console.log(`Test server on http://localhost:${PORT}`));
