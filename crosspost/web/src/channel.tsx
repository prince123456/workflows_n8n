import { useState } from 'react'
import { api, Err, Head, Loading, num, useAct, useLoad, Videos, when, day, short, type Vid } from './lib'
import type { Me } from './main'
const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
export type Over = { channel: any; days: { day: string; views: number; minutes: number; subs: number }[]; videos: Vid[]; bestTimes: { weekday: number; hour: number; medianViews: number; uploads: number }[]; audit: { level: string; title: string; detail: string }[] }
export const overviewPath = `/analytics?tz=${encodeURIComponent(tz)}`

export function Chart({ days }: { days: Over['days'] }) {
  const [at, setAt] = useState<number | null>(null), W = 800, H = 230, L = 46, B = 26
  if (days.length < 2) return <p className="hint">YouTube needs a few days of data before there’s a chart.</p>
  const max = Math.max(...days.map(d => d.views), 1), step = 10 ** Math.floor(Math.log10(max)), top = Math.ceil(max / step) * step
  const x = (i: number) => L + i / (days.length - 1) * (W - L - 6), y = (v: number) => 8 + (1 - v / top) * (H - B - 8)
  const p = days.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(d.views).toFixed(1)}`).join(''), d = at == null ? null : days[at]!
  return <figure style={{ margin: 0 }}><p className="hint" aria-live="polite" style={{ minHeight: '1.5rem' }}>{d ? `${day(d.day)}: ${num(d.views)} views, ${num(d.minutes)} minutes watched, ${d.subs >= 0 ? '+' : ''}${d.subs} subscribers` : 'Point at the chart to see a day.'}</p>
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Daily views for ${days.length} days, from ${num(days[0]!.views)} to ${num(days.at(-1)!.views)}`} style={{ width: '100%', display: 'block' }} onPointerLeave={() => setAt(null)} onPointerMove={e => { const r = e.currentTarget.getBoundingClientRect(); setAt(Math.max(0, Math.min(days.length - 1, Math.round(((e.clientX - r.left) / r.width * W - L) / (W - L - 6) * (days.length - 1))))) }}>
      {[0, .5, 1].map(f => <g key={f}><line x1={L} x2={W} y1={y(top * f)} y2={y(top * f)} stroke="#cfdcd7" /><text x={L - 8} y={y(top * f) + 5} textAnchor="end" className="tick" fill="#4f6a65">{short(top * f)}</text></g>)}
      <path d={`${p}L${x(days.length - 1)} ${y(0)}L${x(0)} ${y(0)}Z`} fill="#edf4f0" /><path d={p} fill="none" stroke="#0e4d45" strokeWidth="2.5" strokeLinejoin="round" />
      {at != null && <><line x1={x(at)} x2={x(at)} y1="8" y2={H - B} stroke="#12302c" strokeDasharray="3 3" /><circle cx={x(at)} cy={y(days[at]!.views)} r="5" fill="#f4b223" stroke="#12302c" strokeWidth="1.5" /></>}
      <text x={L} y={H - 5} className="tick" fill="#4f6a65">{day(days[0]!.day)}</text><text x={W - 4} y={H - 5} textAnchor="end" className="tick" fill="#4f6a65">{day(days.at(-1)!.day)}</text></svg></figure>
}
const change = (b: number) => `${num(b)} in the 28 days before`
export function Figures({ days }: { days: Over['days'] }) {
  const now = days.slice(-28), was = days.slice(-56, -28), s = (l: Over['days'], k: 'views' | 'minutes' | 'subs') => l.reduce((n, d) => n + d[k], 0)
  return <div className="figs"><div><small>Views</small><b>{num(s(now, 'views'))}</b><small>{change(s(was, 'views'))}</small></div><div><small>Hours watched</small><b>{num(Math.round(s(now, 'minutes') / 60))}</b><small>{change(Math.round(s(was, 'minutes') / 60))}</small></div><div><small>New subscribers</small><b>{num(s(now, 'subs'))}</b><small>{change(s(was, 'subs'))}</small></div></div>
}
const wd = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], hr = (h: number) => `${h % 12 || 12} ${h % 24 < 12 ? 'am' : 'pm'}`
export function Analytics({ me }: { me: Me }) {
  const l = useLoad<Over>(overviewPath), [edit, setEdit] = useState<Vid | null>(null), d = l.data
  if (l.error) return <><Head title="Analytics" /><Err e={l.error} /></>
  if (!d) return <><Head title="Analytics" /><Loading /></>
  const best = [...d.bestTimes].filter(b => b.uploads >= 2).sort((a, b) => b.medianViews - a.medianViews).slice(0, 3)
  return <><Head title="Analytics">{d.channel.title}, last 28 days</Head><div className="stack gap2">
    <Figures days={d.days} /><section><h2>Daily views</h2><Chart days={d.days} /></section>
    <div className="two"><section className="stack"><h2>Channel check</h2><ul className="list">{d.audit.map(a => <li key={a.title}><div><h3>{a.title}</h3><p className="hint">{a.detail}</p></div><span className={`status ${a.level === 'good' ? 'done' : 'failed'}`}>{a.level === 'good' ? 'Good' : 'Fix'}</span></li>)}</ul></section>
      <section className="stack"><h2>When your uploads did best</h2>{best.length ? <><ul className="list">{best.map(b => <li key={`${b.weekday}${b.hour}`}><div><h3>{wd[b.weekday]}, {hr(b.hour)} to {hr(b.hour + 3)}</h3><p className="hint">{b.uploads} uploads</p></div><span className="num">{short(b.medianViews)} median views</span></li>)}</ul><p className="hint">Our estimate from your own recent uploads, in your time zone. A few uploads can’t prove a time works.</p></> : <p className="hint">Not enough uploads at the same times to compare yet.</p>}</section></div>
    <section className="stack"><h2>Recent videos</h2>{edit && <EditVideo v={edit} me={me} close={() => { setEdit(null); l.reload() }} />}<Videos items={d.videos} demo={me.demo} action={v => <button className="link" onClick={() => setEdit(v)}>Edit details</button>} /></section></div></>
}
function EditVideo({ v, me, close }: { v: Vid; me: Me; close: () => void }) {
  const l = useLoad<{ title: string; description: string; tags: string[] }>(`/videos/${v.id}`), a = useAct(), [tags, setTags] = useState<string | null>(null), [ok, setOk] = useState(false), d = l.data
  return <form className="panel stack" onSubmit={e => { e.preventDefault(); a.act(async () => { await api(`/videos/${v.id}`, { title: d!.title, description: d!.description, tags: (tags ?? d!.tags.join(', ')).split(',').map(t => t.trim()).filter(Boolean) }, 'PUT'); setOk(true) }) }}>
    <h2>Edit details</h2><Err e={l.error || a.error} />{!d ? !l.error && <Loading /> : <><label className="f">Title<input value={d.title} maxLength={100} onChange={e => l.set({ ...d, title: e.target.value })} /></label><label className="f">Description<textarea rows={6} value={d.description} onChange={e => l.set({ ...d, description: e.target.value })} /></label><label className="f">Tags, separated by commas<input value={tags ?? d.tags.join(', ')} onChange={e => setTags(e.target.value)} /></label></>}
    {ok && <p className="notice" role="status">{me.demo ? 'Demo mode: nothing changed on YouTube.' : 'Saved to YouTube.'}</p>}
    <div className="row"><button className="btn" disabled={!d || a.busy}>{a.busy ? 'Saving…' : 'Save to YouTube'}</button><button type="button" className="btn alt" onClick={close}>Close</button></div></form>
}
export function Comments({ me, refresh }: { me: Me; refresh: () => void }) {
  const l = useLoad<{ items: any[] }>('/comments')
  return <><Head title="Comments">Newest first. Replies are posted from your channel.</Head><Err e={l.error} />{!l.data && !l.error && <Loading />}{l.data?.items.length === 0 && <p>No comments yet.</p>}<ul className="list">{l.data?.items.map(c => <Comment key={c.id} c={c} me={me} refresh={refresh} />)}</ul></>
}
function Comment({ c, me, refresh }: { c: any; me: Me; refresh: () => void }) {
  const [text, setText] = useState<string | null>(null), [opts, setOpts] = useState<string[]>([]), [sent, setSent] = useState(false), a = useAct()
  return <li style={{ display: 'grid' }}><div className="row between"><strong>{c.author}</strong><span className="hint">{when(c.at)}, {c.likes} likes, {c.replies} replies</span></div><p className="out">{c.text}</p>
    {sent ? <p className="status done">{me.demo ? 'Demo mode: reply not posted' : 'Reply posted'}</p> : text == null ? <div className="row"><button className="link" onClick={() => setText('')}>Reply</button>{me.setup.ai && <button className="link" disabled={a.busy} onClick={() => a.act(async () => { const r = await api('/ai/reply', { input: c.text }); setOpts(r.items); setText(r.items[0] ?? ''); refresh() })}>{a.busy ? 'Writing…' : `Draft replies, ${me.costs.reply} credit`}</button>}</div>
      : <form className="stack" onSubmit={e => { e.preventDefault(); a.act(async () => { await api(`/comments/${encodeURIComponent(c.id)}/reply`, { text }); setSent(true) }) }}>{opts.length > 0 && <div className="row">{opts.map((o, i) => <button type="button" key={o} className="link" onClick={() => setText(o)}>Draft {i + 1}</button>)}</div>}<textarea aria-label="Your reply" value={text} onChange={e => setText(e.target.value)} required /><div className="row"><button className="btn" disabled={a.busy}>Post reply</button><button type="button" className="btn alt" onClick={() => setText(null)}>Cancel</button></div></form>}<Err e={a.error} /></li>
}
