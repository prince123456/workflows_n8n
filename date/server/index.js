import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { connect, one } from './db.js';
import { api } from './api.js';
import { attach } from './live.js';
import { site, missing } from './site.js';
import { okMedia } from './auth.js';
const WEB = new URL('../web/', import.meta.url), TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', woff2: 'font/woff2', webmanifest: 'application/manifest+json' };
const cache = new Map();
const HEAD = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin', 'x-frame-options': 'DENY', 'strict-transport-security': 'max-age=31536000', 'permissions-policy': 'camera=(self), microphone=(self), geolocation=(self)',
  'content-security-policy': "default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self' ws: wss:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'" };
function out(req, res, code, type, body, extra = {}) {
  const h = { ...HEAD, 'content-type': type, ...extra };
  if (/text|json|xml|svg|javascript/.test(type) && body.length > 900 && /gzip/.test(req.headers['accept-encoding'] || '')) { body = gzipSync(body); h['content-encoding'] = 'gzip'; h.vary = 'accept-encoding'; }
  res.writeHead(code, h); res.end(req.method === 'HEAD' ? undefined : body);
}
const read = req => new Promise((ok, no) => { let n = 0; const c = []; req.on('data', d => { n += d.length; if (n > 2.2e6) { no(new Error('big')); req.destroy(); } else c.push(d); }).on('end', () => { try { ok(c.length ? JSON.parse(Buffer.concat(c)) : {}); } catch { ok({}); } }).on('error', no); });
export const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x'), p = decodeURIComponent(url.pathname);
    if (p === '/healthz') { await one('SELECT 1 x'); return out(req, res, 200, 'text/plain', 'ok'); }
    if (p.startsWith('/api/')) {
      // Sign-in uses a header, not cookies, so the phone apps can call this from their own origin.
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization,content-type', 'access-control-allow-methods': 'GET,POST,PATCH,DELETE', 'cache-control': 'no-store' };
      if (req.method === 'OPTIONS') return out(req, res, 204, 'text/plain', '', cors);
      // Mobile networks in India put many people behind one address, so per-address limits are generous.
      const ip = (process.env.EDGE_KEY && req.headers['x-edge-key'] === process.env.EDGE_KEY && req.headers['x-real-ip']) || req.headers['cf-connecting-ip'] || (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress;
      const [code, o] = await api(req, url, req.method === 'GET' ? {} : await read(req), ip);
      return out(req, res, code, 'application/json', JSON.stringify(o), cors);
    }
    if (!['GET', 'HEAD'].includes(req.method)) return out(req, res, 405, 'text/plain', 'Not allowed');
    let m = /^\/m\/([cbv])\/(\d+)\/(\d+)\/([\w-]+)$/.exec(p);
    if (m) {
      const [, k, id, d, s] = m; if (!okMedia(k, id, d, s)) return out(req, res, 403, 'text/plain', 'This link has expired');
      const r = k === 'v' ? await one("SELECT data,mime FROM messages WHERE id=$1 AND kind='voice'", [+id]) : await one(`SELECT ${k === 'c' ? 'data' : 'blur AS data'} FROM photos WHERE id=$1`, [+id]);
      if (!r) return out(req, res, 404, 'text/plain', 'Gone'); const b = Buffer.from(r.data);
      return out(req, res, 200, r.mime || (b[0] === 0xff ? 'image/jpeg' : 'image/webp'), b, { 'cache-control': 'private, max-age=3600', 'cross-origin-resource-policy': 'cross-origin' });
    }
    if (p === '/app' || p === '/app/') return out(req, res, 200, TYPES.html, await readFile(new URL('app.html', WEB)), { 'cache-control': 'no-cache' });
    const pg = site(p); if (pg) return out(req, res, 200, pg[0], Buffer.from(pg[1]), { 'cache-control': 'public, max-age=300' });
    if (/^\/[\w-]+(\/[\w-]+)?\.[\w]+$/.test(p) || /^\/(fonts|icons)\/[\w.-]+$/.test(p)) {
      const ext = p.split('.').pop(); if (TYPES[ext]) try {
        if (!cache.has(p) || process.env.DEV) cache.set(p, await readFile(new URL('.' + p, WEB)));
        return out(req, res, 200, TYPES[ext], cache.get(p), { 'cache-control': /^\/fonts/.test(p) ? 'public, max-age=31536000, immutable' : p === '/sw.js' ? 'no-cache' : 'public, max-age=300', 'access-control-allow-origin': '*' });
      } catch {}
    }
    out(req, res, 404, TYPES.html, Buffer.from(missing()));
  } catch (e) { if (e.message !== 'big') console.error(e); if (!res.headersSent) out(req, res, e.message === 'big' ? 413 : e instanceof URIError ? 400 : 500, 'text/plain', 'Something went wrong'); }
});
await connect(); attach(server);
const port = process.env.PORT || 3000; server.listen(port, () => console.log('listening on ' + port));
process.on('SIGTERM', () => { server.close(); setTimeout(() => process.exit(0), 3000).unref(); });
