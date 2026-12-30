// Runs the live code paths against stand-ins for Google, Meta, Razorpay and the AI service.
import { test, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const dir = mkdtempSync(join(tmpdir(), 'cp-'))
Object.assign(process.env, { DEMO_MODE: '', DATA_DIR: 'memory', DATABASE_URL: '', APP_URL: 'http://localhost:8080', NODE_ENV: 'test', UPLOAD_DIR: dir, ENCRYPTION_KEY: 'ab'.repeat(32), GOOGLE_CLIENT_ID: 'g', GOOGLE_CLIENT_SECRET: 's', YOUTUBE_API_KEY: 'k', QUOTA_SEARCH_PER_DAY: '2', META_APP_ID: 'm', META_APP_SECRET: 'ms', AI_API_KEY: 'a', AI_PROVIDER: 'anthropic', AI_BASE_URL: '', DERIVED_METRICS: '0', RAZORPAY_KEY_ID: 'r', RAZORPAY_KEY_SECRET: 'rs', RAZORPAY_WEBHOOK_SECRET: 'wh', RAZORPAY_PLAN_CREATOR: 'plan_c' })
const { app } = await import('../server/app.ts')
const { q, closeDb } = await import('../server/db.ts')
const { publishNext } = await import('../server/publish.ts')
const { sha, hmac, encrypt } = await import('../server/core.ts')
const O = 'http://localhost:8080'
let log: string[] = [], routes: [RegExp, (u: string, i: any) => any][] = []
globalThis.fetch = (async (u: any, i: any = {}) => { u = String(u); log.push(`${i.method ?? 'GET'} ${u.split('?')[0]}`); const r = routes.find(([re]) => re.test(u)); if (!r) throw new Error('unexpected call ' + u); const v = await r[1](u, i); return v instanceof Response ? v : Response.json(v) }) as any
beforeEach(() => { log = []; routes = [] }); after(closeDb)
const user = async (name: string, credits = 50) => { const [u] = await q('insert into users(google_sub,email,credits) values($1,$1,$2) returning *', [name, credits]); await q(`insert into sessions values($1,$2,now()+interval '1 day')`, [sha(name), u!.id]); return u! }
const call = async (who: string, method: string, path: string, body?: any) => { const r = await app.request(O + path, { method, headers: { cookie: `sid=${who}`, origin: O, 'content-type': 'application/json' }, body: body && JSON.stringify(body) }); return { status: r.status, body: await r.json() as any } }
const connect = async (id: string, platform: string) => (await q(`insert into connections(user_id,platform,external_id,name,token_enc,token_expires_at) values($1,$2,'ext','Acct',$3,now()+interval '1 hour') returning id`, [id, platform, encrypt('tok')]))[0]!.id
const vid = (id: string) => ({ id, snippet: { title: 't' + id, channelId: 'UC1', channelTitle: 'c', publishedAt: '2026-12-01T00:00:00Z', thumbnails: {} }, statistics: { viewCount: '10' }, contentDetails: { duration: 'PT1M5S' } })

test('searches are shared, repeats are free, and the daily limit is respected', async () => {
  await user('s1'); await user('s2')
  routes = [[/v3\/search/, () => ({ items: [{ id: { videoId: 'a' } }] })], [/v3\/videos/, () => ({ items: [vid('a')] })], [/v3\/channels/, () => ({ items: [{ id: 'UC1', statistics: { subscriberCount: '7' } }] })]]
  const a = await call('s1', 'GET', '/api/research/search?q=one'); assert.equal(a.body.charged, 2); assert.equal(a.body.videos[0].seconds, 65); assert.equal(a.body.videos[0].subscribers, 7)
  assert.equal((await call('s2', 'GET', '/api/research/search?q=ONE')).body.charged, 0); assert.equal(log.filter(l => l.includes('/search')).length, 1)
  await call('s1', 'GET', '/api/research/search?q=two'); const over = await call('s1', 'GET', '/api/research/search?q=three'); assert.equal(over.body.error.code, 'quota')
  assert.equal((await call('s1', 'GET', '/api/me')).body.credits, 46, 'the refused search is refunded')
})
test('AI answers are parsed, and unreadable ones are refunded', async () => {
  await user('ai'); let text = 'Sure:\n{"items":["One"]}'; routes = [[/anthropic/, (_u, i) => { assert.match(i.body, /Hindi/); return { content: [{ type: 'text', text }] } }]]
  assert.deepEqual((await call('ai', 'POST', '/api/ai/titles', { input: 'topic', language: 'Hindi' })).body.items, ['One']); text = 'no'
  assert.equal((await call('ai', 'POST', '/api/ai/titles', { input: 'topic', language: 'Hindi' })).status, 502); assert.equal((await call('ai', 'GET', '/api/me')).body.credits, 49)
})
test('only a genuine Razorpay charge upgrades a customer, once', async () => {
  const u = await user('pay', 1); routes = [[/razorpay/, () => ({ id: 'sub_1' })]]
  assert.equal((await call('pay', 'POST', '/api/billing/subscribe', { plan: 'creator' })).body.subscriptionId, 'sub_1'); assert.equal((await call('pay', 'GET', '/api/me')).body.plan, 'free')
  const hook = (event: string, id: string, sig?: string) => { const raw = JSON.stringify({ event, payload: { subscription: { entity: { id: 'sub_1' } } } }); return app.request(O + '/api/webhooks/razorpay', { method: 'POST', body: raw, headers: { 'x-razorpay-signature': sig ?? hmac('wh', raw), 'x-razorpay-event-id': id } }) }
  assert.equal((await hook('subscription.charged', 'e0', 'bad')).status, 400)
  await hook('subscription.charged', 'e1'); assert.equal((await call('pay', 'GET', '/api/me')).body.credits, 600)
  await q('update users set credits=10 where id=$1', [u.id]); await hook('subscription.charged', 'e1'); assert.equal((await call('pay', 'GET', '/api/me')).body.credits, 10)
  await hook('subscription.cancelled', 'e2'); assert.equal((await call('pay', 'GET', '/api/me')).body.plan, 'free')
})
test('platforms publish independently, and an unclear result is never reposted by itself', async () => {
  const u = await user('pub'), file = join(dir, 'v'); writeFileSync(file, 'video')
  const [p] = await q(`insert into posts(user_id,title,file_path,file_size,file_type,state) values($1,'Hi',$2,5,'video/mp4','queued') returning id`, [u.id, file])
  for (const pf of ['youtube', 'facebook', 'instagram']) await q(`insert into post_targets(post_id,connection_id,platform,account_name) values($1,$2,$3,'Acct')`, [p!.id, await connect(u.id, pf), pf])
  routes = [
    [/uploadType=resumable/, (_u, i) => { assert.equal(JSON.parse(i.body).status.privacyStatus, 'public'); return new Response('', { headers: { location: 'https://up.example/1' } }) }],
    [/up\.example/, () => ({ id: 'yt1', status: { privacyStatus: 'private' } })],
    [/video_reels/, () => Response.json({ error: { message: 'Page blocked' } }, { status: 400 })],
    [/rupload/, () => { throw new Error('socket closed') }], [/ext\/media$/, () => ({ id: 'box', uri: 'https://rupload.facebook.com/x' })]]
  while (await publishNext());
  const t = Object.fromEntries((await call('pub', 'GET', '/api/posts')).body.items[0].targets.map((x: any) => [x.platform, x]))
  assert.equal(t.youtube.status, 'done'); assert.match(t.youtube.url, /yt1/); assert.match(t.youtube.note, /private/)
  assert.equal(t.facebook.status, 'failed'); assert.match(t.facebook.note, /Page blocked/); assert.equal(t.instagram.status, 'check'); assert.equal(await publishNext(), false)
})
test('sign-in needs a matching state cookie', async () => {
  const r = await app.request(O + '/auth/google'); assert.equal(r.status, 302); const state = new URL(r.headers.get('location')!).searchParams.get('state')!
  assert.equal((await app.request(`${O}/auth/google/callback?code=x&state=${state}`)).status, 400)
  routes = [[/oauth2/, () => ({ access_token: 't' })], [/userinfo/, () => ({ sub: '9', email: 'n@example.com', name: 'N' })]]
  const ok = await app.request(`${O}/auth/google/callback?code=x&state=${state}`, { headers: { cookie: `oauth=${state}` } }); assert.equal(ok.status, 302); assert.match(ok.headers.getSetCookie().join(), /sid=/)
})
test('disconnecting revokes Google access and own-metric figures stay off', async () => {
  const u = await user('dis'), id = await connect(u.id, 'youtube'); routes = [[/revoke/, () => ({})]]
  assert.equal((await call('dis', 'DELETE', `/api/connections/${id}`)).status, 200); assert.ok(log.some(l => l.includes('revoke'))); assert.equal((await call('dis', 'GET', '/api/me')).body.derived, false)
  assert.equal((await app.request(O + '/auth/demo', { method: 'POST' })).status, 404)
})
