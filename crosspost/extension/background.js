// The API key stays here and in extension storage. YouTube's page never sees it.
chrome.action.onClicked.addListener(() => chrome.runtime.openOptionsPage())
const allowed = { channel: a => ['GET', `/api/research/channel?channel=${encodeURIComponent(String(a.channel))}`], idea: a => ['POST', '/api/ideas', { title: String(a.title).slice(0, 200), notes: String(a.notes ?? '').slice(0, 500) }] }
chrome.runtime.onMessage.addListener((m, sender, reply) => {
  if (sender.id !== chrome.runtime.id) return
  if (m.type === 'options') { chrome.runtime.openOptionsPage(); return }
  if (!Object.hasOwn(allowed, m.type)) return
  ;(async () => {
    const { server, key } = await chrome.storage.local.get(['server', 'key'])
    if (!server || !key) return reply({ setup: true })
    const [method, path, body] = allowed[m.type](m)
    try {
      const r = await fetch(server + path, { method, credentials: 'omit', headers: { authorization: `Bearer ${key}`, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body && JSON.stringify(body) })
      const d = await r.json()
      reply(r.ok ? { data: d } : { error: d.error?.message ?? 'Crosspost refused the request.' })
    } catch { reply({ error: 'Crosspost isn’t responding. Check the address in the extension’s settings.' }) }
  })()
  return true
})
