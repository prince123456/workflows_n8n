import { randomBytes, scrypt, timingSafeEqual, createHmac } from 'node:crypto';
import { promisify } from 'node:util';
const sc = promisify(scrypt);
if (process.env.NODE_ENV === 'production' && !process.env.SECRET) throw new Error('SECRET is required');
const SECRET = process.env.SECRET || randomBytes(32).toString('hex');
export const code = (n = 7) => [...randomBytes(n)].map(b => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
export async function hash(pw) { const s = randomBytes(16); return s.toString('hex') + ':' + (await sc(pw, s, 32)).toString('hex'); }
export async function check(pw, h) { const [s, k] = h.split(':'); return timingSafeEqual(await sc(pw, Buffer.from(s, 'hex'), 32), Buffer.from(k, 'hex')); }
export const mac = s => createHmac('sha256', SECRET).update(s).digest('base64url').slice(0, 32);
const eq = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
export const token = u => { const p = `${u.id}.${u.token_v}.${Date.now() + 60 * 864e5}`; return `${p}.${mac('t' + p)}`; };
export function readToken(t = '') { const m = /^(\d+)\.(\d+)\.(\d+)\.(.+)$/.exec(t); if (!m || +m[3] < Date.now() || !eq(m[4], mac('t' + m.slice(1, 4).join('.')))) return null; return { id: +m[1], v: +m[2] }; }
// Signed, short-lived media links, because <img> and <audio> cannot send a login header.
const day = () => Math.floor(Date.now() / 864e5);
export const media = (kind, id) => `/m/${kind}/${id}/${day() + 1}/${mac(`m${kind}${id}.${day() + 1}`)}`;
export const okMedia = (kind, id, d, s) => +d >= day() && eq(s, mac(`m${kind}${id}.${d}`));
const hits = new Map();
export function limit(key, max, sec) { const n = Date.now(), h = hits.get(key); if (!h || h.t < n) { hits.set(key, { c: 1, t: n + sec * 1000 }); return true; } return ++h.c <= max; }
setInterval(() => { const n = Date.now(); for (const [k, h] of hits) if (h.t < n) hits.delete(k); }, 60000).unref();
export const same = (a, b) => { const x = Buffer.from(mac('c' + a)), y = Buffer.from(mac('c' + b)); return timingSafeEqual(x, y); };
