import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { newRoom, applyEvent, view } from './src/room.js';
import { validatePostcode, legacyValid, ERROR } from './src/postcode.js';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const ASSETS = { '/': ['public/index.html', 'text/html; charset=utf-8'], '/app.js': ['public/app.js', 'text/javascript; charset=utf-8'], '/style.css': ['public/style.css', 'text/css; charset=utf-8'], '/README.md': ['README.md', 'text/plain; charset=utf-8'] };

export function createApp() {
  let room = newRoom();
  return http.createServer(async (request, response) => {
    const send = (status, body, type = 'application/json; charset=utf-8') => {
      response.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'self'; style-src 'self'; script-src 'self'; base-uri 'none'; frame-ancestors 'none'" });
      response.end(type.startsWith('application/json') ? JSON.stringify(body) : body);
    };
    try {
      const path = new URL(request.url, 'http://127.0.0.1').pathname;
      if (request.method === 'GET' && path === '/health') return send(200, { status: 'ok', mode: 'local deterministic exercise' });
      if (request.method === 'GET' && path === '/api/room') return send(200, view(room));
      if (request.method === 'GET' && ASSETS[path]) {
        const [file, type] = ASSETS[path]; return send(200, await readFile(resolve(ROOT, file)), type);
      }
      if (request.method !== 'POST') return send(404, { error: 'Route not found.' });
      if (!['/api/event', '/api/reset', '/api/checkout'].includes(path)) return send(404, { error: 'Route not found.' });
      if (request.headers.origin && request.headers.origin !== `http://${request.headers.host}`) return send(403, { error: 'Use this app from its own local page.' });
      if (!/^application\/json(?:;|$)/i.test(request.headers['content-type'] ?? '')) return send(415, { error: 'Send application/json.' });
      let raw = '';
      for await (const chunk of request) { raw += chunk; if (Buffer.byteLength(raw) > 16384) return send(413, { error: 'Message too large.' }); }
      let body; try { body = JSON.parse(raw); } catch { return send(400, { error: 'Invalid JSON.' }); }
      if (!body || typeof body !== 'object' || Array.isArray(body)) return send(400, { error: 'Send a JSON object.' });
      if (path === '/api/event') { room = applyEvent(room, body); return send(200, view(room)); }
      if (path === '/api/reset') { room = newRoom(); return send(200, view(room)); }
      if (body.mode !== 'fixed' && body.mode !== 'original') return send(400, { error: 'Choose original or fixed validation.' });
      const result = body.mode === 'fixed' ? validatePostcode(body.postcode) : { valid: legacyValid(body.postcode) };
      return send(200, { ...result, error: result.valid ? undefined : ERROR, orderPlaced: false });
    } catch (error) { return send(400, { error: error.message }); }
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT ?? 8904);
  createApp().listen(port, '127.0.0.1', () => console.log(`Shared checkout: http://127.0.0.1:${port}/`));
}
