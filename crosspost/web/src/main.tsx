import { useCallback, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/anek-latin/standard.css'
import '@fontsource-variable/anek-gujarati'
import '@fontsource-variable/anek-devanagari'
import './style.css'
import { api, ApiError, day, Err, go, Head, Loading, Logo, num, useAct, useLoad, Videos } from './lib'
import { Research } from './research'
import { Analytics, Chart, Comments, Figures, overviewPath, type Over } from './channel'
import { Publish } from './publish'
import { Create, Ideas } from './create'
import { Settings } from './settings'

export type Me = { email: string; name: string; plan: string; credits: number; creditsResetAt: string; cancelling: boolean; connections: { id: string; platform: string; name: string; status: string }[]; plans: { id: string; name: string; inr: number; credits: number; competitors: number; accounts: number; maxUploadMb: number }[]; costs: Record<string, number>; demo: boolean; derived: boolean; setup: { ai: boolean; meta: boolean; payments: boolean } }
const pages: [string, string][] = [['/', 'Today'], ['/research', 'Research'], ['/ideas', 'Ideas'], ['/create', 'Create'], ['/publish', 'Publish'], ['/analytics', 'Analytics'], ['/comments', 'Comments'], ['/settings', 'Settings']]

function App() {
  const [me, setMe] = useState<Me | null | undefined>(undefined), [err, setErr] = useState(''), [path, setPath] = useState(location.hash.slice(1) || '/'), [note, setNote] = useState(() => new URLSearchParams(location.search).get('notice') ?? '')
  const refresh = useCallback(async () => { try { setMe(await api<Me>('/me')) } catch (e) { (e as ApiError).code === 'signin' ? setMe(null) : setErr((e as Error).message) } }, [])
  useEffect(() => { document.querySelector('.side [aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' }) }, [path, !!me])
  useEffect(() => { refresh(); if (note) history.replaceState(null, '', '/' + location.hash); const f = () => { setPath(location.hash.slice(1) || '/'); scrollTo(0, 0) }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  if (err) return <main><Err e={err} /></main>
  if (me === undefined) return <main><Loading /></main>
  if (!me) return <Landing done={refresh} />
  const plan = me.plans.find(p => p.id === me.plan)!, r = () => { refresh() }
  return <>{me.demo && <div className="demo">Demo with sample data. Nothing is posted, and this account is deleted after a day.</div>}<div className={me.demo ? 'app has-demo' : 'app'}><aside className="side"><Logo /><nav aria-label="Main">{pages.map(([p, n]) => <a key={p} href={`#${p}`} aria-current={p === path ? 'page' : undefined}>{n}</a>)}</nav><div className="meter">{num(me.credits)} credits left<div className="bar"><i style={{ width: `${Math.min(100, me.credits / plan.credits * 100)}%` }} /></div>Refills {day(me.creditsResetAt)}</div></aside>
    <main>{note && <p className="notice" role="status" style={{ marginBottom: '1.2rem' }}>{note} <button className="link" onClick={() => setNote('')}>Dismiss</button></p>}
      {path === '/research' ? <Research me={me} refresh={r} /> : path === '/ideas' ? <Ideas /> : path === '/create' ? <Create me={me} refresh={r} /> : path === '/publish' ? <Publish me={me} /> : path === '/analytics' ? <Analytics me={me} /> : path === '/comments' ? <Comments me={me} refresh={r} /> : path === '/settings' ? <Settings me={me} refresh={refresh} /> : <Today me={me} />}</main></div></>
}
function Today({ me }: { me: Me }) {
  const o = useLoad<Over>(overviewPath), ideas = useLoad<{ items: any[] }>('/ideas'), next = ideas.data?.items.filter(i => i.due).slice(0, 4) ?? [], fix = o.data?.audit.find(a => a.level === 'fix')
  return <><Head title="Today" side={<button className="btn gold" onClick={() => go('/publish')}>Publish a video</button>}>{o.data?.channel.title}</Head><Err e={o.error} />{!o.data && !o.error && <Loading />}
    {o.data && <div className="stack gap2"><Figures days={o.data.days} /><Chart days={o.data.days} /><div className="two"><section className="stack"><h2>Your strongest recent videos</h2><Videos items={[...o.data.videos].sort((a, b) => b.views - a.views).slice(0, 4)} demo={me.demo} /></section>
      <div className="stack gap2">{fix && <section className="panel stack" style={{ gap: '.4rem' }}><h2>{fix.title}</h2><p>{fix.detail}</p><a href="#/analytics">See the full channel check</a></section>}<section className="stack" style={{ gap: '.4rem' }}><h2>Coming up</h2>{next.length ? <ul className="list">{next.map(i => <li key={i.id}><a href="#/ideas">{i.title}</a><span className="hint">{day(i.due)}</span></li>)}</ul> : <p className="hint">Give an idea a date and it shows up here.</p>}</section></div></div></div>}</>
}
function Landing({ done }: { done: () => void }) {
  const p = useLoad<{ demo: boolean; google: boolean }>('/public'), a = useAct()
  return <div className="land"><header><Logo /></header><div className="mid"><div><h1>One video in. Every channel out.</h1><p>Find a topic worth filming, write it in your language, then post to YouTube, Instagram and Facebook with one upload.</p>
    {p.data?.demo ? <button className="btn gold" disabled={a.busy} onClick={() => a.act(async () => { const r = await fetch('/auth/demo', { method: 'POST' }); if (!r.ok) throw new Error('The demo didn’t open. Try again.'); done() })}>Open the demo</button> : p.data && (p.data.google ? <><a className="btn gold" href="/auth/google">Continue with Google</a><p style={{ fontSize: '1rem', marginTop: '1rem' }}>One sign-in connects your YouTube channel too.</p></> : <p><strong>Opening soon.</strong></p>)}<Err e={a.error || p.error} /></div>
    <svg className="fan" viewBox="0 0 560 420" role="img" aria-label="One video going to YouTube, Instagram and Facebook">{[70, 210, 350].map(y => <path key={y} className="l" d={`M150 210C270 210 240 ${y} 350 ${y}`} fill="none" stroke="#f4b223" strokeWidth="7" strokeLinecap="round" />)}<rect x="20" y="105" width="130" height="210" rx="14" fill="#fff" /><path d="M68 185v50l42-25z" fill="#0e4d45" />{[['YouTube', 70], ['Instagram', 210], ['Facebook', 350]].map(([n, y]) => <g key={n}><rect x="350" y={+y! - 36} width="195" height="72" rx="10" fill="#18625a" /><text x="374" y={+y! + 9} fontSize="26" fontWeight="650" fill="#fff">{n}</text></g>)}</svg></div>
    <footer><span><a href="/privacy">Privacy</a><a href="/terms">Terms</a></span></footer></div>
}
createRoot(document.getElementById('root')!).render(<App />)
