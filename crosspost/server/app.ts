import { Hono, type Context } from 'hono'
import { getCookie, setCookie, deleteCookie } from 'hono/cookie'
import { serveStatic } from '@hono/node-server/serve-static'
import { createWriteStream, mkdirSync } from 'node:fs'
import { open, readFile, rm, truncate } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { randomUUID } from 'node:crypto'
import { Readable, Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { z } from 'zod'
import { config, costs, plans, type PlanId } from './config.ts'
import { q, tx, type Row } from './db.ts'
import { AppError, decrypt, encrypt, fetchJson, refillFree, sha, token, withCredits } from './core.ts'
import * as yt from './youtube.ts'
import * as meta from './meta.ts'
import * as ai from './ai.ts'
import * as billing from './billing.ts'
import { handleMcp } from './mcp.ts'
import { legalPage } from './legal.ts'
import { baseUrl, mountOauth, userFromAccessToken } from './oauth.ts'

type Env = { Variables: { user: Row; via: 'session' | 'key' | 'app' } }
export const app = new Hono<Env>()
mkdirSync(config.uploadDir, { recursive: true })
const cookie = { httpOnly: true, sameSite: 'Lax', secure: config.appUrl.startsWith('https'), path: '/' } as const

app.use(async (c, next) => {
  await next()
  c.header('x-content-type-options', 'nosniff')
  c.header('referrer-policy', 'strict-origin-when-cross-origin')
  c.header('x-frame-options', 'DENY')
  c.header('content-security-policy', "default-src 'self'; img-src 'self' https: data: blob:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self' https://checkout.razorpay.com; frame-src https://api.razorpay.com https://checkout.razorpay.com; connect-src 'self' https://api.razorpay.com https://lumberjack.razorpay.com; object-src 'none'; base-uri 'self'")
  if (config.prod) c.header('strict-transport-security', 'max-age=31536000')
  if (c.req.path.startsWith('/api')) c.header('cache-control', 'no-store')
})
app.onError((e, c) => {
  if (e instanceof AppError) return c.json({ error: { code: e.code, message: e.message } }, e.status as any)
  if (e instanceof z.ZodError) return c.json({ error: { code: 'invalid', message: e.issues.map(i => i.message).join(' ') } }, 400)
  console.error(e)
  return c.json({ error: { code: 'server', message: 'Something broke on our side. Try again.' } }, 500)
})
const json = async <T>(c: Context, s: z.ZodType<T>): Promise<T> => { let b; try { b = await c.req.json() } catch { throw new AppError(400, 'invalid', 'Send a JSON body.') } return s.parse(b) }
const uuid = (s: string | undefined) => { if (!s || !/^[0-9a-f-]{36}$/i.test(s)) throw new AppError(404, 'missing', 'Not found.'); return s }

/* ---------- Signing in ---------- */
async function startSession(c: Context, userId: string) {
  const t = token()
  await q(`insert into sessions values($1,$2,now()+interval '30 days')`, [sha(t), userId])
  setCookie(c, 'sid', t, { ...cookie, maxAge: 30 * 86400 })
}
async function userFrom(c: Context): Promise<{ user: Row; via: 'session' | 'key' | 'app' } | null> {
  const appToken = /^Bearer (cpa_[\w-]+)$/.exec(c.req.header('authorization') ?? '')?.[1]
  if (appToken) { const u = await userFromAccessToken(appToken); return u ? { user: await refillFree(u), via: 'app' } : null }
  const key = /^Bearer (cp_[\w-]+)$/.exec(c.req.header('authorization') ?? '')?.[1]
  if (key) {
    const [u] = await q('update api_keys k set last_used_at=now() from users u where k.hash=$1 and u.id=k.user_id returning u.*', [sha(key)])
    return u ? { user: await refillFree(u), via: 'key' } : null
  }
  const sid = getCookie(c, 'sid'); if (!sid) return null
  const [u] = await q('select u.* from sessions s join users u on u.id=s.user_id where s.token_hash=$1 and s.expires_at>now()', [sha(sid)])
  return u ? { user: await refillFree(u), via: 'session' } : null
}
async function beginOauth(c: Context, kind: string, userId: string | null) {
  const s = token()
  await q(`insert into oauth_states values($1,$2,$3,now()+interval '10 minutes')`, [sha(s), kind, userId])
  setCookie(c, 'oauth', s, { ...cookie, maxAge: 600 })
  return s
}
async function endOauth(c: Context, kinds: string[]) {
  const s = c.req.query('state') ?? '', mine = getCookie(c, 'oauth')
  deleteCookie(c, 'oauth', { path: '/' })
  const [row] = s && s === mine ? await q('delete from oauth_states where state=$1 and expires_at>now() returning *', [sha(s)]) : []
  if (!row || !kinds.includes(row.kind)) throw new AppError(400, 'oauth', 'This sign-in link has expired. Go back and start again.')
  return row
}
const youtubeScopes = 'https://www.googleapis.com/auth/youtube.force-ssl https://www.googleapis.com/auth/yt-analytics.readonly'
/** One Google sign-in does both jobs: it signs the person in and connects their YouTube channel. */
app.get('/auth/google', async c => {
  if (!config.google.id) return c.redirect('/?notice=' + encodeURIComponent('Google sign-in isn’t open yet.'))
  const connect = c.req.query('connect') === 'youtube', me = connect ? await userFrom(c) : null
  if (connect && me?.via !== 'session') return c.redirect('/')
  const state = await beginOauth(c, connect ? 'youtube' : 'login', me?.user.id ?? null)
  // Google returns a lasting token only when it shows its consent page, so reconnecting always shows it.
  const p = new URLSearchParams({ client_id: config.google.id, redirect_uri: `${baseUrl(c)}/auth/google/callback`, response_type: 'code', state, scope: `openid email profile ${youtubeScopes}`, access_type: 'offline', prompt: connect ? 'consent' : 'select_account' })
  if (connect) p.set('login_hint', me!.user.email)
  return c.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${p}`)
})
const back = (c: Context, message: string, to = '/settings') => c.redirect(`/?notice=${encodeURIComponent(message)}#${to}`)
app.get('/auth/google/callback', async c => {
  const st = await endOauth(c, ['login', 'youtube'])
  if (!c.req.query('code')) return st.kind === 'login' ? c.redirect('/') : back(c, 'YouTube wasn’t connected.')
  const t = await fetchJson('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ code: c.req.query('code')!, client_id: config.google.id, client_secret: config.google.secret, redirect_uri: `${baseUrl(c)}/auth/google/callback`, grant_type: 'authorization_code' }) }, 'Google')
  let userId = st.user_id as string
  if (st.kind === 'login') {
    const u = await fetchJson('https://openidconnect.googleapis.com/v1/userinfo', { headers: { authorization: `Bearer ${t.access_token}` } }, 'Google')
    const [row] = await q('insert into users(google_sub,email,name,credits) values($1,$2,$3,$4) on conflict(google_sub) do update set email=excluded.email, name=excluded.name returning id', [u.sub, u.email, u.name ?? '', plans.free.credits])
    userId = row!.id
    await startSession(c, userId)
  }
  const next = getCookie(c, 'next'); if (next) deleteCookie(c, 'next', { path: '/' })
  const done = () => next?.startsWith('/oauth/authorize?') ? c.redirect(next) : null
  if (!String(t.scope ?? '').includes('youtube.force-ssl')) return done() ?? back(c, 'You’re signed in, but YouTube access wasn’t allowed. Connect it here to see your channel.')
  try {
    const ch = await yt.myChannel(t.access_token)
    const [have] = await q(`select 1 from connections where user_id=$1 and platform='youtube' and external_id=$2 and refresh_enc is not null`, [userId, ch.id])
    if (!t.refresh_token && !have) return st.kind === 'login' ? c.redirect('/auth/google?connect=youtube') : back(c, 'Google didn’t allow lasting access. Remove Crosspost on Google’s security page, then connect again.')
    await saveConnection(userId, { platform: 'youtube', id: ch.id, name: ch.title, token: t.access_token, refresh: t.refresh_token, expires: t.expires_in })
    return done() ?? (st.kind === 'login' ? c.redirect('/') : back(c, `${ch.title} is connected.`))
  } catch (e) { if (e instanceof AppError) return done() ?? back(c, e.message); throw e }
})
app.get('/auth/meta', async c => {
  if (!config.meta.id) throw new AppError(503, 'setup', 'Facebook and Instagram aren’t set up yet.')
  const me = await userFrom(c); if (me?.via !== 'session') return c.redirect('/')
  const state = await beginOauth(c, 'meta', me.user.id)
  return c.redirect(`https://www.facebook.com/${config.meta.version}/dialog/oauth?${new URLSearchParams({ client_id: config.meta.id, redirect_uri: `${baseUrl(c)}/auth/meta/callback`, state, response_type: 'code', scope: 'pages_show_list,pages_read_engagement,pages_manage_posts,instagram_basic,instagram_content_publish' })}`)
})
app.get('/auth/meta/callback', async c => {
  const st = await endOauth(c, ['meta'])
  if (!c.req.query('code')) return back(c, 'Facebook wasn’t connected.')
  try {
    const list = await meta.accountsFromCode(c.req.query('code')!, `${baseUrl(c)}/auth/meta/callback`)
    if (!list.length) return back(c, 'No Facebook Page was shared. Connect again and choose your Page.')
    for (const a of list) await saveConnection(st.user_id, a)
    return back(c, `Connected: ${list.map(a => a.name).join(', ')}.`)
  } catch (e) { if (e instanceof AppError) return back(c, e.message); throw e }
})
async function saveConnection(userId: string, a: { platform: string; id: string; name: string; token: string; refresh?: string; expires?: number }) {
  await tx(async t => {
    const [u] = await t('select plan from users where id=$1 for update', [userId])
    const have = await t('select platform, external_id from connections where user_id=$1', [userId])
    if (!have.some(h => h.platform === a.platform && h.external_id === a.id) && have.length >= plans[u!.plan as PlanId].accounts) throw new AppError(402, 'plan', `Your plan includes ${plans[u!.plan as PlanId].accounts} connected accounts. Upgrade or disconnect one.`)
    await t(`insert into connections(user_id,platform,external_id,name,token_enc,refresh_enc,token_expires_at) values($1,$2,$3,$4,$5,$6,$7)
      on conflict(user_id,platform,external_id) do update set name=excluded.name, token_enc=excluded.token_enc, refresh_enc=coalesce(excluded.refresh_enc,connections.refresh_enc), token_expires_at=excluded.token_expires_at, status='ok'`,
      [userId, a.platform, a.id, a.name, encrypt(a.token), a.refresh ? encrypt(a.refresh) : null, a.expires ? new Date(Date.now() + a.expires * 1000) : null])
  })
}
app.post('/auth/demo', async c => {
  if (!config.demo) throw new AppError(404, 'missing', 'Not found.')
  // Every visitor gets a separate sample account, deleted after a day.
  const [n] = await q(`select count(*)::int n from users where google_sub like 'demo:%' and created_at>now()-interval '1 hour'`)
  if (n!.n >= 300) throw new AppError(429, 'busy', 'The demo is busy. Try again in an hour.')
  const [u] = await q(`insert into users(google_sub,email,name,credits,plan) values($1,'demo@example.com','Demo creator',600,'creator') returning *`, ['demo:' + randomUUID()])
  {
    for (const [p, n] of [['youtube', 'Your sample channel'], ['facebook', 'Sample Page'], ['instagram', '@sample.reels']]) await q(`insert into connections(user_id,platform,external_id,name) values($1,$2,'demo',$3)`, [u!.id, p, n])
    for (const id of ['UCdemo1a', 'UCdemo2b', 'UCdemo3c']) await q('insert into competitors values($1,$2)', [u!.id, id])
    for (const [t, s, d] of [['I tried 3 free AI video tools', 'idea', 6], ['Local AI on an old laptop', 'script', 3], ['Smart glasses in 60 seconds', 'filming', 1]]) await q(`insert into ideas(user_id,title,status,due) values($1,$2,$3,current_date+$4::int)`, [u!.id, t, s, d])
  }
  await startSession(c, u!.id)
  return c.json({ ok: true })
})

/* ---------- API ---------- */
app.get('/api/health', async c => { await q('select 1'); return c.json({ ok: true }) })
app.get('/api/public', c => c.json({ demo: config.demo, google: !!config.google.id, plans: publicPlans() }))
const publicPlans = () => Object.entries(plans).map(([id, { razorpayPlan, ...p }]) => ({ id, ...p }))
app.post('/api/webhooks/razorpay', async c => { await billing.webhook(await c.req.text(), c.req.header('x-razorpay-signature') ?? '', c.req.header('x-razorpay-event-id') ?? ''); return c.json({ ok: true }) })

const hits = new Map<string, { n: number; until: number }>()
/** The page's origin must be this app: its main address, or the host the browser really asked for. */
const sameSite = (c: Context) => { const o = c.req.header('origin') ?? ''; return o === new URL(config.appUrl).origin || (!!c.req.header('host') && URL.canParse(o) && new URL(o).host === c.req.header('host')) }
const signedIn = async (c: Context<Env>, next: () => Promise<void>) => {
  const me = await userFrom(c)
  if (!me) throw new AppError(401, 'signin', 'Sign in to continue.')
  // Browsers send Origin on every write, so a write from another site is refused.
  if (me.via === 'session' && !['GET', 'HEAD'].includes(c.req.method) && !sameSite(c)) throw new AppError(403, 'origin', 'This request came from another site.')
  const now = Date.now(), h = hits.get(me.user.id)
  if (!h || h.until < now) { if (hits.size > 10_000) hits.clear(); hits.set(me.user.id, { n: 1, until: now + 60_000 }) }
  else if (++h.n > 120) throw new AppError(429, 'slow', 'Too many requests. Wait a minute.')
  c.set('user', me.user); c.set('via', me.via)
  await next()
}
app.use('/api/*', async (c, next) => ['/api/health', '/api/public', '/api/webhooks/razorpay'].includes(c.req.path) ? next() : signedIn(c, next))
const browserOnly = async (c: Context<Env>, next: () => Promise<void>) => { if (c.get('via') !== 'session') throw new AppError(403, 'browser', 'Do this in the web app. Connected apps can’t change account settings.'); await next() }

app.get('/api/me', async c => {
  const u = c.get('user')
  const connections = await q('select id, platform, name, status from connections where user_id=$1 order by platform desc, name', [u.id])
  const [sub] = await q(`select cancel_at_end from subscriptions where user_id=$1 and status='active' order by updated_at desc limit 1`, [u.id])
  return c.json({ id: u.id, email: u.email, name: u.name, plan: u.plan, credits: u.credits, creditsResetAt: u.credits_reset_at, cancelling: sub?.cancel_at_end ?? false, connections, plans: publicPlans(), costs, demo: config.demo, derived: config.derived, setup: { ai: config.demo || !!config.ai.key, meta: config.demo || !!config.meta.id, payments: config.demo || !!(config.razorpay.id && plans.creator.razorpayPlan) } })
})
app.post('/api/signout', browserOnly, async c => { await q('delete from sessions where token_hash=$1', [sha(getCookie(c, 'sid') ?? '')]); deleteCookie(c, 'sid', { path: '/' }); return c.json({ ok: true }) })
const revoke = async (r: Row) => { if (r.platform === 'youtube' && (r.refresh_enc || r.token_enc)) await fetch('https://oauth2.googleapis.com/revoke', { method: 'POST', body: new URLSearchParams({ token: decrypt(r.refresh_enc ?? r.token_enc) }), signal: AbortSignal.timeout(10_000) }).catch(() => {}) }
const removeFiles = async (rows: Row[]) => { for (const r of rows) for (const f of [r.path, r.file_path, r.thumb_path]) if (f) await rm(f, { force: true }) }
app.delete('/api/me', browserOnly, async c => {
  const u = c.get('user')
  await billing.cancelNow(u)
  const conns = await q('select * from connections where user_id=$1', [u.id])
  for (const r of conns) { await revoke(r); await q('delete from cache where key = any($1)', [[`overview:${r.id}`, `comments:${r.id}`]]) }
  await removeFiles([...await q('select path from uploads where user_id=$1', [u.id]), ...await q('select file_path, thumb_path from posts where user_id=$1', [u.id])])
  await q('delete from users where id=$1', [u.id]); deleteCookie(c, 'sid', { path: '/' })
  return c.json({ ok: true })
})
app.delete('/api/connections/:id', browserOnly, async c => {
  const [r] = await q('delete from connections where id=$1 and user_id=$2 returning *', [uuid(c.req.param('id')), c.get('user').id])
  if (!r) throw new AppError(404, 'missing', 'That account is already disconnected.')
  await revoke(r); await q('delete from cache where key = any($1)', [[`overview:${r.id}`, `comments:${r.id}`]])
  return c.json({ ok: true })
})

/* Research */
const region = (s?: string) => /^[A-Z]{2}$/.test(s ?? '') ? s! : 'IN'
/** Public YouTube data: uses the app's key if there is one, otherwise the person's own Google sign-in. */
export const publicAccess = async (userId: string) => config.demo || config.youtubeKey ? undefined : yt.accessToken(await channelOf(userId))
export async function runSearch(user: Row, term: string, days: number, reg: string) {
  term = term.trim().slice(0, 100)
  if (term.length < 2) throw new AppError(400, 'invalid', 'Type at least 2 characters.')
  // Repeats within a day come from the shared cache and are free.
  if (await yt.searchIsCached(term, days, reg)) return { ...await yt.search(term, days, reg), charged: 0 }
  const bearer = await publicAccess(user.id)
  return { ...await withCredits(user.id, costs.search, `Search: ${term}`, () => yt.search(term, days, reg, bearer)), charged: costs.search }
}
app.get('/api/research/search', async c => c.json(await runSearch(c.get('user'), c.req.query('q') ?? '', [0, 7, 30, 90, 365].includes(+(c.req.query('days') ?? 30)) ? +(c.req.query('days') ?? 30) : 30, region(c.req.query('region')))))
app.post('/api/research/title-score', async c => { const b = await json(c, z.object({ title: z.string().min(1, 'Enter a title.').max(200), phrase: z.string().max(100).default('') })); return c.json(ai.scoreTitle(b.title, b.phrase)) })
app.get('/api/research/channel', async c => { const b = await publicAccess(c.get('user').id), ch = await yt.findChannel(c.req.query('channel') ?? '', b); return c.json({ channel: ch, videos: await yt.recentVideos(ch, b) }) })
app.get('/api/competitors', async c => {
  const rows = await q('select channel_id from competitors where user_id=$1 order by created_at', [c.get('user').id])
  const b = rows.length ? await publicAccess(c.get('user').id) : undefined
  const items = await Promise.all(rows.map(async r => { try { const channel = await yt.findChannel(r.channel_id, b); return { id: r.channel_id, channel, videos: await yt.recentVideos(channel, b) } } catch (e) { return { id: r.channel_id, error: e instanceof AppError ? e.message : 'Couldn’t load this channel.' } } }))
  return c.json({ items })
})
app.post('/api/competitors', async c => {
  const u = c.get('user'), { channel } = await json(c, z.object({ channel: z.string().min(1, 'Enter a channel.').max(200) }))
  const ch = await yt.findChannel(channel, await publicAccess(u.id)), limit = plans[u.plan as PlanId].competitors
  await tx(async t => {
    await t('select id from users where id=$1 for update', [u.id])
    const have = await t('select channel_id from competitors where user_id=$1', [u.id])
    if (have.some(h => h.channel_id === ch.id)) return
    if (have.length >= limit) throw new AppError(402, 'plan', `Your plan tracks up to ${limit} channels. Upgrade or remove one.`)
    await t('insert into competitors values($1,$2)', [u.id, ch.id])
  })
  return c.json({ channel: ch }, 201)
})
app.delete('/api/competitors/:id', async c => { await q('delete from competitors where user_id=$1 and channel_id=$2', [c.get('user').id, c.req.param('id')]); return c.json({ ok: true }) })

/* Your channel */
export async function channelOf(userId: string, id?: string) {
  const [r] = await q(`select * from connections where user_id=$1 and platform='youtube' and ($2::uuid is null or id=$2) order by created_at limit 1`, [userId, id ? uuid(id) : null])
  if (!r) throw new AppError(409, 'connect', 'Connect your YouTube channel in Settings first.')
  return r
}
const zone = (s = 'Asia/Kolkata') => { try { new Intl.DateTimeFormat('en', { timeZone: s }); return s } catch { return 'Asia/Kolkata' } }
app.get('/api/analytics', async c => c.json(await yt.overview(await channelOf(c.get('user').id, c.req.query('connection')), zone(c.req.query('tz')))))
app.get('/api/comments', async c => c.json({ items: await yt.comments(await channelOf(c.get('user').id, c.req.query('connection'))) }))
app.post('/api/comments/:id/reply', async c => { const b = await json(c, z.object({ text: z.string().trim().min(1, 'Write a reply first.').max(5000), connection: z.string().optional() })); await yt.reply(await channelOf(c.get('user').id, b.connection), c.req.param('id'), b.text); return c.json({ ok: true, demo: config.demo }) })
const metaBody = z.object({ title: z.string().trim().min(1, 'Add a title.').max(100, 'YouTube titles can be up to 100 characters.').refine(s => !/[<>]/.test(s), 'YouTube doesn’t allow < or > in titles.'), description: z.string().max(5000, 'Descriptions can be up to 5,000 characters.').refine(s => !/[<>]/.test(s), 'YouTube doesn’t allow < or > in descriptions.').default(''), tags: z.array(z.string().trim().min(1).max(100)).max(50).refine(t => t.join(',').length <= 500, 'Tags can be up to 500 characters in total.').default([]) })
app.get('/api/videos/:id', async c => c.json(await yt.getMetadata(await channelOf(c.get('user').id, c.req.query('connection')), c.req.param('id'))))
app.put('/api/videos/:id', async c => { await yt.updateMetadata(await channelOf(c.get('user').id, c.req.query('connection')), c.req.param('id'), await json(c, metaBody)); return c.json({ ok: true, demo: config.demo }) })

/* AI writing */
export async function runAi(user: Row, task: ai.Task, input: string, language: string) { return withCredits(user.id, costs[task], `AI ${task}`, () => ai.generate(task, input, language)) }
export const languages = ['English', 'Hindi', 'Hinglish', 'Gujarati', 'Marathi', 'Tamil', 'Telugu', 'Bengali'] as const
app.post('/api/ai/:task', async c => {
  const task = c.req.param('task'); if (!Object.hasOwn(ai.tasks, task)) throw new AppError(404, 'missing', 'Not found.')
  const b = await json(c, z.object({ input: z.string().trim().min(2, 'Describe your video first.').max(6000), language: z.enum(languages).default('English') }))
  return c.json(await runAi(c.get('user'), task as ai.Task, b.input, b.language))
})

/* Ideas */
const idea = z.object({ title: z.string().trim().min(1, 'Give the idea a title.').max(200), notes: z.string().max(10000).default(''), status: z.enum(['idea', 'script', 'filming', 'ready']).default('idea'), due: z.iso.date().nullable().default(null) })
app.get('/api/ideas', async c => c.json({ items: await q(`select id,title,notes,status,to_char(due,'YYYY-MM-DD') due from ideas where user_id=$1 order by due nulls last, created_at desc`, [c.get('user').id]) }))
app.post('/api/ideas', async c => { const b = await json(c, idea); const [r] = await q(`insert into ideas(user_id,title,notes,status,due) values($1,$2,$3,$4,$5) returning id`, [c.get('user').id, b.title, b.notes, b.status, b.due]); return c.json(r, 201) })
app.put('/api/ideas/:id', async c => { const b = await json(c, idea); const r = await q('update ideas set title=$3,notes=$4,status=$5,due=$6 where id=$1 and user_id=$2 returning id', [uuid(c.req.param('id')), c.get('user').id, b.title, b.notes, b.status, b.due]); if (!r.length) throw new AppError(404, 'missing', 'That idea was deleted.'); return c.json({ ok: true }) })
app.delete('/api/ideas/:id', async c => { await q('delete from ideas where id=$1 and user_id=$2', [uuid(c.req.param('id')), c.get('user').id]); return c.json({ ok: true }) })

/* Files and posts */
function sniff(b: Buffer): { type: string; kind: 'video' | 'image' } | null {
  if (b.subarray(4, 8).toString() === 'ftyp') return { type: b.subarray(8, 12).toString() === 'qt  ' ? 'video/quicktime' : 'video/mp4', kind: 'video' }
  if (b.readUInt32BE(0) === 0x1a45dfa3) return { type: 'video/webm', kind: 'video' }
  if (b.readUInt32BE(0) === 0x89504e47) return { type: 'image/png', kind: 'image' }
  if (b.readUInt16BE(0) === 0xffd8) return { type: 'image/jpeg', kind: 'image' }
  return null
}
app.put('/api/uploads', async c => {
  const u = c.get('user'), mb = config.demo ? 50 : plans[u.plan as PlanId].maxUploadMb, max = mb * 1048576
  const tooBig = () => new AppError(413, 'size', `${config.demo ? 'Files in the demo' : 'Files on your plan'} can be up to ${mb} MB.`)
  if (+(c.req.header('content-length') ?? 0) > max) throw tooBig()
  if (!c.req.raw.body) throw new AppError(400, 'invalid', 'Choose a file.')
  const path = resolve(join(config.uploadDir, randomUUID())); let size = 0
  try {
    await pipeline(Readable.fromWeb(c.req.raw.body as any), new Transform({ transform(chunk, _e, cb) { size += chunk.length; size > max ? cb(tooBig()) : cb(null, chunk) } }), createWriteStream(path))
    const f = await open(path), head = Buffer.alloc(16); await f.read(head, 0, 16, 0); await f.close()
    const kind = sniff(head)
    if (!kind) throw new AppError(415, 'type', 'Use an MP4, MOV or WebM video, or a PNG or JPEG image.')
    if (kind.kind === 'image' && size > 2 * 1048576) throw new AppError(413, 'size', 'Thumbnails can be up to 2 MB.')
    // The demo never posts, so it doesn't keep what visitors upload.
    if (config.demo) await truncate(path, 16)
    const [r] = await q('insert into uploads(user_id,path,size,type,kind) values($1,$2,$3,$4,$5) returning id, size, type, kind', [u.id, path, size, kind.type, kind.kind])
    return c.json({ ...r, size }, 201)
  } catch (e) { await rm(path, { force: true }); throw e }
})
const postBody = metaBody.extend({
  uploadId: z.uuid('Upload a video first.'), thumbnailId: z.uuid().nullish(), visibility: z.enum(['public', 'unlisted', 'private']).default('public'),
  madeForKids: z.boolean({ error: 'Say whether this video is made for kids.' }), aiContent: z.boolean().default(false),
  connections: z.array(z.uuid()).min(1, 'Choose at least one account.').max(20), when: z.enum(['now', 'later', 'draft']).default('now'), publishAt: z.iso.datetime({ offset: true }).nullish(),
})
app.post('/api/posts', async c => {
  const u = c.get('user'), b = await json(c, postBody)
  if (b.when === 'later' && (!b.publishAt || Date.parse(b.publishAt) < Date.now())) throw new AppError(400, 'invalid', 'Choose a time in the future.')
  const id = await tx(async t => {
    const conns = await t('select * from connections where user_id=$1 and id = any($2)', [u.id, b.connections])
    if (conns.length !== new Set(b.connections).size) throw new AppError(400, 'invalid', 'One of those accounts is no longer connected.')
    const take = async (id: string, kind: string) => { const [f] = await t('delete from uploads where id=$1 and user_id=$2 and kind=$3 returning *', [id, u.id, kind]); if (!f) throw new AppError(400, 'invalid', `Upload the ${kind} again; it’s no longer available.`); return f }
    const v = await take(b.uploadId, 'video'), th = b.thumbnailId ? await take(b.thumbnailId, 'image') : null
    if (v.type === 'video/webm' && conns.some(x => x.platform === 'instagram')) throw new AppError(400, 'type', 'Instagram needs an MP4 or MOV file.')
    if (b.visibility !== 'public' && conns.some(x => x.platform !== 'youtube')) throw new AppError(400, 'visibility', 'Facebook and Instagram posts are always public. Choose Public, or post only to YouTube.')
    const [p] = await t(`insert into posts(user_id,title,description,tags,visibility,made_for_kids,contains_synthetic,file_path,file_size,file_type,thumb_path,thumb_type,state,publish_at) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) returning id`,
      [u.id, b.title, b.description, b.tags, b.visibility, b.madeForKids, b.aiContent, v.path, v.size, v.type, th?.path ?? null, th?.type ?? null, b.when === 'draft' ? 'draft' : 'queued', b.when === 'later' ? b.publishAt : null])
    for (const x of conns) await t('insert into post_targets(post_id,connection_id,platform,account_name) values($1,$2,$3,$4)', [p!.id, x.id, x.platform, x.name])
    return p!.id
  })
  return c.json({ id }, 201)
})
export const listPosts = (userId: string) => q(`select p.id,p.title,p.state,p.visibility,p.publish_at,p.created_at, json_agg(json_build_object('id',t.id,'platform',t.platform,'account',t.account_name,'status',t.status,'url',t.url,'note',t.error) order by t.platform desc) targets
  from posts p join post_targets t on t.post_id=p.id where p.user_id=$1 group by p.id order by p.created_at desc limit 50`, [userId])
export async function publishDraft(userId: string, id: string) {
  const r = await q(`update posts set state='queued', publish_at=null where id=$1 and user_id=$2 and (state='draft' or publish_at>now()) returning id`, [uuid(id), userId])
  if (!r.length) throw new AppError(409, 'state', 'Only a draft or scheduled post can be published now.')
}
app.get('/api/posts', async c => c.json({ items: await listPosts(c.get('user').id) }))
app.post('/api/posts/:id/publish', async c => { await publishDraft(c.get('user').id, c.req.param('id')); return c.json({ ok: true }) })
app.delete('/api/posts/:id', async c => {
  const r = await tx(async t => {
    const [p] = await t('select * from posts where id=$1 and user_id=$2 for update', [uuid(c.req.param('id')), c.get('user').id])
    if (!p) throw new AppError(404, 'missing', 'That post was already removed.')
    if ((await t(`select 1 from post_targets where post_id=$1 and status='publishing'`, [p.id])).length) throw new AppError(409, 'state', 'This post is going out right now. Wait for it to finish.')
    await t('delete from posts where id=$1', [p.id]); return p
  })
  await removeFiles([r]); return c.json({ ok: true })
})
app.post('/api/targets/:id/retry', async c => {
  const r = await q(`update post_targets t set status='waiting', error=null from posts p where t.id=$1 and p.id=t.post_id and p.user_id=$2 and p.state='queued' and t.status in ('failed','check') returning t.id`, [uuid(c.req.param('id')), c.get('user').id])
  if (!r.length) throw new AppError(409, 'state', 'This one doesn’t need a retry.')
  return c.json({ ok: true })
})

/* Keys and billing */
app.get('/api/keys', browserOnly, async c => c.json({ items: await q('select id,name,prefix,last_used_at,created_at from api_keys where user_id=$1 order by created_at desc', [c.get('user').id]) }))
app.post('/api/keys', browserOnly, async c => {
  const { name } = await json(c, z.object({ name: z.string().trim().min(1, 'Name this key.').max(60) })), k = 'cp_' + token(30)
  if ((await q('select 1 from api_keys where user_id=$1', [c.get('user').id])).length >= 10) throw new AppError(400, 'limit', 'You can have up to 10 keys. Delete one first.')
  await q('insert into api_keys(user_id,name,hash,prefix) values($1,$2,$3,$4)', [c.get('user').id, name, sha(k), k.slice(0, 9)])
  return c.json({ key: k }, 201)
})
app.delete('/api/keys/:id', browserOnly, async c => { await q('delete from api_keys where id=$1 and user_id=$2', [uuid(c.req.param('id')), c.get('user').id]); return c.json({ ok: true }) })
app.get('/api/apps', browserOnly, async c => c.json({ items: await q('select c.id, c.name, min(t.created_at) connected_at from oauth_tokens t join oauth_clients c on c.id=t.client_id where t.user_id=$1 and t.expires_at>now() group by c.id order by 3', [c.get('user').id]) }))
app.delete('/api/apps/:id', browserOnly, async c => { await q('delete from oauth_tokens where user_id=$1 and client_id=$2', [c.get('user').id, c.req.param('id')]); return c.json({ ok: true }) })
app.get('/api/credits', async c => c.json({ items: await q('select delta,reason,created_at from credit_ledger where user_id=$1 order by id desc limit 30', [c.get('user').id]) }))
app.post('/api/billing/subscribe', browserOnly, async c => c.json(await billing.subscribe(c.get('user'), (await json(c, z.object({ plan: z.enum(['creator', 'pro']) }))).plan)))
app.post('/api/billing/cancel', browserOnly, async c => { await billing.cancel(c.get('user')); return c.json({ ok: true }) })

/* MCP, legal pages and the web app */
mountOauth(app, async c => { const me = await userFrom(c); return me?.via === 'session' ? me.user : null }, sameSite)
app.all('/mcp', async c => {
  const me = await userFrom(c)
  if (!me || me.via === 'session') { c.header('www-authenticate', `Bearer resource_metadata="${baseUrl(c)}/.well-known/oauth-protected-resource/mcp"`); return c.json({ error: { code: 'signin', message: 'Sign in to connect.' } }, 401) }
  return handleMcp(c.req.raw, me.user)
})
app.get('/privacy', c => c.html(legalPage('privacy')))
app.get('/terms', c => c.html(legalPage('terms')))
app.all('/api/*', () => { throw new AppError(404, 'missing', 'Not found.') })
app.use('/*', serveStatic({ root: './web/dist' }))
app.get('/*', async c => { try { return c.html(await readFile('./web/dist/index.html', 'utf8')) } catch { return c.text('Run "npm run build" to build the web app.', 503) } })
