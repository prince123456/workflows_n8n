import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { WebSocket } from 'ws';
import { scan } from '../server/safety.js';
import { learn, predict, score, km, band } from '../server/match.js';
const P = 3187, B = `http://localhost:${P}`, srv = spawn('node', ['server/index.js'], { env: { ...process.env, PORT: P, SETUP_CODE: 'open-sesame', BLIND_MS: '1500' }, stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise(r => srv.stdout.on('data', d => /listening/.test(d) && r())); test.after(() => srv.kill());
const call = async (t, path, body, method) => { const r = await fetch(B + '/api' + path, { method: method || (body ? 'POST' : 'GET'), headers: { 'content-type': 'application/json', ...(t ? { authorization: 'Bearer ' + t } : {}) }, body: body && JSON.stringify(body) }); return { s: r.status, j: await r.json() }; };
let n = 0; const person = (x = {}) => ({ email: `p${++n}@t.co`, pw: 'password1', name: 'Test', dob: '1998-01-01', gender: 'man', seeks: ['woman'], city: 'Surat', agree: true, answers: { plan: 0, fight: 0, text: 0, money: 0, family: 0, trip: 0, love: 0, party: 0 }, ...x });
const add = async x => { const r = await call(null, '/signup', person(x)); assert.equal(r.s, 200, r.j.error); const me = (await call(r.j.token, '/me')).j; return { t: r.j.token, id: me.id, me }; };
const JPG = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';
const sock = t => new Promise(ok => { const w = new WebSocket(`ws://localhost:${P}/ws`); w.log = []; w.on('open', () => w.send(JSON.stringify({ t: 'auth', token: t }))); w.on('message', m => { const d = JSON.parse(m); w.log.push(d); if (d.t === 'ready') ok(w); }); });
const until = async (w, t) => { for (let i = 0; i < 60; i++) { const x = w.log.find(d => d.t === t); if (x) return x; await new Promise(r => setTimeout(r, 100)); } throw Error('no ' + t); };
test('adults only, and terms are required', async () => {
  const d = new Date(); d.setFullYear(d.getFullYear() - 18); d.setDate(d.getDate() + 2);
  assert.equal((await call(null, '/signup', person({ dob: d.toISOString().slice(0, 10) }))).s, 403); assert.equal((await call(null, '/signup', person({ agree: false }))).s, 400);
});
test('photos stay sealed until a match and approval; strangers cannot read a chat', async () => {
  const a = await add({ gender: 'woman', seeks: ['man'] }), b = await add(), c = await add();
  assert.equal((await call(a.t, '/photos', { data: JPG, blur: JPG })).s, 200);
  let v = (await call(b.t, '/people/' + a.id)).j; assert.equal(v.sealed, true); assert.match(v.photos[0], /^\/m\/b\//); assert.ok(!JSON.stringify(v).match(/"(lat|lng|email|dob)"/));
  assert.equal((await fetch(B + v.photos[0].replace('/m/b/', '/m/c/'))).status, 403);
  assert.ok(!(await call(b.t, '/like', { to: a.id, kind: 'like' })).j.match); const m = (await call(a.t, '/like', { to: b.id, kind: 'like' })).j.match; assert.ok(m);
  assert.deepEqual((await call(b.t, '/people/' + a.id)).j.photos, []);
  assert.equal((await call(c.t, '/matches/' + m)).s, 404); assert.equal((await call(c.t, `/matches/${m}/text`, { body: 'hi' })).s, 404);
  assert.equal((await call(a.t, '/admin/claim', { code: 'nope' })).s, 403); assert.equal((await call(a.t, '/admin')).s, 403); assert.equal((await call(a.t, '/admin/claim', { code: 'open-sesame' })).s, 200); assert.equal((await call(b.t, '/admin/claim', { code: 'open-sesame' })).s, 403);
  const ph = (await call(a.t, '/admin')).j.photos.find(p => p.uid === a.id); await call(a.t, '/admin/photo/' + ph.id, { ok: true });
  assert.match((await call(b.t, '/people/' + a.id)).j.photos[0], /^\/m\/c\//);
  await call(b.t, '/block', { to: a.id }); assert.equal((await call(a.t, '/matches/' + m)).s, 404); assert.equal((await call(a.t, '/people/' + b.id)).s, 404);
});
test('an under-18 report hides the account at once', async () => {
  const a = await add({ gender: 'woman', seeks: ['man'] }), b = await add(); await call(a.t, '/report', { to: b.id, reason: 'minor' }); assert.equal((await call(b.t, '/me')).s, 401);
});
test('blind date: private votes, match only on two yeses', async () => {
  const mk = async () => { const a = await add({ gender: 'woman', seeks: ['man'], city: 'Kochi' }), b = await add({ city: 'Kochi' }); return [a, b, await sock(a.t), await sock(b.t)]; };
  const [a, b, wa, wb] = await mk(); wa.send('{"t":"queue","mode":"text"}'); await until(wa, 'queued'); wb.send('{"t":"queue","mode":"text"}'); const r = await until(wa, 'blind'); await until(wb, 'blind'); assert.equal(r.them.photos, undefined);
  wa.send(JSON.stringify({ t: 'blind_msg', id: r.id, body: 'hello' })); await until(wb, 'blind_msg'); await until(wa, 'blind_end');
  assert.deepEqual((await call(a.t, `/blind/${r.id}/vote`, { yes: true })).j, { waiting: true }); const no = (await call(b.t, `/blind/${r.id}/vote`, { yes: false })).j; assert.deepEqual(no, { waiting: false }); assert.ok(!wa.log.some(d => d.t === 'match'));
  assert.equal((await call(a.t, '/matches')).j.length, 0); wa.close(); wb.close();
});
test('secrets stay anonymous until both want each other', async () => {
  const a = await add({ gender: 'woman', seeks: ['man'], city: 'Goa', name: 'Zoya' }), b = await add({ city: 'Goa' });
  assert.equal((await call(a.t, '/secrets', { body: 'call me on 98765 43210' })).s, 400); assert.equal((await call(a.t, '/secrets', { body: 'show me your nude photo' })).s, 400); assert.equal((await call(a.t, '/secrets', { body: 'I like slow dances in the kitchen.' })).s, 200);
  const t = (await call(b.t, '/tonight')).j; assert.equal(t.secrets.length, 1); assert.deepEqual(Object.keys(t.secrets[0]).sort(), ['body', 'id']); assert.ok(!JSON.stringify(t).includes('Zoya'));
  const w = (await call(b.t, `/secrets/${t.secrets[0].id}/want`, { note: 'Which song?' })).j; assert.deepEqual(w, { ok: 1 }); const l = (await call(a.t, '/likes')).j; assert.equal(l[0].note, 'About your secret: Which song?'); assert.ok((await call(a.t, '/like', { to: b.id, kind: 'like' })).j.match);
});
test('nightly answers and cards open only after you answer too', async () => {
  const a = await add({ gender: 'woman', seeks: ['man'], city: 'Pune' }), b = await add({ city: 'Pune' }); await call(a.t, '/tonight/answer', { body: 'Rain on a tin roof.' });
  assert.equal((await call(b.t, '/tonight')).j.said.length, 0); await call(b.t, '/tonight/answer', { body: 'Old songs.' }); assert.equal((await call(b.t, '/tonight')).j.said[0].body, 'Rain on a tin roof.');
  await call(a.t, '/like', { to: b.id, kind: 'like' }); const m = (await call(b.t, '/like', { to: a.id, kind: 'like' })).j.match;
  const d = (await call(a.t, `/matches/${m}/play`, { level: 2 })).j; assert.equal(d.level, 0); assert.ok(d.card.q); await call(a.t, `/matches/${m}/play`, { body: 'hidden words' });
  const v = (await call(b.t, '/matches/' + m)).j; assert.equal(v.play.card.theirs, true); assert.ok(!JSON.stringify(v).includes('hidden words')); const r = (await call(b.t, `/matches/${m}/play`, { body: 'mine' })).j; assert.equal(r.msg.body.them, 'hidden words'); assert.equal(r.card, null);
  const c = await add({ city: 'Pune' }); assert.equal((await call(c.t, `/matches/${m}/play`, {})).s, 404);
});
test('deleting an account removes it', async () => { const a = await add(); assert.equal((await call(a.t, '/me/delete', { pw: 'bad' })).s, 403); assert.equal((await call(a.t, '/me/delete', { pw: 'password1' })).s, 200); assert.equal((await call(a.t, '/me')).s, 401); });
test('message checks', () => {
  for (const [t, w] of [['send me money on gpay', 'money'], ['pay ravi@okaxis', 'money'], ['call 98765 43210', 'contact'], ['see https://x.y', 'link'], ["i'm 16", 'minor'], ['I am 17 btw', 'minor'], ['I am 5 min away', null], ["I'm 27", null], ["i'm 10 minutes late", null], ['class was at 10', null], ['chai at 5?', null]]) assert.equal(scan(t), w, t);
});
test('the model learns a taste, and distances are coarse', () => {
  const base = { dob: '1998-01-01', bio: '', intent: 'open', answers: {}, langs: [], lat: 21.17, lng: 72.83, taste: {} }, me = { ...base, interests: ['Chai'] }, x = { ...base, interests: ['Trekking'] }, y = { ...base, interests: ['Gaming'] };
  for (let i = 0; i < 30; i++) { me.taste = learn(me, x, true); me.taste = learn(me, y, false); } assert.ok(predict(me, x) > .65 && predict(me, y) < .35); assert.ok(score(me, x).pct > score(me, y).pct); assert.equal(band(1), 'within 3 km'); assert.ok(km({ lat: 23.02, lng: 72.57 }, { lat: 21.17, lng: 72.83 }) > 190);
});
