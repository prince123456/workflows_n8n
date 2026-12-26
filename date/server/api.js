import { q, one, count } from './db.js';
import { hash, check, token, readToken, media, limit, code, same } from './auth.js';
import { age, km, band, score, learn, quizScore } from './match.js';
import { scan, explicit } from './safety.js';
import * as D from './data.js';
import * as ai from './ai.js';
import { send, push, online, queueSize, makeMatch, blocked, fits, blindVote, blindPeer, kick, BLIND_MS } from './live.js';
class Bad extends Error { constructor(m, s = 400) { super(m); this.s = s; } }
const need = (v, m, s) => { if (!v) throw new Bad(m, s); return v; };
const txt = (v, n) => String(v ?? '').replace(/[\u0000-\u0008\u000b-\u001f]/g, '').trim().slice(0, n);
const pickAll = (v, ok, n = 40) => [...new Set(Array.isArray(v) ? v : [])].filter(x => ok.includes(x)).slice(0, n);
const today = () => new Date(Date.now() + 5.5 * 36e5).toISOString().slice(0, 10);
const ev = (uid, name, src, target) => q('INSERT INTO events(uid,name,src,target) VALUES($1,$2,$3,$4)', [uid, name, src ?? null, target ?? null]);
const pair = (a, b) => a < b ? [a, b] : [b, a];
const getMatch = async (me, id) => need(await one('SELECT * FROM matches WHERE id=$1 AND (a=$2 OR b=$2)', [+id || 0, me.id]), 'That chat is no longer available.', 404);
const other = (m, me) => m.a === me.id ? m.b : m.a;
function image(v, max) {
  const m = /^data:image\/(jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(v || ''); need(m, 'Use a photo from your phone.');
  const b = Buffer.from(m[2], 'base64'); need(b.length < max, 'That photo is too large.');
  need((b[0] === 0xff && b[1] === 0xd8) || b.toString('latin1', 8, 12) === 'WEBP', 'That file is not a photo.'); return b;
}
// The sealed version must really be tiny, so nobody can slip a clear, unreviewed photo past review.
function tiny(v) {
  const b = image(v, 6000); need(b[0] === 0xff, 'That photo could not be read.');
  for (let i = 2; i + 9 < b.length;) { if (b[i] !== 0xff) break; const k = b[i + 1]; if (k >= 0xc0 && k <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(k)) { need(b.readUInt16BE(i + 5) <= 32 && b.readUInt16BE(i + 7) <= 32, 'That photo could not be read.'); return b; } i += 2 + b.readUInt16BE(i + 2); }
  throw new Bad('That photo could not be read.');
}
async function photosFor(ids) {
  const m = new Map(ids.map(i => [i, []]));
  if (ids.length) for (const p of await q("SELECT id,uid,status FROM photos WHERE kind='photo' AND uid=ANY($1) AND status<>'rejected' ORDER BY id", [ids])) m.get(p.uid).push(p);
  return m;
}
// What one member may see of another. Clear photos only after a match, or if the owner chose open photos, and only once approved.
function view(me, o, ph, { matched } = {}) {
  const s = score(me, o), open = matched || !o.sealed;
  return { id: o.id, name: o.name, age: age(o.dob), gender: D.GENDERS[o.gender], city: o.city, bio: o.bio, intent: D.INTENTS[o.intent], interests: o.interests, langs: o.langs, verified: o.verified, silk: o.silk, near: band(km(me, o)), pct: s.pct, why: s.why, shared: s.shared, sealed: !open, online: online(o.id),
    photos: ph.filter(p => open ? p.status === 'ok' : true).map(p => media(open ? 'c' : 'b', p.id)), answers: matched ? o.answers : undefined };
}
async function mine(me) {
  const ph = await q("SELECT id,status FROM photos WHERE uid=$1 AND kind='photo' ORDER BY id", [me.id]), refs = await one('SELECT count(*)::int n FROM users WHERE referred_by=$1', [me.id]);
  const selfie = await one("SELECT status FROM photos WHERE uid=$1 AND kind='selfie' ORDER BY id DESC LIMIT 1", [me.id]);
  const steps = { photo: ph.length > 0, bio: me.bio.length >= 40, interests: me.interests.length >= 4, quiz: Object.keys(me.answers).length >= 6 };
  return { id: me.id, email: me.email, name: me.name, dob: me.dob, age: age(me.dob), gender: me.gender, seeks: me.seeks, bio: me.bio, city: me.city, intent: me.intent, interests: me.interests, langs: me.langs, answers: me.answers, age_min: me.age_min, age_max: me.age_max, km: me.km, sealed: me.sealed, silk: me.silk, nearby: me.nearby, paused: me.paused, verified: me.verified, selfie: selfie?.status, role: me.role, ref: me.ref_code, refs: refs.n, boost: me.boost_until && new Date(me.boost_until) > new Date() ? me.boost_until : null, learned: me.taste?._n || 0,
    steps, done: Math.round(Object.values(steps).filter(Boolean).length / 4 * 100), photos: ph.map(p => ({ id: p.id, url: media('c', p.id), status: p.status })) };
}
async function pool(me, extra = '', params = [], lim = 400) {
  const rad = me.km / 111, lr = rad / Math.max(.2, Math.cos(me.lat * Math.PI / 180));
  const r = await q(`SELECT * FROM users u WHERE u.id<>$1 AND u.status='active' AND NOT u.paused AND u.gender=ANY($2) AND $3=ANY(u.seeks)
    AND u.lat BETWEEN $4 AND $5 AND u.lng BETWEEN $6 AND $7
    AND NOT EXISTS(SELECT 1 FROM blocks b WHERE (b.a=$1 AND b.b=u.id) OR (b.b=$1 AND b.a=u.id)) ${extra} ORDER BY u.last_seen DESC LIMIT ${lim}`,
    [me.id, me.seeks, me.gender, me.lat - rad, me.lat + rad, me.lng - lr, me.lng + lr, ...params]);
  return r.filter(o => fits(me, o) && km(me, o) <= me.km);
}
const FRESH = "AND NOT EXISTS(SELECT 1 FROM likes l WHERE l.a=$1 AND l.b=u.id) AND NOT EXISTS(SELECT 1 FROM matches m WHERE (m.a=$1 AND m.b=u.id) OR (m.b=$1 AND m.a=u.id))";
async function canSee(me, id) {
  const o = need(await one("SELECT * FROM users WHERE id=$1 AND status='active'", [+id || 0]), 'That profile is no longer available.', 404);
  need(o.id !== me.id && !(await blocked(me.id, o.id)), 'That profile is no longer available.', 404); return o;
}
function quizIn(v) { const o = {}; for (const x of D.QUIZ) { const n = v?.[x.id]; if (Number.isInteger(n) && n >= 0 && n < x.a.length) o[x.id] = n; } return o; }
function place(b, cur) {
  const c = D.CITIES[b.city] || null; need(c || cur, 'Choose your city from the list.');
  let [lat, lng] = c || [cur.lat, cur.lng];
  if (Number.isFinite(b.lat) && Number.isFinite(b.lng) && Math.abs(b.lat) <= 90 && Math.abs(b.lng) <= 180) [lat, lng] = [b.lat, b.lng];
  return [Math.round(lat * 100) / 100, Math.round(lng * 100) / 100]; // about 1 km: the exact spot is never stored
}
const mailOn = () => !!(process.env.RESEND_KEY && process.env.MAIL_FROM);
async function say(me, m, kind, body, data, mime) {
  const o = other(m, me); need(!(await blocked(me.id, o)), 'That chat is no longer available.', 404);
  const warn = kind === 'text' ? scan(body) : null;
  const r = await one('INSERT INTO messages(match_id,sender,kind,body,data,mime,warn) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id,created', [m.id, me.id, kind, body, data ?? null, mime ?? null, warn]);
  await q('UPDATE matches SET last_at=now() WHERE id=$1', [m.id]);
  if (warn === 'minor') await q("INSERT INTO reports(target,reason,detail,evidence) VALUES($1,'minor','Automatic: message in a chat',$2)", [me.id, JSON.stringify([body])]);
  const out = { id: r.id, kind, body, created: r.created, url: kind === 'voice' ? media('v', r.id) : undefined };
  send(o, { t: 'msg', match: m.id, m: { ...out, mine: false, warn } }); push(o, me.name, kind === 'voice' ? 'Sent a voice note' : 'Sent you a message', '/app#/chat/' + m.id);
  return { ...out, mine: true };
}
async function like(me, o, kind, note, about) {
  need(limit('lk' + me.id, 120, 86400), 'That is a lot of choices for one day. Come back tomorrow.', 429); need(fits(me, o), 'That profile is no longer available.', 404);
  if (note) need(!['money', 'link', 'abuse', 'contact'].includes(scan(note)), 'Leave links, numbers and payment details out of a first note.');
  note = [about, note].filter(Boolean).join(' ') || null;
  await q('INSERT INTO likes(a,b,kind,note) VALUES($1,$2,$3,$4) ON CONFLICT(a,b) DO UPDATE SET kind=$3,note=coalesce($4,likes.note)', [me.id, o.id, kind, note]);
  await q('UPDATE users SET taste=$2 WHERE id=$1', [me.id, JSON.stringify(learn(me, o, kind === 'like'))]); await ev(me.id, kind, null, o.id);
  if (kind === 'pass') return { ok: 1 };
  if (await one("SELECT 1 x FROM likes WHERE a=$1 AND b=$2 AND kind='like'", [o.id, me.id])) return { match: await makeMatch(me.id, o.id, about ? 'secret' : 'like') };
  send(o.id, { t: 'liked' }); push(o.id, about ? 'Someone wants your secret' : 'Someone wants you', about ? 'Your secret got a reply.' : 'You have a new like waiting.', '/app#/chats'); return { ok: 1 };
}
async function clean(me, v, n, min, what) {
  const t = txt(v, n); need(t.length >= min, 'Write a little more.'); const w = scan(t);
  if (w === 'minor') await q("INSERT INTO reports(target,reason,detail,evidence) VALUES($1,'minor',$2,$3)", [me.id, 'Automatic: ' + what, JSON.stringify([t])]);
  need(!w, 'Leave numbers, links, payment details, ages and insults out of this.'); return t;
}
const nightQ = () => D.NIGHTLY[Math.floor((Date.now() + 5.5 * 36e5) / 864e5) % D.NIGHTLY.length];
const tease = t => need(!explicit(t), 'Keep it suggestive, not explicit. Leave something to imagine.');
const warmth = async m => { const r = await q('SELECT sender,count(*)::int n FROM messages WHERE match_id=$1 GROUP BY 1', [m.id]); return r.length < 2 ? 0 : Math.min(...r.map(x => x.n)); };
async function playState(me, m) { const p = await one('SELECT * FROM plays WHERE match_id=$1', [m.id]), w = await warmth(m); return { warmth: w, level: D.DECKS.filter(d => w >= d[1]).length - 1, card: p && p.card >= 0 ? { q: D.CARDS[p.card][1], mine: p.ans[me.id] ?? null, theirs: p.ans[other(m, me)] != null } : null }; }
const playBody = (me, b) => { const x = JSON.parse(b), o = Object.keys(x.a).find(k => +k !== me.id); return { q: x.q, me: x.a[me.id], them: x.a[o] }; };
// [method, path, access, handler]; access: 0 public, 1 member, 2 admin
export const routes = [
  ['GET', '/config', 0, async () => ({ brand: D.BRAND.name, genders: D.GENDERS, intents: D.INTENTS, interests: D.INTERESTS, langs: D.LANGS, cats: D.CATS, silks: D.SILKS, decks: D.DECKS, quiz: D.QUIZ, cities: Object.keys(D.CITIES), reasons: D.REASONS, vapid: process.env.VAPID_PUBLIC || null, reset: mailOn(), blindMs: BLIND_MS, today: today() })],
  ['POST', '/signup', 0, async ({ b, ip }) => {
    need(limit('su' + ip, 80, 3600), 'Too many new accounts from this network. Try again in an hour.', 429);
    const email = txt(b.email, 120).toLowerCase(), name = txt(b.name, 24);
    need(/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email), 'Enter a valid email address.'); need(String(b.pw || '').length >= 8 && String(b.pw).length <= 200, 'Use a password with at least 8 characters.');
    need(name.length >= 2 && !/[@\d]/.test(name), 'Enter your first name, without numbers.'); need(/^\d{4}-\d\d-\d\d$/.test(b.dob || '') && !isNaN(new Date(b.dob)), 'Enter your date of birth.');
    const a = age(b.dob); need(a >= 18, `${D.BRAND.name} is only for people who are 18 or older.`, 403); need(a < 100, 'Check the year in your date of birth.');
    need(D.GENDERS[b.gender], 'Choose your gender.'); const seeks = pickAll(b.seeks, Object.keys(D.GENDERS)); need(seeks.length, 'Choose who you want to meet.');
    need(b.agree === true, 'Please accept the terms and privacy policy.'); const [lat, lng] = place(b);
    need(!(await one('SELECT 1 x FROM users WHERE email=$1', [email])), 'That email already has an account. Sign in instead.', 409);
    const ref = b.ref && await one("SELECT id FROM users WHERE ref_code=$1 AND status='active'", [txt(b.ref, 12)]);
    const u = await one('INSERT INTO users(email,pw,name,dob,gender,seeks,city,lat,lng,ref_code,referred_by,src,answers,age_min,age_max) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING *',
      [email, await hash(String(b.pw)), name, b.dob, b.gender, seeks, b.city, lat, lng, code(), ref?.id ?? null, txt(b.src, 40) || (ref ? 'referral' : 'direct'), JSON.stringify(quizIn(b.answers)), Math.max(18, a - 7), a + 7]);
    await ev(u.id, 'signup', u.src);
    if (ref) { await q("UPDATE users SET boost_until=greatest(coalesce(boost_until,now()),now())+interval '24 hours' WHERE id IN ($1,$2)", [ref.id, u.id]); push(ref.id, 'Your friend joined', 'You both get a 24-hour boost.'); }
    return { token: token(u) };
  }],
  ['POST', '/login', 0, async ({ b, ip }) => {
    const email = txt(b.email, 120).toLowerCase(); need(limit('li' + ip, 200, 600) && limit('le' + email, 10, 600), 'Too many tries. Wait ten minutes.', 429);
    const u = await one('SELECT * FROM users WHERE email=$1', [email]); const ok = u ? await check(String(b.pw || ''), u.pw) : (await hash('x'), false);
    need(ok, 'Email or password is wrong.', 401); need(u.status === 'active', `This account is ${u.status === 'review' ? 'being reviewed after a report' : 'suspended'}. Write to ${D.BRAND.mail} to appeal.`, 403); return { token: token(u) };
  }],
  ['POST', '/forgot', 0, async ({ b, ip }) => {
    need(mailOn(), `Password reset by email is not switched on yet. Write to ${D.BRAND.mail}.`, 503); need(limit('fg' + ip, 5, 3600), 'Too many tries. Wait an hour.', 429);
    const u = await one('SELECT id,email FROM users WHERE email=$1', [txt(b.email, 120).toLowerCase()]);
    if (u) { const c = code(10); await q("UPDATE users SET reset_code=$2,reset_exp=now()+interval '30 minutes' WHERE id=$1", [u.id, await hash(c)]);
      await fetch('https://api.resend.com/emails', { method: 'POST', headers: { authorization: 'Bearer ' + process.env.RESEND_KEY, 'content-type': 'application/json' }, body: JSON.stringify({ from: process.env.MAIL_FROM, to: u.email, subject: `Your ${D.BRAND.name} reset code`, text: `Your code is ${c}. It works for 30 minutes. If you did not ask for it, ignore this email.` }) }).catch(e => console.error('mail', e.message)); }
    return { ok: 1 };
  }],
  ['POST', '/reset', 0, async ({ b, ip }) => {
    const email = txt(b.email, 120).toLowerCase(); need(limit('rs' + ip, 10, 1800) && limit('rs' + email, 8, 1800), 'Too many tries. Wait 30 minutes.', 429);
    const u = await one('SELECT * FROM users WHERE email=$1 AND reset_exp>now()', [email]);
    need(u?.reset_code && await check(txt(b.code, 20), u.reset_code), 'That code is wrong or has expired.'); need(String(b.pw || '').length >= 8, 'Use a password with at least 8 characters.');
    await q('UPDATE users SET pw=$2,reset_code=NULL,token_v=token_v+1 WHERE id=$1', [u.id, await hash(String(b.pw))]); return { ok: 1 };
  }],
  ['POST', '/visit', 0, async ({ b, ip }) => { if (limit('vi' + ip, 300, 3600)) await ev(null, 'visit', txt(b.src, 40) || 'direct'); return { ok: 1 }; }],
  ['POST', '/quiz', 0, async ({ b, ip }) => { need(limit('qz' + ip, 100, 3600), 'Too many quizzes. Try again later.', 429); const a = quizIn(b.answers); need(Object.keys(a).length === D.QUIZ.length, 'Answer every question first.'); const name = txt(b.name, 24); need(name.length >= 2, 'Add your first name.'); const c = code(8); await q('INSERT INTO quizzes(code,name,answers) VALUES($1,$2,$3)', [c, name, JSON.stringify(a)]); await ev(null, 'quiz_made'); return { code: c }; }],
  ['GET', '/quiz/:c', 0, async ({ p }) => { const z = need(await one('SELECT name FROM quizzes WHERE code=$1', [p.c]), 'That quiz link is not valid.', 404); return { name: z.name }; }],
  ['POST', '/quiz/:c', 0, async ({ p, b, ip }) => {
    need(limit('qa' + ip, 300, 3600), 'Too many tries. Try again later.', 429); const z = need(await one('SELECT * FROM quizzes WHERE code=$1', [p.c]), 'That quiz link is not valid.', 404), a = quizIn(b.answers); need(Object.keys(a).length === D.QUIZ.length, 'Answer every question first.');
    const s = quizScore(z.answers, a); await q('UPDATE quizzes SET plays=plays+1 WHERE code=$1', [p.c]); await ev(null, 'quiz_played');
    return { name: z.name, pct: Math.round(s.s * 100), rows: D.QUIZ.map(x => ({ q: x.q, them: x.a[z.answers[x.id]], you: x.a[a[x.id]], same: z.answers[x.id] === a[x.id] })) };
  }],

  ['GET', '/me', 1, async ({ me }) => mine(me)],
  ['GET', '/ice', 1, async () => ({ ice: [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }, ...(process.env.TURN_URL ? [{ urls: process.env.TURN_URL.split(','), username: process.env.TURN_USER, credential: process.env.TURN_PASS }] : [])], relay: process.env.TURN_ONLY === '1' })],
  ['PATCH', '/me', 1, async ({ me, b }) => {
    const s = {}; const num = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(+v || lo)));
    if ('name' in b) { s.name = txt(b.name, 24); need(s.name.length >= 2 && !/[@\d]/.test(s.name), 'Enter your first name, without numbers.'); }
    if ('bio' in b) { s.bio = txt(b.bio, 300); need(!['contact', 'link', 'money', 'abuse'].includes(scan(s.bio)), 'Leave phone numbers, links and payment details out of your bio.'); }
    if ('seeks' in b) { s.seeks = pickAll(b.seeks, Object.keys(D.GENDERS)); need(s.seeks.length, 'Choose who you want to meet.'); }
    if ('intent' in b) s.intent = need(D.INTENTS[b.intent] && b.intent, 'Choose what you are looking for.');
    if ('silk' in b) s.silk = need(D.SILKS[b.silk] && b.silk, 'Choose a silk.');
    if ('interests' in b) s.interests = pickAll(b.interests, D.INTERESTS, 10);
    if ('langs' in b) s.langs = pickAll(b.langs, D.LANGS, 6);
    if ('answers' in b) s.answers = JSON.stringify({ ...me.answers, ...quizIn(b.answers) });
    if ('age_min' in b || 'age_max' in b) { s.age_min = num(b.age_min ?? me.age_min, 18, 99); s.age_max = Math.max(s.age_min, num(b.age_max ?? me.age_max, 18, 99)); }
    if ('km' in b) s.km = num(b.km, 3, 500);
    for (const k of ['sealed', 'nearby', 'paused']) if (k in b) s[k] = !!b[k];
    if ('city' in b || 'lat' in b) { need(limit('loc' + me.id, 12, 86400), 'You have changed your location many times today. Try again tomorrow.', 429); [s.lat, s.lng] = place(b, me); if (D.CITIES[b.city]) s.city = b.city; }
    if ('push' in b) s.push = b.push && /^https:\/\/[^/]*(googleapis\.com|mozilla\.com|windows\.com|apple\.com)\//.test(b.push.endpoint || '') ? JSON.stringify(b.push) : null;
    const k = Object.keys(s); if (!k.length) return mine(me);
    return mine(await one(`UPDATE users SET ${k.map((x, i) => `${x}=$${i + 2}`).join(',')} WHERE id=$1 RETURNING *`, [me.id, ...Object.values(s)]));
  }],
  ['POST', '/me/delete', 1, async ({ me, b }) => { need(await check(String(b.pw || ''), me.pw), 'Password is wrong.', 403); kick(me.id); await q('DELETE FROM users WHERE id=$1', [me.id]); return { ok: 1 }; }],
  ['POST', '/me/signout-all', 1, async ({ me }) => { await q('UPDATE users SET token_v=token_v+1 WHERE id=$1', [me.id]); kick(me.id); return { ok: 1 }; }],
  ['GET', '/me/export', 1, async ({ me }) => { const { pw, reset_code, token_v, ...u } = me; return { profile: u, likes: await q('SELECT b,kind,note,created FROM likes WHERE a=$1', [me.id]), matches: await q('SELECT id,created FROM matches WHERE a=$1 OR b=$1', [me.id]), messages: await q('SELECT match_id,kind,body,created FROM messages WHERE sender=$1', [me.id]), plans: await q('SELECT * FROM plans WHERE uid=$1', [me.id]), secrets: await q('SELECT body,created FROM secrets WHERE uid=$1', [me.id]), nightly: await q('SELECT day,body FROM replies WHERE uid=$1', [me.id]) }; }],
  ['POST', '/photos', 1, async ({ me, b }) => {
    const kind = b.kind === 'selfie' ? 'selfie' : 'photo'; need(limit('ph' + me.id, 20, 3600), 'Too many uploads. Try again in an hour.', 429);
    if (kind === 'photo') need((await one("SELECT count(*)::int n FROM photos WHERE uid=$1 AND kind='photo'", [me.id])).n < 4, 'You can add up to 4 photos. Remove one first.');
    else await q("DELETE FROM photos WHERE uid=$1 AND kind='selfie'", [me.id]);
    await q('INSERT INTO photos(uid,kind,data,blur) VALUES($1,$2,$3,$4)', [me.id, kind, image(b.data, 900000), tiny(b.blur)]); return mine(me);
  }],
  ['DELETE', '/photos/:id', 1, async ({ me, p }) => { await q('DELETE FROM photos WHERE id=$1 AND uid=$2', [+p.id || 0, me.id]); return mine(me); }],

  ['GET', '/discover', 1, async ({ me, s }) => {
    const cat = s.get('cat'), by = { serious: o => ['serious', 'marriage'].includes(o.intent), travel: o => o.intent === 'travel' || o.interests.some(i => ['Road trips', 'Trekking', 'Beaches'].includes(i)), active: o => o.interests.some(i => ['Cricket', 'Badminton', 'Gym', 'Running', 'Yoga', 'Trekking'].includes(i)), arts: o => o.interests.some(i => ['Reading', 'Poetry', 'Photography', 'Art', 'Indie music', 'Singing'].includes(i)), food: o => o.interests.some(i => ['Chai', 'Coffee', 'Street food', 'Cooking'].includes(i)), friends: o => o.intent === 'friends' }[cat];
    let c = await pool(me, FRESH); if (by) c = c.filter(by);
    const now = new Date(), day = today(), rank = c.map(o => ({ o, r: score(me, o).s + (o.boost_until && new Date(o.boost_until) > now ? .12 : 0) + (now - new Date(o.last_seen) < 3 * 864e5 ? .05 : 0) + (Math.sin(o.id * 12.9 + me.id * 78.2 + day.slice(8) * 3) + 1) * .03 })).sort((x, y) => y.r - x.r).slice(0, 15);
    const ph = await photosFor(rank.map(x => x.o.id));
    // Today's letter: the single best match of the day, always with photos sealed.
    const cards = rank.map(x => view(me, x.o, ph.get(x.o.id)));
    if (cards[0] && !by) { cards[0].letter = true; cards[0].sealed = true; cards[0].photos = ph.get(cards[0].id).map(p => media('b', p.id)); }
    return { cards, city: (await one('SELECT count(*)::int n FROM users WHERE city=$1', [me.city])).n };
  }],
  ['GET', '/nearby', 1, async ({ me }) => { need(me.nearby, 'Turn on Nearby in your settings to see who is close.', 403); const c = (await pool(me, 'AND u.nearby')).map(o => ({ o, d: km(me, o) })).sort((x, y) => x.d - y.d).slice(0, 60), ph = await photosFor(c.map(x => x.o.id)); return c.map(x => view(me, x.o, ph.get(x.o.id))); }],
  ['GET', '/people/:id', 1, async ({ me, p }) => { const o = await canSee(me, p.id), m = await one('SELECT id FROM matches WHERE a=$1 AND b=$2', pair(me.id, o.id)); need(m || fits(me, o) || await one("SELECT 1 x FROM joins j JOIN plans p ON p.id=j.plan_id WHERE p.uid=$1 AND j.uid=$2", [me.id, o.id]), 'That profile is no longer available.', 404); if (limit(`vw${me.id}.${o.id}`, 1, 3600)) await ev(me.id, 'view', null, o.id); return { ...view(me, o, (await photosFor([o.id])).get(o.id), { matched: !!m }), match: m?.id }; }],
  ['POST', '/like', 1, async ({ me, b }) => like(me, await canSee(me, b.to), b.kind === 'like' ? 'like' : 'pass', txt(b.note, 200))],
  ['POST', '/undo', 1, async ({ me, b }) => { await q("DELETE FROM likes WHERE a=$1 AND b=$2 AND kind='pass'", [me.id, +b.to || 0]); return { ok: 1 }; }],
  ['GET', '/likes', 1, async ({ me }) => {
    const r = await q(`SELECT u.*,l.note FROM likes l JOIN users u ON u.id=l.a WHERE l.b=$1 AND l.kind='like' AND u.status='active' AND NOT EXISTS(SELECT 1 FROM likes x WHERE x.a=$1 AND x.b=l.a)
      AND NOT EXISTS(SELECT 1 FROM blocks b WHERE (b.a=$1 AND b.b=l.a) OR (b.b=$1 AND b.a=l.a)) ORDER BY l.created DESC LIMIT 50`, [me.id]), ph = await photosFor(r.map(x => x.id));
    return r.map(o => ({ ...view(me, o, ph.get(o.id)), note: o.note }));
  }],
  ['GET', '/matches', 1, async ({ me }) => {
    const r = await q(`SELECT u.*,m.id mid,m.origin,m.last_at,l.body lbody,l.kind lkind,l.sender lsender,(SELECT count(*)::int FROM messages x WHERE x.match_id=m.id AND x.sender<>$1 AND x.read_at IS NULL) unread
      FROM matches m JOIN users u ON u.id=CASE WHEN m.a=$1 THEN m.b ELSE m.a END LEFT JOIN LATERAL(SELECT body,kind,sender FROM messages WHERE match_id=m.id ORDER BY id DESC LIMIT 1) l ON TRUE
      WHERE (m.a=$1 OR m.b=$1) AND u.status='active' ORDER BY m.last_at DESC LIMIT 200`, [me.id]), ph = await photosFor(r.map(x => x.id));
    return r.map(o => ({ id: o.mid, origin: o.origin, at: o.last_at, unread: o.unread, last: o.lkind ? (o.lsender === me.id && o.lkind !== 'play' ? 'You: ' : '') + (o.lkind === 'voice' ? 'Voice note' : o.lkind === 'play' ? 'You both answered a card' : o.lbody) : null, them: { id: o.id, name: o.name, silk: o.silk, online: online(o.id), verified: o.verified, photo: ph.get(o.id).filter(p => p.status === 'ok').map(p => media('c', p.id))[0] } }));
  }],
  ['GET', '/matches/:id', 1, async ({ me, p, s }) => {
    const m = await getMatch(me, p.id), o = need(await one("SELECT * FROM users WHERE id=$1 AND status='active'", [other(m, me)]), 'That chat is no longer available.', 404), before = +s.get('before') || 2147483647;
    const r = (await q('SELECT id,sender,kind,body,warn,read_at,created FROM messages WHERE match_id=$1 AND id<$2 ORDER BY id DESC LIMIT 60', [m.id, before])).reverse();
    if (await count('UPDATE messages SET read_at=now() WHERE match_id=$1 AND sender<>$2 AND read_at IS NULL', [m.id, me.id])) send(o.id, { t: 'read', match: m.id });
    return { id: m.id, origin: m.origin, them: view(me, o, (await photosFor([o.id])).get(o.id), { matched: true }), calls: { me: m.a === me.id ? m.call_a : m.call_b, them: m.a === me.id ? m.call_b : m.call_a },
      play: await playState(me, m), messages: r.map(x => ({ id: x.id, kind: x.kind, body: x.kind === 'play' ? playBody(me, x.body) : x.body, created: x.created, mine: x.sender === me.id, read: !!x.read_at, warn: x.sender === me.id ? null : x.warn, url: x.kind === 'voice' ? media('v', x.id) : undefined })) };
  }],
  ['POST', '/matches/:id/read', 1, async ({ me, p }) => { const m = await getMatch(me, p.id); if (await count('UPDATE messages SET read_at=now() WHERE match_id=$1 AND sender<>$2 AND read_at IS NULL', [m.id, me.id])) send(other(m, me), { t: 'read', match: m.id }); return { ok: 1 }; }],
  ['POST', '/matches/:id/text', 1, async ({ me, p, b }) => { need(limit('tx' + me.id, 60, 60), 'Slow down a little.', 429); const body = txt(b.body, 2000); need(body, 'Write something first.'); return say(me, await getMatch(me, p.id), 'text', body); }],
  ['POST', '/matches/:id/voice', 1, async ({ me, p, b }) => { need(limit('vo' + me.id, 30, 600), 'Slow down a little.', 429); const x = /^data:(audio\/(?:webm|mp4|ogg))[^,]*;base64,([A-Za-z0-9+/=]+)$/.exec(b.data || ''); need(x, 'That recording could not be read.'); const d = Buffer.from(x[2], 'base64'); need(d.length < 1200000, 'Keep voice notes under a minute.'); return say(me, await getMatch(me, p.id), 'voice', '', d, x[1]); }],
  ['POST', '/matches/:id/calls', 1, async ({ me, p, b }) => { const m = await getMatch(me, p.id), k = m.a === me.id ? 'call_a' : 'call_b'; const n = await one(`UPDATE matches SET ${k}=$2 WHERE id=$1 RETURNING *`, [m.id, !!b.on]); send(other(m, me), { t: 'calls', match: m.id, on: !!b.on }); return { me: n[k], them: k === 'call_a' ? n.call_b : n.call_a }; }],
  ['DELETE', '/matches/:id', 1, async ({ me, p }) => { const m = await getMatch(me, p.id), o = other(m, me); await q('DELETE FROM matches WHERE id=$1', [m.id]); await q("INSERT INTO likes(a,b,kind) VALUES($1,$2,'pass') ON CONFLICT(a,b) DO UPDATE SET kind='pass'", [me.id, o]); send(o, { t: 'gone', match: m.id }); return { ok: 1 }; }],
  ['POST', '/matches/:id/ideas', 1, async ({ me, p, b }) => { need(limit('ai' + me.id, 30, 3600), 'That is enough ideas for now. Try again later.', 429); const m = await getMatch(me, p.id), o = await one('SELECT * FROM users WHERE id=$1', [other(m, me)]); return { ideas: await (b.kind === 'date' ? ai.datePlan : ai.icebreakers)(me, o) }; }],
  ['POST', '/bio-ideas', 1, async ({ me }) => { need(limit('ai' + me.id, 30, 3600), 'That is enough ideas for now. Try again later.', 429); return { ideas: await ai.bioHelp(me) }; }],

  ['GET', '/tonight', 1, async ({ me }) => {
    const d = today(), isNew = await count('INSERT INTO nights(uid,day) VALUES($1,$2) ON CONFLICT DO NOTHING', [me.id, d]);
    const nights = (await one("SELECT count(*)::int n FROM nights WHERE uid=$1 AND day>$2::date-7", [me.id, d])).n; let boosted = false;
    if (isNew && nights === 3) { await q("UPDATE users SET boost_until=greatest(coalesce(boost_until,now()),now()+interval '12 hours') WHERE id=$1", [me.id]); boosted = true; }
    const mine = await one('SELECT body FROM replies WHERE uid=$1 AND day=$2', [me.id, d]), near = await pool(me), ids = near.map(o => o.id), by = new Map(near.map(o => [o.id, o]));
    const said = mine && ids.length ? await q('SELECT uid,body FROM replies WHERE day=$1 AND uid=ANY($2) ORDER BY created DESC LIMIT 20', [d, ids]) : [], ph = await photosFor(said.map(x => x.uid));
    const sec = ids.length ? await q("SELECT s.id,s.uid,s.body FROM secrets s WHERE s.uid=ANY($1) AND s.created>now()-interval '24 hours' AND NOT EXISTS(SELECT 1 FROM likes l WHERE l.a=$2 AND l.b=s.uid) AND NOT EXISTS(SELECT 1 FROM matches m WHERE (m.a=$2 AND m.b=s.uid) OR (m.b=$2 AND m.a=s.uid)) ORDER BY s.created DESC LIMIT 20", [ids, me.id]) : [];
    return { waiting: queueSize(), coming: (await one('SELECT count(*)::int n FROM nights WHERE day=$1 AND coming', [d])).n, going: (await one('SELECT coming FROM nights WHERE uid=$1 AND day=$2', [me.id, d])).coming, nights, boosted, q: nightQ(), mine: mine?.body ?? null, said: said.map(x => ({ body: x.body, who: view(me, by.get(x.uid), ph.get(x.uid)) })),
      // Secrets carry no name, age or profile link. The writer is known only after a match.
      secrets: sec.map(x => ({ id: x.id, body: x.body })), secret: (await one("SELECT body FROM secrets WHERE uid=$1 AND created>now()-interval '24 hours'", [me.id]))?.body ?? null };
  }],
  ['POST', '/tonight/coming', 1, async ({ me, b }) => { await q('INSERT INTO nights(uid,day,coming) VALUES($1,$2,$3) ON CONFLICT(uid,day) DO UPDATE SET coming=$3', [me.id, today(), !!b.on]); return { ok: 1 }; }],
  ['POST', '/tonight/answer', 1, async ({ me, b }) => { const t = await clean(me, b.body, 200, 3, 'nightly answer'); tease(t); await q('INSERT INTO replies(uid,day,body) VALUES($1,$2,$3) ON CONFLICT(uid,day) DO UPDATE SET body=$3', [me.id, today(), t]); return { ok: 1 }; }],
  ['POST', '/secrets', 1, async ({ me, b }) => { need(limit('sc' + me.id, 5, 86400), 'Enough secrets for one day.', 429); const t = await clean(me, b.body, 180, 10, 'secret'); tease(t); await q('DELETE FROM secrets WHERE uid=$1', [me.id]); await q('INSERT INTO secrets(uid,body) VALUES($1,$2)', [me.id, t]); return { ok: 1 }; }],
  ['DELETE', '/secrets', 1, async ({ me }) => { await q('DELETE FROM secrets WHERE uid=$1', [me.id]); return { ok: 1 }; }],
  ['POST', '/secrets/:id/want', 1, async ({ me, p, b }) => { const s = need(await one("SELECT * FROM secrets WHERE id=$1 AND created>now()-interval '24 hours'", [+p.id || 0]), 'That secret has faded.', 404); return like(me, await canSee(me, s.uid), 'like', txt(b.note, 160), 'About your secret:' + (txt(b.note, 160) ? '' : ' tell me more.')); }],
  ['POST', '/matches/:id/play', 1, async ({ me, p, b }) => {
    const m = await getMatch(me, p.id), st = await playState(me, m), o = other(m, me); need(!(await blocked(me.id, o)), 'That chat is no longer available.', 404);
    if (b.body == null) {
      if (st.card) return st; const r = await one('SELECT used FROM plays WHERE match_id=$1', [m.id]), used = r?.used || [], lvl = Math.max(0, Math.min(st.level, +b.level || 0));
      let c = D.CARDS.map((x, i) => i).filter(i => D.CARDS[i][0] === lvl && !used.includes(i)); if (!c.length) c = D.CARDS.map((x, i) => i).filter(i => D.CARDS[i][0] === lvl); const i = c[Math.floor(Math.random() * c.length)];
      await q("INSERT INTO plays(match_id,card,used) VALUES($1,$2,ARRAY[$2]::int[]) ON CONFLICT(match_id) DO UPDATE SET card=$2,ans='{}',used=array_append(plays.used,$2)", [m.id, i]);
      send(o, { t: 'play', match: m.id }); push(o, me.name, 'Drew a card for the two of you.', '/app#/chat/' + m.id); return playState(me, m);
    }
    need(st.card, 'Draw a card first.'); const t = await clean(me, b.body, 300, 1, 'card answer');
    const r = await one('UPDATE plays SET ans=ans||$2::jsonb WHERE match_id=$1 RETURNING *', [m.id, JSON.stringify({ [me.id]: t })]);
    if (Object.keys(r.ans).length < 2) { send(o, { t: 'play', match: m.id }); push(o, me.name, 'Answered. Answer too, to see it.', '/app#/chat/' + m.id); return playState(me, m); }
    // Both answers open at the same moment.
    const body = JSON.stringify({ q: D.CARDS[r.card][1], a: r.ans }), x = await one("INSERT INTO messages(match_id,sender,kind,body) VALUES($1,$2,'play',$3) RETURNING id,created", [m.id, me.id, body]);
    await q("UPDATE plays SET card=-1,ans='{}' WHERE match_id=$1", [m.id]); await q('UPDATE matches SET last_at=now() WHERE id=$1', [m.id]);
    send(o, { t: 'msg', match: m.id, m: { id: x.id, kind: 'play', body: playBody({ id: o }, body), created: x.created, mine: false } });
    return { ...await playState(me, m), msg: { id: x.id, kind: 'play', body: playBody(me, body), created: x.created, mine: true } };
  }],

  ['GET', '/blind', 1, async () => ({ waiting: queueSize() })],
  ['POST', '/blind/:id/vote', 1, async ({ me, p, b }) => blindVote(me.id, +p.id, b.yes)],

  ['GET', '/plans', 1, async ({ me, s }) => {
    const own = s.get('mine'), cat = D.CATS[s.get('cat')] ? s.get('cat') : null, city = D.CITIES[s.get('city')] ? s.get('city') : null;
    if (own) { const r = await q('SELECT * FROM plans WHERE uid=$1 ORDER BY d_from', [me.id]); const j = r.length ? await q("SELECT j.id jid,j.plan_id,j.note jnote,j.status jstatus,u.* FROM joins j JOIN users u ON u.id=j.uid WHERE j.plan_id=ANY($1) AND j.status<>'no' AND u.status='active' AND NOT EXISTS(SELECT 1 FROM blocks b WHERE (b.a=$2 AND b.b=u.id) OR (b.b=$2 AND b.a=u.id)) ORDER BY j.id", [r.map(x => x.id), me.id]) : [], ph = await photosFor(j.map(x => x.id)); return r.map(x => ({ ...x, mine: true, joins: j.filter(y => y.plan_id === x.id).map(y => ({ id: y.jid, note: y.jnote, status: y.jstatus, who: view(me, y, ph.get(y.id)) })) })); }
    const r = await q(`SELECT p.id pid,p.cat,p.title,p.note,p.city pcity,p.d_from,p.d_to,j.status js,u.* FROM plans p JOIN users u ON u.id=p.uid LEFT JOIN joins j ON j.plan_id=p.id AND j.uid=$1
      WHERE u.id<>$1 AND u.status='active' AND NOT u.paused AND p.d_to>=$2 AND u.gender=ANY($3) AND $4=ANY(u.seeks) AND ($5::text IS NULL OR p.cat=$5) AND ($6::text IS NULL OR p.city=$6)
      AND NOT EXISTS(SELECT 1 FROM blocks b WHERE (b.a=$1 AND b.b=u.id) OR (b.b=$1 AND b.a=u.id)) ORDER BY p.d_from LIMIT 200`, [me.id, today(), me.seeks, me.gender, cat, city]);
    const f = r.filter(o => fits(me, o) && (city || cat === 'travel' || o.cat === 'travel' || o.pcity === me.city || km(me, { lat: D.CITIES[o.pcity]?.[0], lng: D.CITIES[o.pcity]?.[1] }) <= me.km)).slice(0, 60), ph = await photosFor(f.map(x => x.id));
    return f.map(o => ({ id: o.pid, cat: o.cat, title: o.title, note: o.note, city: o.pcity, d_from: o.d_from, d_to: o.d_to, joined: o.js, who: view(me, o, ph.get(o.id)) }));
  }],
  ['POST', '/plans', 1, async ({ me, b }) => {
    need(limit('pl' + me.id, 10, 86400), 'You can post 10 plans a day.', 429); const title = txt(b.title, 80), note = txt(b.note, 300), d = /^\d{4}-\d\d-\d\d$/;
    need(D.CATS[b.cat], 'Choose a kind of date.'); need(title.length >= 5, 'Give the plan a title.'); need(D.CITIES[b.city], 'Choose a city.'); need(d.test(b.d_from) && b.d_from >= today(), 'Choose a date from today onwards.');
    const to = d.test(b.d_to || '') ? b.d_to : b.d_from; need(to >= b.d_from && new Date(to) - new Date(b.d_from) <= 60 * 864e5, 'The end date must be after the start, within 60 days.'); need(!['money', 'link', 'contact', 'abuse'].includes(scan(title + ' ' + note)), 'Leave links, numbers and payment details out of a plan.');
    await ev(me.id, 'plan', b.cat); return one('INSERT INTO plans(uid,cat,title,note,city,d_from,d_to) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id', [me.id, b.cat, title, note, b.city, b.d_from, to]);
  }],
  ['DELETE', '/plans/:id', 1, async ({ me, p }) => { await q('DELETE FROM plans WHERE id=$1 AND uid=$2', [+p.id || 0, me.id]); return { ok: 1 }; }],
  ['POST', '/plans/:id/join', 1, async ({ me, p, b }) => {
    const x = need(await one('SELECT * FROM plans WHERE id=$1 AND d_to>=$2', [+p.id || 0, today()]), 'That plan is over.', 404), o = await canSee(me, x.uid); need(fits(me, o), 'That plan is no longer available.', 404); need(limit('jn' + me.id, 30, 86400), 'That is enough requests for today.', 429);
    const note = txt(b.note, 200); need(!['money', 'link', 'contact', 'abuse'].includes(scan(note)), 'Leave links, numbers and payment details out of a request.');
    await q('INSERT INTO joins(plan_id,uid,note) VALUES($1,$2,$3) ON CONFLICT DO NOTHING', [x.id, me.id, note]); send(o.id, { t: 'join' }); push(o.id, 'Someone wants to join', x.title, '/app#/dates'); return { ok: 1 };
  }],
  ['POST', '/joins/:id', 1, async ({ me, p, b }) => { const j = need(await one('SELECT j.*,p.uid owner FROM joins j JOIN plans p ON p.id=j.plan_id WHERE j.id=$1 AND p.uid=$2', [+p.id || 0, me.id]), 'That request is gone.', 404); await canSee(me, j.uid); await q('UPDATE joins SET status=$2 WHERE id=$1', [j.id, b.yes ? 'yes' : 'no']); return b.yes ? { match: await makeMatch(me.id, j.uid, 'plan') } : { ok: 1 }; }],

  ['GET', '/insights', 1, async ({ me }) => {
    const n = async (s, x = [me.id]) => (await one(s, x)).n, given = await n("SELECT count(*)::int n FROM likes WHERE a=$1 AND kind='like'"), got = await n("SELECT count(*)::int n FROM likes WHERE b=$1 AND kind='like'"), seen = await n("SELECT count(*)::int n FROM likes WHERE b=$1"), views = await n("SELECT count(*)::int n FROM events WHERE target=$1 AND name='view'"), matches = await n('SELECT count(*)::int n FROM matches WHERE a=$1 OR b=$1');
    const talked = await n('SELECT count(DISTINCT m.id)::int n FROM matches m JOIN messages x ON x.match_id=m.id WHERE m.a=$1 OR m.b=$1'), bl = await n('SELECT count(*)::int n FROM blinds WHERE a=$1 OR b=$1');
    const days = await q("SELECT to_char(created+interval '330 minutes','YYYY-MM-DD') d,count(*)::int n FROM likes WHERE b=$1 AND kind='like' AND created>now()-interval '14 days' GROUP BY 1", [me.id]);
    const taste = Object.entries(me.taste || {}).filter(([k, v]) => k.startsWith('i:') && Math.abs(v) > .02).sort((x, y) => y[1] - x[1]), tips = [], w = await mine(me);
    if (!w.steps.photo) tips.push('Add a photo. It stays sealed until you match, but people like knowing it is there.'); if (!w.steps.quiz) tips.push('Finish the eight questions. They are the largest part of your match score.'); if (!w.steps.bio) tips.push('Write two or three lines about yourself. Specific beats clever.'); if (!me.verified) tips.push('Get verified with a selfie, so people know you are real.');
    if (given > 15 && got < given / 10) tips.push('Send a note with your like. It gives the other person something to answer.'); if (matches > talked) tips.push(`${matches - talked} of your matches have no messages yet. Ask for conversation ideas in the chat.`); if (!bl) tips.push('Try one blind date. Seven minutes, no photos.');
    return { views, given, got, seen, matches, talked, blinds: bl, rate: seen ? Math.round(got / seen * 100) : null, learned: me.taste?._n || 0, likes: taste.filter(x => x[1] > 0).slice(0, 5).map(x => x[0].slice(2)), days, tips: tips.slice(0, 3) };
  }],
  ['POST', '/report', 1, async ({ me, b }) => {
    need(D.REASONS[b.reason], 'Choose what happened.'); need(limit('rp' + me.id, 20, 86400), 'Too many reports today. Write to ' + D.BRAND.mail, 429);
    const sec = b.secret && need(await one('SELECT uid,body FROM secrets WHERE id=$1', [+b.secret || 0]), 'That secret has faded.', 404); const id = sec ? sec.uid : b.blind ? need(blindPeer(me.id, +b.blind), 'That blind date is over.', 404) : +b.to; need(id !== me.id && await one('SELECT 1 x FROM users WHERE id=$1', [id || 0]), 'That profile is no longer available.', 404);
    if (sec) await q('DELETE FROM secrets WHERE id=$1', [+b.secret]);
    const m = await one('SELECT id FROM matches WHERE a=$1 AND b=$2', pair(me.id, id)), log = sec ? [sec.body] : m ? (await q("SELECT body FROM messages WHERE match_id=$1 AND sender=$2 AND kind='text' ORDER BY id DESC LIMIT 20", [m.id, id])).map(x => x.body) : [];
    await q('INSERT INTO reports(by_id,target,reason,detail,evidence) VALUES($1,$2,$3,$4,$5)', [me.id, id, b.reason, txt(b.detail, 1000), JSON.stringify(log)]);
    await block(me, id);
    // Under-18 reports hide the account until a person has looked at it, as do reports from three different members.
    const n = (await one("SELECT count(DISTINCT by_id)::int n FROM reports WHERE target=$1 AND status='open'", [id])).n;
    if (b.reason === 'minor' || n >= 3) { await q("UPDATE users SET status='review',token_v=token_v+1 WHERE id=$1 AND role<>'admin'", [id]); kick(id); }
    return { ok: 1 };
  }],
  ['POST', '/block', 1, async ({ me, b }) => { await canSee(me, b.to); await block(me, +b.to); return { ok: 1 }; }],

  ['POST', '/admin/claim', 1, async ({ me, b }) => { need(limit('cl' + me.id, 5, 3600), 'Too many tries. Wait an hour.', 429); need(process.env.SETUP_CODE && same(b.code || '', process.env.SETUP_CODE), 'That code is wrong.', 403); need(!(await one("SELECT 1 x FROM users WHERE role='admin'")), 'An admin already exists.', 403); await q("UPDATE users SET role='admin' WHERE id=$1", [me.id]); return { ok: 1 }; }],
  ['GET', '/admin', 2, async () => {
    const n = async s => (await one(s)).n;
    return { total: await n('SELECT count(*)::int n FROM users'), day: await n("SELECT count(*)::int n FROM users WHERE last_seen>now()-interval '1 day'"), month: await n("SELECT count(*)::int n FROM users WHERE last_seen>now()-interval '30 days'"), matches: await n('SELECT count(*)::int n FROM matches'), messages: await n('SELECT count(*)::int n FROM messages'), blinds: await n('SELECT count(*)::int n FROM blinds'), mutual: await n('SELECT count(*)::int n FROM blinds WHERE va AND vb'),
      d7: await one("SELECT count(*)::int base,count(*) FILTER(WHERE last_seen>created+interval '7 days')::int back FROM users WHERE created<now()-interval '7 days'"),
      signups: await q("SELECT to_char(created+interval '330 minutes','YYYY-MM-DD') d,count(*)::int n FROM users WHERE created>now()-interval '30 days' GROUP BY 1"),
      cities: await q("SELECT city k,count(*)::int n,count(*) FILTER(WHERE gender='woman')::int w FROM users GROUP BY 1 ORDER BY 2 DESC LIMIT 12"), sources: await q("SELECT coalesce(v.src,u.src) k,coalesce(v.n,0) visits,coalesce(u.n,0) n FROM (SELECT src,count(*)::int n FROM events WHERE name='visit' GROUP BY 1) v FULL JOIN (SELECT src,count(*)::int n FROM users GROUP BY 1) u ON u.src=v.src ORDER BY 3 DESC,2 DESC LIMIT 12"),
      photos: (await q("SELECT p.id,p.kind,p.uid,u.name,u.dob FROM photos p JOIN users u ON u.id=p.uid WHERE p.status='pending' ORDER BY p.id LIMIT 40")).map(x => ({ ...x, age: age(x.dob), url: media('c', x.id) })),
      reports: await q("SELECT r.*,u.name,u.status ustatus,u.dob FROM reports r JOIN users u ON u.id=r.target WHERE r.status='open' ORDER BY (r.reason='minor') DESC,r.id LIMIT 40") };
  }],
  ['POST', '/admin/photo/:id', 2, async ({ p, b }) => { const x = need(await one('UPDATE photos SET status=$2 WHERE id=$1 RETURNING uid,kind', [+p.id, b.ok ? 'ok' : 'rejected']), 'Photo not found.', 404); if (x.kind === 'selfie') { await q('UPDATE users SET verified=$2 WHERE id=$1', [x.uid, !!b.ok]); await q('DELETE FROM photos WHERE id=$1', [+p.id]); } return { ok: 1 }; }],
  ['POST', '/admin/report/:id', 2, async ({ p, b }) => { const r = need(await one("UPDATE reports SET status=$2 WHERE id=$1 RETURNING target", [+p.id, b.ban ? 'banned' : 'cleared']), 'Report not found.', 404); if (b.ban) { await q("UPDATE users SET status='banned',token_v=token_v+1 WHERE id=$1 AND role<>'admin'", [r.target]); await q("UPDATE reports SET status='banned' WHERE target=$1", [r.target]); kick(r.target); } else if (!(await one("SELECT 1 x FROM reports WHERE target=$1 AND status='open'", [r.target]))) await q("UPDATE users SET status='active' WHERE id=$1 AND status='review'", [r.target]); return { ok: 1 }; }]
];
async function block(me, id) {
  await q('INSERT INTO blocks(a,b) VALUES($1,$2) ON CONFLICT DO NOTHING', [me.id, id]);
  for (const m of await q('DELETE FROM matches WHERE a=$1 AND b=$2 RETURNING id', pair(me.id, id))) send(id, { t: 'gone', match: m.id });
}
const table = routes.map(([m, path, lvl, h]) => ({ m, lvl, h, re: new RegExp('^/api' + path.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$') }));
export async function api(req, url, body, ip) {
  let hit = false;
  for (const r of table) {
    const x = r.re.exec(url.pathname); if (!x) continue; hit = true; if (r.m !== req.method) continue;
    try {
      let me;
      if (r.lvl) {
        const t = readToken((req.headers.authorization || '').replace(/^Bearer /, '')); me = t && await one('SELECT * FROM users WHERE id=$1 AND token_v=$2', [t.id, t.v]);
        need(me && me.status === 'active', 'Please sign in again.', 401); need(r.lvl < 2 || me.role === 'admin', 'Admins only.', 403);
        if (Date.now() - new Date(me.last_seen) > 300000) await q('UPDATE users SET last_seen=now() WHERE id=$1', [me.id]);
      }
      return [200, await r.h({ me, b: body || {}, p: x.groups || {}, s: url.searchParams, ip })];
    } catch (e) { if (e instanceof Bad) return [e.s, { error: e.message }]; console.error(req.method, url.pathname, e); return [500, { error: 'Something broke on our side. Try again in a minute.' }]; }
  }
  return hit ? [405, { error: 'Not allowed.' }] : [404, { error: 'Not found.' }];
}
