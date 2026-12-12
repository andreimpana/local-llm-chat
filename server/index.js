// Local LLM Chat: HTTP server.
//
//   npm run dev   -> Vite dev server inside this server (hot reload), http://localhost:8000
//   npm start     -> builds the React app, then serves dist/, http://localhost:8000
//
// Also proxies /api/* to Ollama and exposes the tools the model can call:
// /tool/search (web search) and /tool/fetch (read a page).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { exec } from 'node:child_process';
import config, { ROOT } from './config.js';
import { webSearch } from './search.js';
import { fetchPage } from './fetch-page.js';

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.map': 'application/json',
  '.wasm': 'application/wasm',
};

function sendJson(res, obj, code = 200) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) });
  res.end(body);
}

function serveStatic(res, pathname) {
  let rel;
  try { rel = decodeURIComponent(pathname).replace(/^\/+/, '') || 'index.html'; } catch { rel = ''; }
  const full = path.resolve(config.distDir, rel);
  if (!rel || !full.startsWith(config.distDir + path.sep)) { res.writeHead(404); return res.end('Not found'); }
  fs.readFile(full, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    // Hashed build assets never change; index.html always should be re-checked.
    const cache = rel.startsWith('assets/') ? 'public, max-age=31536000, immutable' : 'no-cache';
    res.writeHead(200, { 'Content-Type': MIME[path.extname(full).toLowerCase()] || 'application/octet-stream', 'Cache-Control': cache });
    res.end(data);
  });
}

async function readBody(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  return chunks.length ? Buffer.concat(chunks) : undefined;
}

// Forward /api/* to Ollama and stream the reply back.
async function proxyToOllama(req, res) {
  const upstream = new AbortController();
  res.on('close', () => { if (!res.writableFinished) upstream.abort(); });   // Stop pressed -> Ollama stops too
  let r;
  try {
    r = await fetch(config.ollamaUrl + req.url, {
      method: req.method, headers: { 'Content-Type': 'application/json' },
      body: req.method === 'GET' ? undefined : await readBody(req), signal: upstream.signal,
    });
  } catch (e) {
    if (upstream.signal.aborted) return;
    return sendJson(res, { error: `Cannot reach Ollama at ${config.ollamaUrl}: ${e.cause?.code || e.message}` }, 502);
  }
  res.writeHead(r.status, { 'Content-Type': r.headers.get('content-type') || 'application/json' });
  try {
    for await (const chunk of r.body) res.write(chunk);   // Ollama streams NDJSON
  } catch { /* client went away */ }
  res.end();
}

// Block other websites open in your browser from using this server.
function originAllowed(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try { return ['localhost', '127.0.0.1'].includes(new URL(origin).hostname); } catch { return false; }
}

let vite = null;   // set in dev mode

async function handle(req, res) {
  if (!originAllowed(req)) { res.writeHead(403); return res.end('Forbidden origin'); }
  const { pathname, searchParams } = new URL(req.url, 'http://localhost');
  if (pathname.startsWith('/api/')) return proxyToOllama(req, res);
  if (pathname === '/tool/search' || pathname === '/tool/fetch') {
    try {
      if (pathname === '/tool/search') return sendJson(res, { results: await webSearch(searchParams.get('q') || '') });
      return sendJson(res, await fetchPage(searchParams.get('url') || ''));
    } catch (e) {
      return sendJson(res, { error: e.name === 'TimeoutError' ? 'the request timed out' : e.message });   // reported to the model
    }
  }
  if (vite) return vite.middlewares(req, res, () => { res.writeHead(404); res.end('Not found'); });
  if (req.method !== 'GET') { res.writeHead(405); return res.end(); }
  serveStatic(res, pathname);
}

const server = http.createServer((req, res) => {
  handle(req, res).catch(e => {
    if (!res.headersSent) sendJson(res, { error: e.message }, 500); else res.end();
  });
});

if (config.dev) {
  const { createServer } = await import('vite');
  vite = await createServer({
    root: ROOT,
    appType: 'spa',
    server: { middlewareMode: true, hmr: { server } },
  });
} else if (!fs.existsSync(path.join(config.distDir, 'index.html'))) {
  console.error('The app has not been built yet. Run "npm start" (which builds first) or "npm run build".');
  process.exit(1);
}

server.listen(config.port, '127.0.0.1', () => {
  const url = `http://localhost:${config.port}`;
  console.log(`Local LLM Chat running at ${url}${config.dev ? ' (dev mode, hot reload)' : ''}  (Ctrl+C to stop)`);
  console.log(`Ollama: ${config.ollamaUrl}`);
  console.log('Web search: search100x (free engines, results may be rate-limited)');
  if (config.openBrowser) {
    const cmd = process.platform === 'win32' ? `start "" "${url}"` : process.platform === 'darwin' ? `open "${url}"` : `xdg-open "${url}"`;
    exec(cmd);
  }
});

server.on('error', e => {
  console.error(e.code === 'EADDRINUSE'
    ? `Port ${config.port} is already in use. Stop the other server, or set PORT=8001 in .env.`
    : e.message);
  process.exit(1);
});
