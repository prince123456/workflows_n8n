import { useCallback, useEffect, useState, type ReactNode } from 'react'

export class ApiError extends Error { code: string; constructor(code: string, m: string) { super(m); this.code = code } }
export async function api<T = any>(path: string, body?: unknown, method = body === undefined ? 'GET' : 'POST'): Promise<T> {
  let r: Response
  try { r = await fetch('/api' + path, { method, headers: body === undefined ? {} : { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) }) } catch { throw new ApiError('offline', 'You’re offline or the server isn’t responding.') }
  const d = await r.json().catch(() => ({}))
  if (!r.ok) throw new ApiError(d.error?.code ?? 'server', d.error?.message ?? 'Something broke. Try again.')
  return d
}
export function upload(file: Blob, onProgress: (n: number) => void): Promise<{ id: string }> {
  return new Promise((ok, no) => {
    const x = new XMLHttpRequest(); x.open('PUT', '/api/uploads')
    x.upload.onprogress = e => e.lengthComputable && onProgress(Math.round(e.loaded / e.total * 100))
    x.onerror = () => no(new ApiError('offline', 'The upload was interrupted. Choose the file again.'))
    x.onload = () => { let d: any = {}; try { d = JSON.parse(x.responseText) } catch { /* handled below */ } x.status < 300 ? ok(d) : no(new ApiError(d.error?.code ?? 'server', d.error?.message ?? 'The upload failed. Try again.')) }
    x.send(file)
  })
}
export function useLoad<T = any>(path: string | null) {
  const [data, set] = useState<T | null>(null), [error, fail] = useState<ApiError | null>(null)
  const reload = useCallback(async () => { if (!path) return; try { set(await api<T>(path)); fail(null) } catch (e) { fail(e as ApiError) } }, [path])
  useEffect(() => { set(null); fail(null); reload() }, [reload])
  return { data, error, reload, set }
}
/** Runs a button's action, showing its progress and its error. */
export function useAct() {
  const [busy, setBusy] = useState(false), [error, setError] = useState('')
  const act = async (fn: () => Promise<unknown>) => { setBusy(true); setError(''); try { await fn(); return true } catch (e) { setError((e as Error).message); return false } finally { setBusy(false) } }
  return { busy, error, act }
}
const nf = new Intl.NumberFormat('en-IN'), cf = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 })
export const num = (n: number) => nf.format(n), short = (n?: number | null) => n == null ? 'Hidden' : cf.format(n)
export const day = (s: string) => new Date(s).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
export const when = (s: string) => new Date(s).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
export const dur = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
export const go = (h: string) => { location.hash = h }
export const Err = ({ e }: { e?: string | ApiError | null }) => e ? <div className="error" role="alert">{typeof e === 'string' ? e : e.message}{typeof e !== 'string' && ['connect', 'reconnect'].includes(e.code) && <> <a href="/auth/google?connect=youtube">Connect YouTube</a></>}</div> : null
export const Head = ({ title, children, side }: { title: string; children?: ReactNode; side?: ReactNode }) => <header className="head"><div><h1>{title}</h1>{children && <p>{children}</p>}</div>{side}</header>
export const Loading = () => <p className="hint" role="status">Loading…</p>
export function Tabs({ items, value, onChange }: { items: [string, string][]; value: string; onChange: (v: string) => void }) { return <div className="tabs" role="tablist">{items.map(([k, l]) => <button key={k} role="tab" aria-selected={k === value} onClick={() => onChange(k)}>{l}</button>)}</div> }
export function Copy({ text }: { text: string }) { const [ok, set] = useState(false); return <button className="link" onClick={async () => { try { await navigator.clipboard.writeText(text); set(true); setTimeout(() => set(false), 1500) } catch { /* The text stays selectable. */ } }}>{ok ? 'Copied' : 'Copy'}</button> }
export const platformName: Record<string, string> = { youtube: 'YouTube', instagram: 'Instagram Reels', facebook: 'Facebook Reels' }
export const Logo = () => <div className="brand"><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M6 16h7M13 16c6 0 5-9 13-9M13 16h13M13 16c6 0 5 9 13 9" fill="none" stroke="#f4b223" strokeWidth="3" strokeLinecap="round" /><circle cx="7" cy="16" r="3.6" fill="#fff" /></svg>Crosspost</div>
export type Vid = { id: string; title: string; channelTitle: string; publishedAt: string; views: number; likes: number; comments: number; seconds: number; thumb: string; subscribers?: number | null; timesUsual?: number | null }
export function Videos({ items, demo, channel, action }: { items: Vid[]; demo: boolean; channel?: boolean; action?: (v: Vid) => ReactNode }) {
  const usual = items.some(v => v.timesUsual != null), pics = items.some(v => v.thumb)
  return <div className="scroll"><table><thead><tr>{pics && <th><span className="hint">Video</span></th>}<th>Title</th>{channel && <th className="num">Subscribers</th>}<th className="num">Views</th>{usual && <th className="num">Vs usual*</th>}<th className="num">Comments</th><th className="num">Length</th>{action && <th />}</tr></thead><tbody>{items.map(v => <tr key={v.id}>
    {pics && <td>{v.thumb && <img src={v.thumb} alt="" loading="lazy" />}</td>}
    <td className="t">{demo ? v.title : <a href={`https://www.youtube.com/watch?v=${v.id}`} target="_blank" rel="noreferrer">{v.title}</a>}<span>{channel ? `${v.channelTitle}, ` : ''}{day(v.publishedAt)}</span></td>
    {channel && <td className="num">{short(v.subscribers)}</td>}<td className="num">{short(v.views)}</td>{usual && <td className="num">{v.timesUsual == null ? '' : <span className={v.timesUsual >= 2 ? 'hot' : ''}>{v.timesUsual}×</span>}</td>}<td className="num">{short(v.comments)}</td><td className="num">{dur(v.seconds)}</td>{action && <td className="num">{action(v)}</td>}
  </tr>)}</tbody></table>{usual && <p className="hint" style={{ marginTop: '.6rem' }}>*Our own estimate, not a YouTube figure: views divided by the median of the channel’s recent uploads.</p>}</div>
}
