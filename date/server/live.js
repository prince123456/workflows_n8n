// Live connections: presence, chat delivery, blind dates and call signalling.
import { WebSocketServer } from 'ws';
import webpush from 'web-push';
import { q, one } from './db.js';
import { readToken, limit } from './auth.js';
import { score, age } from './match.js';
import { scan } from './safety.js';
import { BLIND_PROMPTS, BRAND } from './data.js';
export const BLIND_MS = +process.env.BLIND_MS || 7 * 60000;
const socks = new Map(), queue = new Map(), rooms = new Map();
const vapid = process.env.VAPID_PUBLIC && process.env.VAPID_PRIVATE;
if (vapid) webpush.setVapidDetails('mailto:' + BRAND.mail, process.env.VAPID_PUBLIC, process.env.VAPID_PRIVATE);
export const online = id => socks.has(id);
export const queueSize = () => queue.size;
export function send(id, o) { const s = socks.get(id); if (!s) return false; const d = JSON.stringify(o); for (const w of s) if (w.readyState === 1) w.send(d); return true; }
export async function push(id, title, body, url = '/app') {
  if (online(id) || !vapid) return;
  const u = await one('SELECT push FROM users WHERE id=$1', [id]);
  if (u?.push) webpush.sendNotification(u.push, JSON.stringify({ title, body, url }), { TTL: 86400 }).catch(e => { if (e.statusCode === 404 || e.statusCode === 410) q('UPDATE users SET push=NULL WHERE id=$1', [id]).catch(() => {}); });
}
export function kick(id) { queue.delete(id); for (const w of socks.get(id) || []) w.close(4001, 'signed out'); }
export async function makeMatch(x, y, origin) {
  const [a, b] = x < y ? [x, y] : [y, x];
  const m = await one('INSERT INTO matches(a,b,origin) VALUES($1,$2,$3) ON CONFLICT(a,b) DO NOTHING RETURNING id', [a, b, origin]);
  if (!m) return (await one('SELECT id FROM matches WHERE a=$1 AND b=$2', [a, b])).id;
  await q("INSERT INTO events(uid,name,src,target) VALUES($1,'match',$2,$3)", [x, origin, y]);
  const names = Object.fromEntries((await q('SELECT id,name FROM users WHERE id IN ($1,$2)', [a, b])).map(r => [r.id, r.name]));
  for (const [me, o] of [[a, b], [b, a]]) { send(me, { t: 'match', id: m.id, name: names[o] }); push(me, 'It’s a match', `You and ${names[o]} can talk now.`, '/app#/chat/' + m.id); }
  return m.id;
}
export const blocked = (a, b) => one('SELECT 1 x FROM blocks WHERE (a=$1 AND b=$2) OR (a=$2 AND b=$1)', [a, b]);
export const fits = (x, y) => x.seeks.includes(y.gender) && y.seeks.includes(x.gender) && age(y.dob) >= x.age_min && age(y.dob) <= x.age_max && age(x.dob) >= y.age_min && age(x.dob) <= y.age_max;
const face = (u, o) => ({ name: o.name, age: age(o.dob), city: o.city, verified: o.verified, silk: o.silk, ...(({ pct, why }) => ({ pct, why }))(score(u, o)) });
async function tryPair(u, mode) {
  let best;
  for (const [id, w] of queue) {
    if (id === u.id || w.mode !== mode || !fits(u, w.u)) continue;
    const s = score(u, w.u).s; if (best && s <= best.s) continue;
    if (await blocked(u.id, id) || await one('SELECT 1 x FROM matches WHERE a=$1 AND b=$2', [Math.min(id, u.id), Math.max(id, u.id)])) continue;
    if (await one("SELECT 1 x FROM blinds WHERE ((a=$1 AND b=$2) OR (a=$2 AND b=$1)) AND created>now()-interval '14 days'", [u.id, id])) continue;
    best = { s, id, u: w.u };
  }
  if (!best || !queue.has(best.id) || !queue.has(u.id)) return;
  queue.delete(u.id); queue.delete(best.id);
  const { id } = await one('INSERT INTO blinds(a,b,mode) VALUES($1,$2,$3) RETURNING id', [u.id, best.id, mode]);
  const prompts = [...BLIND_PROMPTS].sort(() => Math.random() - .5).slice(0, 4);
  const r = { id, ids: [u.id, best.id], votes: {}, log: [], ends: Date.now() + BLIND_MS, open: true };
  rooms.set(id, r);
  r.timer = setTimeout(() => endBlind(r), BLIND_MS);
  send(u.id, { t: 'blind', id, mode, them: face(u, best.u), prompts, ms: BLIND_MS, caller: true });
  send(best.id, { t: 'blind', id, mode, them: face(best.u, u), prompts, ms: BLIND_MS, caller: false });
  q("INSERT INTO events(uid,name,target) VALUES($1,'blind',$2)", [u.id, best.id]).catch(() => {});
}
function endBlind(r, by) {
  if (!r.open) return; r.open = false; clearTimeout(r.timer);
  for (const id of r.ids) send(id, { t: 'blind_end', id: r.id, left: by != null && by !== id });
  q('UPDATE blinds SET log=$2 WHERE id=$1', [r.id, JSON.stringify(r.log.slice(-60))]).catch(() => {});
  setTimeout(() => rooms.delete(r.id), 10 * 60000).unref();
}
export async function blindVote(uid, id, yes) {
  const r = rooms.get(id); if (!r || !r.ids.includes(uid)) return { gone: true };
  if (r.votes[uid] == null) { r.votes[uid] = !!yes; await q(`UPDATE blinds SET ${r.ids[0] === uid ? 'va' : 'vb'}=$2 WHERE id=$1`, [id, !!yes]); }
  endBlind(r, uid);
  const other = r.ids.find(x => x !== uid);
  if (r.votes[uid] && r.votes[other]) { rooms.delete(id); return { match: await makeMatch(...r.ids, 'blind') }; }
  // Never tell anyone that the other person said no.
  return { waiting: r.votes[uid] };
}
export const blindPeer = (uid, id) => rooms.get(id)?.ids.includes(uid) ? rooms.get(id).ids.find(x => x !== uid) : null;
async function peerOf(uid, room) {
  const [k, id] = String(room).split(':');
  if (k === 'b') { const r = rooms.get(+id); return r?.open ? blindPeer(uid, +id) : null; }
  const m = await one('SELECT * FROM matches WHERE id=$1 AND (a=$2 OR b=$2)', [+id || 0, uid]);
  return m && m.call_a && m.call_b ? (m.a === uid ? m.b : m.a) : null;
}
export function attach(server) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 65536 });
  server.on('upgrade', (req, s, h) => req.url.startsWith('/ws') ? wss.handleUpgrade(req, s, h, w => wss.emit('connection', w)) : s.destroy());
  wss.on('connection', ws => {
    let me; ws.alive = true; ws.on('pong', () => ws.alive = true); ws.on('error', () => {});
    const late = setTimeout(() => me || ws.close(), 8000);
    ws.on('message', async raw => {
      try {
        const d = JSON.parse(raw);
        if (!me) {
          const t = d.t === 'auth' && readToken(d.token), u = t && await one("SELECT id FROM users WHERE id=$1 AND token_v=$2 AND status='active'", [t.id, t.v]);
          if (!u) return ws.close(4001, 'auth');
          me = u.id; clearTimeout(late); if (!socks.has(me)) socks.set(me, new Set()); socks.get(me).add(ws);
          return ws.send('{"t":"ready"}');
        }
        if (!limit('ws' + me, 400, 60)) return;
        if (d.t === 'typing') { const m = await one('SELECT a,b FROM matches WHERE id=$1 AND (a=$2 OR b=$2)', [+d.id || 0, me]); if (m) send(m.a === me ? m.b : m.a, { t: 'typing', id: d.id }); }
        else if (d.t === 'queue') {
          if (!limit('q' + me, 20, 600)) return ws.send(JSON.stringify({ t: 'err', m: 'Too many blind dates in a row. Take ten minutes.' }));
          const u = await one("SELECT * FROM users WHERE id=$1 AND status='active'", [me]); if (!u) return;
          const mode = d.mode === 'voice' ? 'voice' : 'text';
          queue.set(me, { u, mode }); send(me, { t: 'queued', n: queue.size }); await tryPair(u, mode);
        }
        else if (d.t === 'unqueue') queue.delete(me);
        else if (d.t === 'blind_msg') {
          const r = rooms.get(d.id), o = blindPeer(me, d.id), body = String(d.body || '').trim().slice(0, 500);
          if (!r?.open || !o || !body) return;
          const warn = scan(body); r.log.push({ u: me, m: body });
          if (warn === 'minor') await q("INSERT INTO reports(target,reason,detail,evidence) VALUES($1,'minor','Automatic: message in a blind date',$2)", [me, JSON.stringify([body])]);
          send(o, { t: 'blind_msg', id: d.id, body, warn });
        }
        else if (d.t === 'rtc') {
          const o = await peerOf(me, d.room); if (!o) return ws.send(JSON.stringify({ t: 'rtc', room: d.room, k: 'end', why: 'closed' }));
          if (!['ring', 'accept', 'offer', 'answer', 'ice', 'end', 'decline'].includes(d.k)) return;
          if (d.k === 'ring') {
            const u = await one('SELECT name FROM users WHERE id=$1', [me]);
            if (!online(o)) { push(o, 'Missed call', `${u.name} tried to call you.`); return ws.send(JSON.stringify({ t: 'rtc', room: d.room, k: 'end', why: 'offline' })); }
            return void send(o, { t: 'rtc', room: d.room, k: 'ring', video: !!d.video, name: u.name });
          }
          send(o, { t: 'rtc', room: d.room, k: d.k, data: d.data });
        }
      } catch (e) { console.error('ws', e.message); }
    });
    ws.on('close', () => {
      clearTimeout(late); if (!me) return; const s = socks.get(me); s?.delete(ws);
      if (s && !s.size) { socks.delete(me); queue.delete(me); for (const r of rooms.values()) if (r.open && r.ids.includes(me)) setTimeout(() => online(me) || endBlind(r, me), 15000).unref(); }
    });
  });
  setInterval(() => { for (const w of wss.clients) { if (!w.alive) { w.terminate(); continue; } w.alive = false; w.ping(); } }, 30000).unref();
}
// Ten minutes before nine, remind the people who said they would come.
setInterval(() => q("DELETE FROM secrets WHERE created<now()-interval '24 hours'").catch(() => {}), 1800000).unref();
let told = ''; setInterval(async () => { const n = new Date(Date.now() + 5.5 * 36e5), d = n.toISOString().slice(0, 10); if (told === d || n.getUTCHours() !== 20 || n.getUTCMinutes() < 50) return; told = d; try { for (const u of await q('SELECT uid FROM nights WHERE day=$1 AND coming', [d])) push(u.uid, 'Ten minutes', 'The lights go down at nine.', '/app#/tonight'); } catch (e) { console.error('remind', e.message); } }, 60000).unref();
