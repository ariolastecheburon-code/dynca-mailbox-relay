#!/usr/bin/env node
/**
 * Blind mailbox — stores ciphertext only. Pair with Tor: HiddenServicePort 8787 127.0.0.1:8787
 */
import http from 'node:http';

const PORT = Number(process.env.PORT ?? 8787);
const TTL_MS = Number(process.env.MAILBOX_TTL_MS ?? 7 * 24 * 60 * 60 * 1000);
const store = new Map();

function prune() {
  const now = Date.now();
  for (const [key, entry] of store) {
    if (now - entry.at > TTL_MS) store.delete(key);
  }
}

const server = http.createServer((req, res) => {
  prune();
  const url = new URL(req.url ?? '/', `http://127.0.0.1:${PORT}`);
  const pick = url.pathname.match(/^\/pick\/([^/]+)$/);
  const drop = url.pathname.match(/^\/drop\/([^/]+)$/);

  if (req.method === 'GET' && pick) {
    const id = decodeURIComponent(pick[1]);
    const entry = store.get(id);
    if (!entry) {
      res.writeHead(404);
      res.end();
      return;
    }
    store.delete(id);
    res.writeHead(200, { 'Content-Type': 'application/octet-stream' });
    res.end(entry.body);
    return;
  }

  if (req.method === 'POST' && drop) {
    const id = decodeURIComponent(drop[1]);
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      store.set(id, { body: Buffer.concat(chunks), at: Date.now() });
      res.writeHead(204);
      res.end();
    });
    return;
  }

  if (req.method === 'GET' && url.pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end('ok');
    return;
  }

  res.writeHead(404);
  res.end();
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`personal-hub relay on :${PORT}`);
});