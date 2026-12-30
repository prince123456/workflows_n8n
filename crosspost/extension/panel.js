const el = (tag, text, css) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (css) e.style.cssText = css; return e }
const fmt = n => new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(n)
let shown = '', timer
async function show() {
  const id = location.pathname === '/watch' ? new URLSearchParams(location.search).get('v') : null
  if (!id) { document.getElementById('crosspost-panel')?.remove(); shown = ''; return }
  if (shown === id) return
  const owner = document.querySelector('ytd-watch-metadata ytd-video-owner-renderer a[href^="/@"], ytd-watch-metadata ytd-video-owner-renderer a[href^="/channel/"]'), title = document.querySelector('ytd-watch-metadata h1')?.textContent?.trim()
  const place = document.querySelector('ytd-watch-metadata')
  if (!owner || !title || !place) return
  shown = id; document.getElementById('crosspost-panel')?.remove()
  const host = el('div'); host.id = 'crosspost-panel'; const root = host.attachShadow({ mode: 'closed' })
  const box = el('section', null, 'font:15px/1.45 system-ui;background:#edf4f0;color:#12302c;border-left:5px solid #f4b223;border-radius:6px;padding:12px 16px;margin:12px 0;display:flex;gap:18px;align-items:center;flex-wrap:wrap')
  const text = el('div', 'Loading channel figures…', 'flex:1;min-width:240px'), btn = el('button', 'Save idea', 'font:600 15px system-ui;background:#0e4d45;color:#fff;border:0;border-radius:6px;padding:8px 14px;cursor:pointer')
  box.append(text, btn); root.append(box); place.before(host)
  btn.onclick = async () => { btn.disabled = true; const r = await chrome.runtime.sendMessage({ type: 'idea', title: `Inspired by: ${title}`, notes: `https://www.youtube.com/watch?v=${id}` }); btn.textContent = r?.data ? 'Saved' : 'Try again'; btn.disabled = !!r?.data; if (r?.error) text.textContent = r.error }
  const r = await chrome.runtime.sendMessage({ type: 'channel', channel: decodeURIComponent(owner.getAttribute('href')) })
  if (shown !== id) return
  if (r?.setup) { text.textContent = 'Connect the extension to your Crosspost account.'; btn.textContent = 'Open settings'; btn.onclick = () => chrome.runtime.sendMessage({ type: 'options' }); return }
  if (!r?.data) { text.textContent = r?.error ?? 'Couldn’t load this channel.'; return }
  const v = r.data.videos.find(x => x.id === id), views = r.data.videos.map(x => x.views)
  const head = el('strong', v?.timesUsual != null ? `${v.timesUsual}× this channel’s usual views` : v ? `${fmt(v.views)} views` : r.data.channel.title)
  const sub = el('div', views.length ? `Last ${views.length} uploads range from ${fmt(Math.min(...views))} to ${fmt(Math.max(...views))} views.${v?.timesUsual != null ? ' “Usual” is Crosspost’s estimate, not a YouTube figure.' : ''}` : 'No recent uploads.')
  text.replaceChildren(head, sub)
}
const later = () => { clearTimeout(timer); timer = setTimeout(show, 500) }
document.addEventListener('yt-navigate-finish', later)
new MutationObserver(() => { if (location.pathname === '/watch' ? shown !== new URLSearchParams(location.search).get('v') : shown) later() }).observe(document.body, { childList: true, subtree: true })
later()
