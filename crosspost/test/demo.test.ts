import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parse } from 'yaml'
Object.assign(process.env, { DEMO_MODE: '1', DATA_DIR: 'memory', DATABASE_URL: '', APP_URL: 'http://localhost:8080', NODE_ENV: 'test', UPLOAD_DIR: mkdtempSync(join(tmpdir(), 'cp-')) })
const { app } = await import('../server/app.ts')
const { q, closeDb } = await import('../server/db.ts')
const { publishNext, housekeeping } = await import('../server/publish.ts')
const { sha, withCredits, quotaDay, encrypt, decrypt } = await import('../server/core.ts')
let cookie = ''
const O = 'http://localhost:8080'
const call = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
  const raw = body instanceof Uint8Array
  const r = await app.request(O + path, { method, headers: { cookie, origin: O, ...(raw ? {} : { 'content-type': 'application/json' }), ...headers }, body: body === undefined ? undefined : raw ? body as any : JSON.stringify(body) })
  return { status: r.status, body: await r.json() as any }
}
const mp4 = () => { const b = Buffer.alloc(2048); b.write('ftypisom', 4); return new Uint8Array(b) }
before(async () => { const r = await app.request(O + '/auth/demo', { method: 'POST' }); cookie = r.headers.get('set-cookie')!.split(';')[0]! })
after(closeDb)

test('every API route is in the contract, and the other way round', () => {
  const spec = parse(readFileSync('openapi.yaml', 'utf8'))
  const documented = Object.entries(spec.paths).flatMap(([p, o]: any) => Object.keys(o).map(m => `${m.toUpperCase()} ${p.replace(/\{(\w+)\}/g, ':$1')}`)).sort()
  const real = [...new Set(app.routes.filter(r => r.path.startsWith('/api/') && r.method !== 'ALL').map(r => `${r.method} ${r.path}`))].sort()
  assert.deepEqual(real, documented)
})
test('signed-out requests and other sites are refused', async () => {
  assert.equal((await app.request(O + '/api/me')).status, 401)
  assert.equal((await call('POST', '/api/ideas', { title: 'x' }, { origin: 'https://evil.example' })).status, 403)
})
test('research, analytics, comments and writing work', async () => {
  const before = (await call('GET', '/api/me')).body.credits
  const s = await call('GET', '/api/research/search?q=ai%20agents'); assert.ok(s.body.videos.length > 5); assert.equal(s.body.charged, 2)
  assert.equal((await call('GET', '/api/me')).body.credits, before - 2)
  const a = (await call('GET', '/api/analytics?tz=Asia/Kolkata')).body; assert.equal(a.days.length, 56); assert.ok(a.audit.length)
  assert.ok((await call('GET', '/api/comments')).body.items.length)
  for (const t of ['titles', 'description', 'ideas', 'script', 'thumbnail', 'reply', 'keywords']) assert.equal((await call('POST', `/api/ai/${t}`, { input: 'AI agents', language: 'Gujarati' })).status, 200, t)
  assert.equal((await call('POST', '/api/ai/constructor', { input: 'AI agents' })).status, 404)
  const v = a.videos[0].id; assert.equal((await call('PUT', `/api/videos/${v}`, { title: 'New title', description: '', tags: [] })).status, 200)
})
test('one upload is published to every chosen account', async () => {
  const conns = (await call('GET', '/api/me')).body.connections.map((c: any) => c.id)
  const up = await call('PUT', '/api/uploads', mp4()); assert.equal(up.status, 201)
  const post = { uploadId: up.body.id, title: 'Hello', connections: conns, madeForKids: false }
  assert.equal((await call('POST', '/api/posts', { ...post, visibility: 'private' })).status, 400)
  assert.equal((await call('POST', '/api/posts', { ...post, madeForKids: undefined })).status, 400)
  const made = await call('POST', '/api/posts', post); assert.equal(made.status, 201, JSON.stringify(made.body))
  assert.equal((await call('POST', '/api/posts', post)).status, 400, 'an upload is used once')
  while (await publishNext());
  const p = (await call('GET', '/api/posts')).body.items[0]; assert.equal(p.targets.length, 3); assert.ok(p.targets.every((t: any) => t.status === 'done'))
})
test('scheduled posts and drafts wait', async () => {
  const c = (await call('GET', '/api/me')).body.connections[0].id
  for (const extra of [{ when: 'later', publishAt: new Date(Date.now() + 3.6e6).toISOString() }, { when: 'draft' }]) {
    const up = await call('PUT', '/api/uploads', mp4()); const r = await call('POST', '/api/posts', { uploadId: up.body.id, title: 'Later', connections: [c], madeForKids: false, ...extra }); assert.equal(r.status, 201)
    assert.equal(await publishNext(), false)
    assert.equal((await call('POST', `/api/posts/${r.body.id}/publish`, {})).status, 200); assert.equal(await publishNext(), true)
  }
})
test('files that are not videos or pictures are refused', async () => { assert.equal((await call('PUT', '/api/uploads', new Uint8Array(Buffer.from('<script>alert(1)</script>')))).status, 415) })
test('one customer cannot reach another customer’s data', async () => {
  const [u] = await q(`insert into users(google_sub,email,credits) values('other','o@example.com',5) returning id`)
  await q(`insert into sessions values($1,$2,now()+interval '1 day')`, [sha('othersession'), u!.id])
  const theirs = (await call('POST', '/api/ideas', { title: 'Mine' })).body.id, post = (await call('GET', '/api/posts')).body.items[0].id
  const as = { cookie: 'sid=othersession' }
  assert.equal((await call('PUT', `/api/ideas/${theirs}`, { title: 'Stolen' }, as)).status, 404)
  assert.equal((await call('DELETE', `/api/posts/${post}`, undefined, as)).status, 404)
  assert.equal((await call('GET', '/api/posts', undefined, as)).body.items.length, 0)
  assert.equal((await call('GET', '/api/analytics', undefined, as)).status, 409)
})
test('demo visitors get separate accounts that expire', async () => {
  const r = await app.request(O + '/auth/demo', { method: 'POST' }), other = r.headers.get('set-cookie')!.split(';')[0]!
  const mine = (await call('GET', '/api/me')).body.id, theirs = (await call('GET', '/api/me', undefined, { cookie: other })).body.id; assert.notEqual(mine, theirs)
  assert.equal((await call('GET', '/api/posts', undefined, { cookie: other })).body.items.length, 0)
  await q(`update users set created_at=now()-interval '2 days' where id=$1`, [theirs]); await housekeeping()
  assert.equal((await call('GET', '/api/me', undefined, { cookie: other })).status, 401); assert.equal((await call('GET', '/api/me')).status, 200)
})
test('credits cannot go below zero, and failed work is refunded', async () => {
  const [u] = await q(`insert into users(google_sub,email,credits) values('c','c@example.com',5) returning id`)
  const r = await Promise.allSettled(Array.from({ length: 10 }, () => withCredits(u!.id, 1, 'x', async () => 1))); assert.equal(r.filter(x => x.status === 'fulfilled').length, 5)
  await q('update users set credits=3 where id=$1', [u!.id]); await assert.rejects(withCredits(u!.id, 2, 'x', async () => { throw new Error('no') }))
  assert.equal((await q('select credits from users where id=$1', [u!.id]))[0]!.credits, 3)
})
test('API keys work for tools but not account settings', async () => {
  const key = (await call('POST', '/api/keys', { name: 'Test' })).body.key, h = { cookie: '', origin: '', authorization: `Bearer ${key}` }
  assert.equal((await call('GET', '/api/posts', undefined, h)).status, 200)
  assert.equal((await call('POST', '/api/keys', { name: 'More' }, h)).status, 403); assert.equal((await call('DELETE', '/api/me', undefined, h)).status, 403)
})
test('MCP client can list and call tools', async () => {
  const { Client } = await import('@modelcontextprotocol/sdk/client/index.js'), { StreamableHTTPClientTransport } = await import('@modelcontextprotocol/sdk/client/streamableHttp.js')
  const key = (await call('POST', '/api/keys', { name: 'MCP' })).body.key
  assert.equal((await app.request(O + '/mcp', { method: 'POST', body: '{}' })).status, 401)
  const c = new Client({ name: 't', version: '1' }); await c.connect(new StreamableHTTPClientTransport(new URL(O + '/mcp'), { requestInit: { headers: { authorization: `Bearer ${key}` } }, fetch: (u, i) => app.request(String(u), i) as Promise<Response> }) as any)
  assert.equal((await c.listTools()).tools.length, 8)
  const r: any = await c.callTool({ name: 'my_channel', arguments: {} }); assert.ok(JSON.parse(r.content[0].text).videos.length)
  const bad: any = await c.callTool({ name: 'publish_post', arguments: { post_id: 'nope' } }); assert.equal(bad.isError, true); await c.close()
})
test('helpers', () => {
  assert.equal(quotaDay(new Date('2026-12-30T07:59:00Z')), '2026-12-29'); assert.equal(quotaDay(new Date('2026-12-30T08:01:00Z')), '2026-12-30')
  assert.equal(decrypt(encrypt('secret ✓')), 'secret ✓')
})
