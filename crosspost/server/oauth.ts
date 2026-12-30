/** Lets AI assistants and the browser extension connect with a normal sign-in instead of a key (OAuth 2.1 with PKCE). */
import { createHash } from 'node:crypto'
import type { Context, Hono } from 'hono'
import { setCookie } from 'hono/cookie'
import { config } from './config.ts'
import { q, tx, type Row } from './db.ts'
import { AppError, sha, token } from './core.ts'

const esc = (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)
/** The address the person is using, if it's one of ours. Never trusts an unknown Host header. */
export const baseUrl = (c: Context) => { const h = c.req.header('host'); return h && h === process.env.RENDER_EXTERNAL_HOSTNAME ? `https://${h}` : config.appUrl }
const loopback = (u: URL) => u.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname)
const goodRedirect = (s: unknown): s is string => { if (typeof s !== 'string' || s.length > 500 || !URL.canParse(s)) return false; const u = new URL(s); return !u.hash && !u.username && (u.protocol === 'https:' || loopback(u)) }
/** Exact match, except that a desktop app may use any port on this computer. */
const matches = (allowed: string[], uri: string) => allowed.some(a => { if (a === uri) return true; const x = new URL(a), y = new URL(uri); return loopback(x) && loopback(y) && x.hostname === y.hostname && x.pathname === y.pathname && x.search === y.search })
const page = (title: string, body: string) => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${title}</title><style>body{font:18px/1.5 system-ui;max-width:30rem;margin:12vh auto;padding:0 1.25rem;color:#12302c}h1{font-size:1.6rem;line-height:1.2}button{font:600 1rem system-ui;padding:.7rem 1.1rem;border-radius:6px;border:1px solid #0e4d45;background:#fff;color:#0e4d45;margin-right:.6rem;cursor:pointer}button.y{background:#0e4d45;color:#fff}</style>${body}</html>`

export async function userFromAccessToken(t: string): Promise<Row | undefined> {
  return (await q(`select u.* from oauth_tokens t join users u on u.id=t.user_id where t.hash=$1 and t.kind='access' and t.expires_at>now()`, [sha(t)]))[0]
}
async function issue(t: (s: string, p?: any[]) => Promise<Row[]>, userId: string, clientId: string) {
  const access = 'cpa_' + token(), refresh = 'cpr_' + token()
  await t(`insert into oauth_tokens(hash,kind,client_id,user_id,expires_at) values($1,'access',$3,$4,now()+interval '1 hour'),($2,'refresh',$3,$4,now()+interval '60 days')`, [sha(access), sha(refresh), clientId, userId])
  return { access_token: access, refresh_token: refresh, token_type: 'Bearer', expires_in: 3600 }
}

export function mountOauth(app: Hono<any>, sessionUser: (c: Context) => Promise<Row | null>, sameSite: (c: Context) => boolean) {
  const resource = (c: Context) => c.json({ resource: `${baseUrl(c)}/mcp`, authorization_servers: [baseUrl(c)], bearer_methods_supported: ['header'] })
  app.get('/.well-known/oauth-protected-resource', resource)
  app.get('/.well-known/oauth-protected-resource/mcp', resource)
  app.get('/.well-known/oauth-authorization-server', c => { const b = baseUrl(c); return c.json({ issuer: b, authorization_endpoint: `${b}/oauth/authorize`, token_endpoint: `${b}/oauth/token`, registration_endpoint: `${b}/oauth/register`, response_types_supported: ['code'], grant_types_supported: ['authorization_code', 'refresh_token'], code_challenge_methods_supported: ['S256'], token_endpoint_auth_methods_supported: ['none'] }) })

  app.post('/oauth/register', async c => {
    const b: any = await c.req.json().catch(() => ({})), uris = b.redirect_uris
    if (!Array.isArray(uris) || !uris.length || uris.length > 10 || !uris.every(goodRedirect)) return c.json({ error: 'invalid_redirect_uri' }, 400)
    const [n] = await q(`select count(*)::int n from oauth_clients where created_at>now()-interval '1 hour'`)
    if (n!.n >= 500) return c.json({ error: 'temporarily_unavailable' }, 429)
    const id = 'app_' + token(16), name = String(b.client_name ?? 'An app').replace(/[\p{C}]/gu, '').slice(0, 60) || 'An app'
    await q('insert into oauth_clients(id,name,redirect_uris) values($1,$2,$3)', [id, name, uris])
    return c.json({ client_id: id, client_name: name, redirect_uris: uris, token_endpoint_auth_method: 'none', grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'] }, 201)
  })

  const check = async (get: (k: string) => string | undefined) => {
    const [client] = await q('select * from oauth_clients where id=$1', [get('client_id') ?? '']), uri = get('redirect_uri') ?? ''
    // Never redirect to an address we haven't verified.
    if (!client || !goodRedirect(uri) || !matches(client.redirect_uris, uri)) throw new AppError(400, 'oauth', 'This app’s connection request isn’t valid. Start again from the app.')
    if (get('response_type') !== 'code' || get('code_challenge_method') !== 'S256' || !/^[\w-]{43,128}$/.test(get('code_challenge') ?? '')) throw new AppError(400, 'oauth', 'This app doesn’t use a secure enough connection method.')
    return { client, uri }
  }
  app.get('/oauth/authorize', async c => {
    const { client, uri } = await check(k => c.req.query(k)), me = await sessionUser(c)
    if (!me) {
      setCookie(c, 'next', c.req.url.slice(new URL(c.req.url).origin.length), { httpOnly: true, sameSite: 'Lax', secure: baseUrl(c).startsWith('https'), path: '/', maxAge: 900 })
      return c.redirect('/auth/google')
    }
    const hidden = ['client_id', 'redirect_uri', 'response_type', 'code_challenge', 'code_challenge_method', 'state'].map(k => `<input type="hidden" name="${k}" value="${esc(c.req.query(k) ?? '')}">`).join('')
    return c.html(page('Connect to Crosspost', `<h1>Let ${esc(client.name)} use your Crosspost account?</h1><p>Signed in as ${esc(me.email)}. The app will return to <strong>${esc(new URL(uri).host)}</strong>.</p><p>It can see your channel’s analytics and posts, use your credits, and publish your drafts. It can’t change your plan or delete your account.</p><p>Only continue if you started this.</p><form method="post" action="/oauth/authorize">${hidden}<button class="y" name="ok" value="yes">Connect</button><button name="ok" value="no">Cancel</button></form>`))
  })
  app.post('/oauth/authorize', async c => {
    if (!sameSite(c)) throw new AppError(403, 'origin', 'This request came from another site.')
    const f = await c.req.parseBody(), get = (k: string) => typeof f[k] === 'string' ? f[k] as string : undefined
    const { client, uri } = await check(get), me = await sessionUser(c)
    if (!me) throw new AppError(401, 'signin', 'Sign in, then start again from the app.')
    const to = new URL(uri); if (get('state')) to.searchParams.set('state', get('state')!)
    if (get('ok') !== 'yes') to.searchParams.set('error', 'access_denied')
    else {
      const code = token()
      await q(`insert into oauth_codes values($1,$2,$3,$4,$5,now()+interval '2 minutes')`, [sha(code), client.id, me.id, uri, get('code_challenge')])
      to.searchParams.set('code', code)
    }
    return c.redirect(to.href)
  })
  app.post('/oauth/token', async c => {
    const f = await c.req.parseBody(), s = (k: string) => typeof f[k] === 'string' ? f[k] as string : ''
    c.header('cache-control', 'no-store')
    const out = await tx(async t => {
      if (s('grant_type') === 'authorization_code') {
        const [r] = await t('delete from oauth_codes where code=$1 returning *, expires_at>now() fresh', [sha(s('code'))])
        if (!r || !r.fresh || r.client_id !== s('client_id') || r.redirect_uri !== s('redirect_uri') || createHash('sha256').update(s('code_verifier')).digest('base64url') !== r.challenge) return null
        return issue(t, r.user_id, r.client_id)
      }
      if (s('grant_type') === 'refresh_token') {
        const [r] = await t(`delete from oauth_tokens where hash=$1 and kind='refresh' and client_id=$2 and expires_at>now() returning *`, [sha(s('refresh_token')), s('client_id')])
        return r ? issue(t, r.user_id, r.client_id) : null
      }
      return null
    })
    return out ? c.json(out) : c.json({ error: 'invalid_grant' }, 400)
  })
}
