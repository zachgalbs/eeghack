// Local entry point: serves the API over node:http. The app itself is the Doorstep frontend.
import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import { createApp } from './api/app.ts';
import { fileStore } from './store/store.ts';

const port = Number(process.env.PORT ?? 8790);
const app = createApp({
  store: fileStore(),
  allowedOrigins: (process.env.ALLOWED_ORIGINS ?? '*').split(',').map((s) => s.trim()),
});

createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
  if (!url.pathname.startsWith('/api/')) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('This is the API. The app is the Doorstep frontend (npm run web).');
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
}).listen(port, () => console.log(`API on http://localhost:${port}`));
