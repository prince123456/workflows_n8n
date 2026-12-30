import { useState, type FormEvent } from 'react'
import { api, Err, go, Head, Loading, short, Tabs, useAct, useLoad, Videos, type Vid } from './lib'
import type { Me } from './main'

export function Research({ me, refresh }: { me: Me; refresh: () => void }) {
  const [tab, setTab] = useState('search')
  return <><Head title="Research">See what people already watch, before you film.</Head>
    <Tabs value={tab} onChange={setTab} items={[['search', 'Search a topic'], ['rivals', 'Channels you follow'], ['title', 'Check a title']]} />
    {tab === 'search' ? <Search me={me} refresh={refresh} /> : tab === 'rivals' ? <Rivals me={me} /> : <TitleCheck ai={me.setup.ai} />}</>
}
function Search({ me, refresh }: { me: Me; refresh: () => void }) {
  const [q, setQ] = useState(''), [days, setDays] = useState('30'), [region, setRegion] = useState('IN'), [res, setRes] = useState<{ videos: Vid[]; charged: number; term: string } | null>(null), [phrases, setPhrases] = useState<string[]>([])
  const [small, setSmall] = useState(false), a = useAct(), b = useAct()
  const run = (term: string) => a.act(async () => { setQ(term); const r = await api(`/research/search?${new URLSearchParams({ q: term, days, region })}`); setRes({ ...r, term }); refresh() })
  const list = res?.videos.filter(v => !small || (v.subscribers != null && v.subscribers < 50000)) ?? []
  return <div className="stack" style={{ gap: '1.4rem' }}>
    <form className="row" onSubmit={(e: FormEvent) => { e.preventDefault(); run(q) }}>
      <input className="grow" style={{ width: 'auto' }} aria-label="Topic or phrase" placeholder="For example: AI agents" value={q} onChange={e => setQ(e.target.value)} required minLength={2} />
      <select aria-label="Published" value={days} onChange={e => setDays(e.target.value)}><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 3 months</option><option value="365">Last year</option><option value="0">Any time</option></select>
      <select aria-label="Country" value={region} onChange={e => setRegion(e.target.value)}><option value="IN">India</option><option value="US">United States</option><option value="GB">United Kingdom</option><option value="AE">UAE</option><option value="CA">Canada</option><option value="AU">Australia</option></select>
      <button className="btn" disabled={a.busy}>{a.busy ? 'Searching…' : `Search, ${me.costs.search} credits`}</button>
      {me.setup.ai && <button type="button" className="btn alt" disabled={b.busy || q.trim().length < 2} onClick={() => b.act(async () => { setPhrases((await api('/ai/keywords', { input: q })).items); refresh() })}>{b.busy ? 'Thinking…' : `Suggest phrases, ${me.costs.keywords} credit`}</button>}
    </form>
    <Err e={a.error || b.error} />
    {phrases.length > 0 && <div className="stack" style={{ gap: '.5rem' }}><h2>Phrases to try</h2><p className="hint">Written by AI. YouTube doesn’t share search volume, so these have no numbers.</p><div className="row">{phrases.map(p => <button key={p} className="btn alt" onClick={() => run(p)}>{p}</button>)}</div></div>}
    {res && <section className="stack"><div className="row between"><h2>Top videos for “{res.term}”</h2><label className="row"><input type="checkbox" checked={small} onChange={e => setSmall(e.target.checked)} />Only channels under 50K subscribers</label></div>
      <p className="hint">{res.charged ? `Used ${res.charged} credits. Searching this again today is free.` : 'From today’s saved results, so it was free.'}</p>
      {list.length ? <Videos items={list} demo={me.demo} channel action={v => <SaveIdea title={v.title} />} /> : <p>No videos match. Try a longer period or a broader phrase.</p>}</section>}
    {!res && !a.busy && <p className="hint">Tip: look for small channels with big view counts. That topic can travel without a large audience.</p>}
  </div>
}
function SaveIdea({ title }: { title: string }) { const [ok, set] = useState(false), a = useAct(); return <button className="link" title={a.error} disabled={ok || a.busy} onClick={() => a.act(async () => { await api('/ideas', { title: `Inspired by: ${title}`.slice(0, 200) }); set(true) })}>{ok ? 'Saved' : a.error ? 'Try again' : 'Save idea'}</button> }
function Rivals({ me }: { me: Me }) {
  const l = useLoad<{ items: any[] }>('/competitors'), [ch, setCh] = useState(''), a = useAct()
  return <div className="stack gap2">
    <form className="row" onSubmit={e => { e.preventDefault(); a.act(async () => { await api('/competitors', { channel: ch }); setCh(''); await l.reload() }) }}><input style={{ width: 'auto' }} className="grow" aria-label="Channel handle or link" placeholder="@handle or YouTube link" value={ch} onChange={e => setCh(e.target.value)} required /><button className="btn" disabled={a.busy}>{a.busy ? 'Adding…' : 'Follow channel'}</button></form>
    <Err e={a.error || l.error} />{!l.data && !l.error && <Loading />}
    {l.data?.items.length === 0 && <p>Follow a few channels in your niche to compare their latest uploads.</p>}
    {l.data?.items.map(r => <section key={r.id} className="stack"><div className="row between"><div><h2>{r.channel?.title ?? 'Channel unavailable'}</h2>{r.channel && <p className="hint">{short(r.channel.subscribers)} subscribers, {short(r.channel.videos)} videos</p>}</div><button className="link red" onClick={() => a.act(async () => { await api(`/competitors/${r.id}`, undefined, 'DELETE'); await l.reload() })}>Unfollow</button></div>
      {r.error ? <Err e={r.error} /> : <Videos items={[...r.videos].sort((x: Vid, y: Vid) => (y.timesUsual ?? y.views) - (x.timesUsual ?? x.views)).slice(0, 5)} demo={me.demo} />}</section>)}
  </div>
}
function TitleCheck({ ai }: { ai: boolean }) {
  const [title, setTitle] = useState(''), [phrase, setPhrase] = useState(''), [r, setR] = useState<{ score: number; checks: { ok: boolean; label: string }[] } | null>(null), a = useAct()
  return <div className="two"><form className="stack" onSubmit={e => { e.preventDefault(); a.act(async () => setR(await api('/research/title-score', { title, phrase }))) }}>
    <label className="f">Title<input value={title} onChange={e => setTitle(e.target.value)} maxLength={200} required /></label><label className="f">Main phrase, optional<input value={phrase} onChange={e => setPhrase(e.target.value)} maxLength={100} /></label>
    <div><button className="btn" disabled={a.busy}>Check title</button></div><Err e={a.error} /></form>
    {r ? <section className="panel stack"><h2>{r.score} out of 100</h2><ul className="list">{r.checks.map(c => <li key={c.label}><span>{c.label}</span><span className={`status ${c.ok ? 'done' : 'failed'}`}>{c.ok ? 'Good' : 'Fix'}</span></li>)}</ul><p className="hint">This is a writing checklist, not a prediction of views.</p>{ai && <div className="row"><button className="link" onClick={() => go('/create')}>Write new titles with AI</button></div>}</section> : <p className="hint">Checking titles is free.</p>}</div>
}
