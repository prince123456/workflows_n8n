// Runs the live code paths against stand-ins for Google, Meta, Razorpay and the AI service.
import { test, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const dir = mkdtempSync(join(tmpdir(), 'cp-'))
Object.assign(process.env, { DEMO_MODE: '', DATA_DIR: 'memory', DATABASE_URL: '', APP_URL: 'http://localhost:8080', NODE_ENV: 'test', UPLOAD_DIR: dir, ENCRYPTION_KEY: 'ab'.repeat(32), GOOGLE_CLIENT_ID: 'g', GOOGLE_CLIENT_SECRET: 's', YOUTUBE_API_KEY: '', QUOTA_SEARCH_PER_DAY: '2', META_APP_ID: 'm', META_APP_SECRET: 'ms', AI_API_KEY: 'a', AI_PROVIDER: 'anthropic', AI_BASE_URL: '', DERIVED_METRICS: '0', RAZORPAY_KEY_ID: 'r', RAZORPAY_KEY_SECRET: 'rs', RAZORPAY_WEBHOOK_SECRET: 'wh', RAZORPAY_PLAN_CREATOR: 'plan_c' })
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
  await connect((await user('s1')).id, 'youtube'); await connect((await user('s2')).id, 'youtube')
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
const login = async (tokens: any, sub: string, start = '/auth/google', cookies = '') => {
  const r = await app.request(O + start, { headers: { cookie: cookies } }), u = new URL(r.headers.get('location')!), state = u.searchParams.get('state')!
  routes = [[/oauth2\.googleapis/, () => ({ access_token: 't', expires_in: 3600, scope: 'openid https://www.googleapis.com/auth/youtube.force-ssl', ...tokens })], [/userinfo/, () => ({ sub, email: sub + '@example.com', name: 'N' })], [/v3\/channels/, () => ({ items: [{ id: 'UC' + sub, snippet: { title: 'Chan ' + sub }, statistics: {}, contentDetails: {} }] })]]
  return { url: u, state, back: (c = `oauth=${state}; ${cookies}`) => app.request(`${O}/auth/google/callback?code=x&state=${state}`, { headers: { cookie: c } }) }
}
const sidOf = (r: Response) => /sid=([^;]+)/.exec(r.headers.getSetCookie().join())![1]!
test('one Google sign-in creates the account and connects YouTube', async () => {
  const a = await login({ refresh_token: 'r' }, 'one'); assert.match(a.url.searchParams.get('scope')!, /youtube\.force-ssl/)
  assert.equal((await a.back('')).status, 400, 'a sign-in started elsewhere is refused')
  const b = await login({ refresh_token: 'r' }, 'one'), r = await b.back(); assert.equal(r.headers.get('location'), '/')
  const me = (await call(sidOf(r), 'GET', '/api/me')).body; assert.equal(me.connections[0].name, 'Chan one'); assert.equal(me.connections[0].status, 'ok')
  const again = await (await login({}, 'one')).back(); assert.equal(again.headers.get('location'), '/', 'signing in again needs no new consent')
})
test('sign-in still works without YouTube access, and asks once more for lasting access', async () => {
  const r = await (await login({ scope: 'openid' }, 'two')).back(); assert.match(r.headers.get('location')!, /notice=/); assert.equal((await call(sidOf(r), 'GET', '/api/me')).body.connections.length, 0)
  assert.equal((await (await login({}, 'three')).back()).headers.get('location'), '/auth/google?connect=youtube')
})
test('an AI assistant connects by signing in, with no key', async () => {
  const { createHash } = await import('node:crypto'), cb = 'https://claude.ai/api/mcp/auth_callback'
  const no = await app.request(O + '/mcp', { method: 'POST', body: '{}' }); assert.equal(no.status, 401); assert.match(no.headers.get('www-authenticate')!, /oauth-protected-resource/)
  const form = (p: string, b: any, h: any = {}) => app.request(O + p, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', ...h }, body: new URLSearchParams(b).toString() })
  const reg = async (u: string) => app.request(O + '/oauth/register', { method: 'POST', body: JSON.stringify({ client_name: '<b>Claude</b>', redirect_uris: [u] }) })
  assert.equal((await reg('javascript:alert(1)')).status, 400)
  const { client_id } = await (await reg(cb)).json() as any, v = 'v'.repeat(50)
  const ask: any = { client_id, redirect_uri: cb, response_type: 'code', code_challenge: createHash('sha256').update(v).digest('base64url'), code_challenge_method: 'S256', state: 'S' }, url = '/oauth/authorize?' + new URLSearchParams(ask)
  assert.equal((await app.request(O + '/oauth/authorize?' + new URLSearchParams({ ...ask, redirect_uri: 'https://evil.example/' }))).status, 400)
  const out = await app.request(O + url); assert.equal(out.headers.get('location'), '/auth/google'); const next = /next=([^;]+)/.exec(out.headers.getSetCookie().join())![1]!
  const l = await login({ refresh_token: 'r' }, 'mcp', '/auth/google', `next=${next}`), r = await l.back(); assert.equal(r.headers.get('location'), url); const sid = `sid=${sidOf(r)}`
  const html = await (await app.request(O + url, { headers: { cookie: sid } })).text(); assert.ok(!html.includes('<b>Claude')); assert.match(html, /claude\.ai/)
  assert.equal((await form('/oauth/authorize', { ...ask, ok: 'yes' }, { cookie: sid, origin: 'https://evil.example' })).status, 403)
  const code = async () => new URL((await form('/oauth/authorize', { ...ask, ok: 'yes' }, { cookie: sid, origin: O })).headers.get('location')!).searchParams.get('code')!
  const ex = (c: string, ver = v) => form('/oauth/token', { grant_type: 'authorization_code', code: c, client_id, redirect_uri: cb, code_verifier: ver })
  assert.equal((await ex(await code(), 'wrong')).status, 400); const c = await code(), tok = await (await ex(c)).json() as any; assert.ok(tok.access_token); assert.equal((await ex(c)).status, 400, 'a code works once')
  const { Client } = await import('@modelcontextprotocol/sdk/client/index.js'), { StreamableHTTPClientTransport } = await import('@modelcontextprotocol/sdk/client/streamableHttp.js')
  const cl = new Client({ name: 't', version: '1' }); await cl.connect(new StreamableHTTPClientTransport(new URL(O + '/mcp'), { requestInit: { headers: { authorization: `Bearer ${tok.access_token}` } }, fetch: (u, i) => app.request(String(u), i) as Promise<Response> }) as any); assert.equal((await cl.listTools()).tools.length, 8); await cl.close()
  assert.equal((await app.request(O + '/api/me', { method: 'DELETE', headers: { authorization: `Bearer ${tok.access_token}` } })).status, 403)
  const rf = () => form('/oauth/token', { grant_type: 'refresh_token', refresh_token: tok.refresh_token, client_id }); assert.equal((await rf()).status, 200); assert.equal((await rf()).status, 400)
  const mine = (await call(sidOf(r), 'GET', '/api/apps')).body.items; assert.equal(mine.length, 1); await call(sidOf(r), 'DELETE', `/api/apps/${client_id}`)
  assert.equal((await app.request(O + '/api/me', { headers: { authorization: `Bearer ${tok.access_token}` } })).status, 401)
})
test('disconnecting revokes Google access and own-metric figures stay off', async () => {
  const u = await user('dis'), id = await connect(u.id, 'youtube'); routes = [[/revoke/, () => ({})]]
  assert.equal((await call('dis', 'DELETE', `/api/connections/${id}`)).status, 200); assert.ok(log.some(l => l.includes('revoke'))); assert.equal((await call('dis', 'GET', '/api/me')).body.derived, false)
  assert.equal((await app.request(O + '/auth/demo', { method: 'POST' })).status, 404)
})
