// Local entry point: serves the API and the placeholder frontend in web/ over node:http.
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, resolve } from 'node:path';
import { Readable } from 'node:stream';
import { createApp } from './api/app.ts';
import { fileStore } from './store/store.ts';

const port = Number(process.env.PORT ?? 8790);
const webOrigin = process.env.WEB_ORIGIN ?? 'http://localhost:3100';
const app = createApp({
  store: fileStore(),
  allowedOrigins: (process.env.ALLOWED_ORIGINS ?? '*').split(',').map((s) => s.trim()),
  webOrigin,
});

const WEB_DIR = resolve(import.meta.dirname, '../web');
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };

/** Static files from web/; any other path gets index.html so /pitch/:id etc. load the app. */
async function serveWeb(pathname: string): Promise<{ type: string; body: Buffer }> {
  const file = resolve(WEB_DIR, `.${pathname}`);
  const known = file.startsWith(`${WEB_DIR}/`) && TYPES[extname(file)];
  if (known) {
    try {
      return { type: known, body: await readFile(file) };
    } catch {
      /* fall through to index.html */
    }
  }
  return { type: TYPES['.html'], body: await readFile(resolve(WEB_DIR, 'index.html')) };
}

createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
  if (!url.pathname.startsWith('/api/')) {
    const { type, body } = await serveWeb(url.pathname);
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' });
    res.end(body);
    return;
  }
  const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
  const request = new Request(url, {
    method: req.method,
    headers: req.headers as Record<string, string>,
    body: hasBody ? (Readable.toWeb(req) as ReadableStream) : undefined,
    // @ts-expect-error duplex is required by Node for streamed request bodies
    duplex: 'half',
  });
  const response = await app(request);
  res.writeHead(response.status, Object.fromEntries(response.headers));
  if ((response.headers.get('content-type') ?? '').startsWith('text/event-stream') && response.body) {
    // Live updates (claims): pass each event through as it happens and stop when the rep leaves.
    const reader = response.body.getReader();
    req.on('close', () => reader.cancel().catch(() => {}));
    res.flushHeaders();
    for (;;) {
      const { done, value } = await reader.read().catch(() => ({ done: true, value: undefined }));
      if (done) break;
      res.write(value);
    }
    res.end();
    return;
  }
  res.end(Buffer.from(await response.arrayBuffer()));
}).listen(port, () => console.log(`App and API on http://localhost:${port}`));
