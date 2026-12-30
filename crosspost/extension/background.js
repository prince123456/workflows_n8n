// Sign-in tokens stay here. YouTube's page never sees them.
const SERVER = 'https://vidz.dworld.store'
chrome.action.onClicked.addListener(() => chrome.runtime.openOptionsPage())
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const post = async (path, body, form) => { const r = await fetch(SERVER + path, { method: 'POST', credentials: 'omit', headers: form ? {} : { 'content-type': 'application/json' }, body: form ? new URLSearchParams(body) : JSON.stringify(body) }); if (!r.ok) throw new Error('refused'); return r.json() }
const keep = t => chrome.storage.local.set({ access: t.access_token, refresh: t.refresh_token, until: Date.now() + (t.expires_in - 60) * 1000 })
async function signIn() {
  const redirect_uri = chrome.identity.getRedirectURL()
  const { client_id } = await post('/oauth/register', { client_name: 'Crosspost for YouTube', redirect_uris: [redirect_uri] })
  const code_verifier = b64(crypto.getRandomValues(new Uint8Array(32))), state = b64(crypto.getRandomValues(new Uint8Array(16)))
  const code_challenge = b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code_verifier)))
  const back = new URL(await chrome.identity.launchWebAuthFlow({ interactive: true, url: `${SERVER}/oauth/authorize?${new URLSearchParams({ client_id, redirect_uri, response_type: 'code', code_challenge, code_challenge_method: 'S256', state })}` }))
  if (back.searchParams.get('state') !== state || !back.searchParams.get('code')) throw new Error('cancelled')
  await keep(await post('/oauth/token', { grant_type: 'authorization_code', code: back.searchParams.get('code'), client_id, redirect_uri, code_verifier }, true))
  await chrome.storage.local.set({ client_id })
}
let renewing
async function access() {
  const s = await chrome.storage.local.get(['access', 'refresh', 'until', 'client_id'])
  if (!s.refresh) return null
  if (s.until > Date.now()) return s.access
  // Each refresh token works once, so two tabs must share one renewal.
  renewing ??= post('/oauth/token', { grant_type: 'refresh_token', refresh_token: s.refresh, client_id: s.client_id }, true).then(async t => { await keep(t); return t.access_token }).catch(async e => { if (e.message === 'refused') await chrome.storage.local.clear(); return null }).finally(() => { renewing = null })
  return renewing
}
const allowed = { channel: a => ['GET', `/api/research/channel?channel=${encodeURIComponent(String(a.channel))}`], idea: a => ['POST', '/api/ideas', { title: String(a.title).slice(0, 200), notes: String(a.notes ?? '').slice(0, 500) }] }
chrome.runtime.onMessage.addListener((m, sender, reply) => {
  if (sender.id !== chrome.runtime.id) return
  if (m.type === 'options') { chrome.runtime.openOptionsPage(); return }
  if (m.type === 'signin') { signIn().then(() => reply({ ok: true }), () => reply({ ok: false })); return true }
  if (!Object.hasOwn(allowed, m.type)) return
  ;(async () => {
    try {
      const t = await access(); if (!t) return reply({ setup: true })
      const [method, path, body] = allowed[m.type](m)
      const r = await fetch(SERVER + path, { method, credentials: 'omit', headers: { authorization: `Bearer ${t}`, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body && JSON.stringify(body) })
      if (r.status === 401) { await chrome.storage.local.clear(); return reply({ setup: true }) }
      const d = await r.json(); reply(r.ok ? { data: d } : { error: d.error?.message ?? 'Crosspost refused the request.' })
    } catch { reply({ error: 'Crosspost isn’t responding. Try again in a minute.' }) }
  })()
  return true
})
