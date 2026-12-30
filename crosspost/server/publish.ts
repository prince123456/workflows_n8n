import { rm } from 'node:fs/promises'
import { config } from './config.ts'
import { q, type Row } from './db.ts'
import { AppError } from './core.ts'
import * as yt from './youtube.ts'
import { publishFacebook, publishInstagram } from './meta.ts'

const adapters: Record<string, (c: Row, p: Row) => Promise<{ id: string; url: string; note?: string }>> = { youtube: yt.upload, facebook: publishFacebook, instagram: publishInstagram }

/** Publishes one waiting target. Each platform succeeds or fails on its own. */
export async function publishNext(): Promise<boolean> {
  const [t] = await q(`update post_targets set status='publishing', started_at=now(), error=null where id=(
    select t.id from post_targets t join posts p on p.id=t.post_id
    where t.status='waiting' and p.state='queued' and (p.publish_at is null or p.publish_at<=now())
    order by p.publish_at nulls first, p.created_at limit 1 for update of t skip locked) and status='waiting' returning *`)
  if (!t) return false
  const [p] = await q('select * from posts where id=$1', [t.post_id])
  const [c] = await q('select * from connections where id=$1', [t.connection_id])
  try {
    if (!c) throw new AppError(409, 'reconnect', 'This account was disconnected before the post went out.')
    const r = config.demo ? { id: 'demo', url: '', note: 'Demo mode: nothing was really posted.' } : await adapters[t.platform]!(c, p!)
    await q(`update post_targets set status='done', external_id=$2, url=$3, error=$4, finished_at=now() where id=$1`, [t.id, r.id, r.url, r.note ?? null])
  } catch (e) {
    const known = e instanceof AppError
    if (!known) console.error('publish failed', t.id, e)
    // A lost connection mid-upload may still have posted, so the person checks before retrying.
    const unsure = !known || /didn’t respond/.test(e.message)
    await q(`update post_targets set status=$2, error=$3, finished_at=now() where id=$1`, [t.id, unsure ? 'check' : 'failed', unsure ? 'The connection dropped during posting. Check the account before you retry, so you don’t post twice.' : (e as Error).message])
  }
  return true
}
export async function housekeeping() {
  // After a crash, never repost automatically: the platform may already have the video.
  await q(`update post_targets set status='check', error='The server restarted during posting. Check the account before you retry.', finished_at=now() where status='publishing' and started_at<now()-interval '2 hours'`)
  await q('delete from cache where expires_at<now()')
  await q('delete from sessions where expires_at<now()')
  await q('delete from oauth_states where expires_at<now()')
  await q('delete from oauth_codes where expires_at<now()')
  await q('delete from oauth_tokens where expires_at<now()')
  await q(`delete from oauth_clients c where created_at<now()-interval '1 day' and not exists(select 1 from oauth_tokens t where t.client_id=c.id)`)
  await q(`delete from quota where day<to_char(now()-interval '30 days','YYYY-MM-DD')`)
  {
    // Outside demo mode, leftover sample accounts go straight away.
    const gone = `(select id from users where google_sub like 'demo:%' and created_at<now()-interval '${config.demo ? '1 day' : '0 seconds'}')`
    for (const f of [...await q(`select path from uploads where user_id in ${gone}`), ...await q(`select file_path path from posts where user_id in ${gone}`), ...await q(`select thumb_path path from posts where thumb_path is not null and user_id in ${gone}`)]) await rm(f.path, { force: true })
    await q(`delete from users where id in ${gone}`)
  }
  for (const u of await q(`delete from uploads where created_at<now()-interval '1 day' returning path`)) await rm(u.path, { force: true })
  const old = await q(`update posts p set state='archived' where state='queued' and not exists(select 1 from post_targets t where t.post_id=p.id and (t.status<>'done' or t.finished_at>now()-interval '7 days')) returning file_path, thumb_path`)
  for (const p of old) for (const f of [p.file_path, p.thumb_path]) if (f) await rm(f, { force: true })
}
export function startWorker() {
  // Three posts at a time, so one slow platform doesn't hold up everyone else.
  let busy = 0
  const tick = async () => { if (busy >= 3) return; busy++; try { while (await publishNext()); } catch (e) { console.error('worker', e) } finally { busy-- } }
  const clean = () => housekeeping().catch(e => console.error('housekeeping', e))
  clean()
  const a = setInterval(tick, 3000), b = setInterval(clean, 10 * 60_000)
  return () => { clearInterval(a); clearInterval(b) }
}
