const $ = id => document.getElementById(id)
chrome.storage.local.get('server').then(s => { if (s.server) $('server').value = s.server })
$('f').onsubmit = async e => {
  e.preventDefault()
  const u = new URL($('server').value), local = u.hostname === 'localhost'
  if (u.protocol !== 'https:' && !local) return $('m').textContent = 'Use an https address.'
  if (!await chrome.permissions.request({ origins: [local ? 'http://localhost/*' : `${u.origin}/*`] })) return $('m').textContent = 'Chrome needs your permission to reach that address.'
  try {
    const r = await fetch(`${u.origin}/api/me`, { credentials: 'omit', headers: { authorization: `Bearer ${$('key').value.trim()}` } })
    if (!r.ok) throw 0
    await chrome.storage.local.set({ server: u.origin, key: $('key').value.trim() })
    $('key').value = ''; $('m').textContent = 'Connected. Open any YouTube video.'
  } catch { $('m').textContent = 'That address and key didn’t work together. Check both.' }
}
