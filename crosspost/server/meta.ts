import { openAsBlob } from 'node:fs'
import { setTimeout as wait } from 'node:timers/promises'
import { config } from './config.ts'
import type { Row } from './db.ts'
import { AppError, decrypt, fetchJson } from './core.ts'

const G = `https://graph.facebook.com/${config.meta.version}`
const call = (path: string, token: string, body?: Record<string, string>) =>
  fetchJson(`${G}/${path}`, { method: body ? 'POST' : 'GET', headers: { authorization: `Bearer ${token}`, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body && JSON.stringify(body) }, 'Meta')
const sendFile = async (url: string, token: string, p: Row) => fetchJson(url, {
  method: 'POST', headers: { authorization: `OAuth ${token}`, offset: '0', file_size: String(p.file_size) },
  body: await openAsBlob(p.file_path), signal: AbortSignal.timeout(60 * 60_000),
}, 'Meta')

export async function accountsFromCode(code: string) {
  const redirect_uri = `${config.appUrl}/auth/meta/callback`
  const app = { client_id: config.meta.id, client_secret: config.meta.secret }
  const short = await fetchJson(`${G}/oauth/access_token?${new URLSearchParams({ ...app, redirect_uri, code })}`, {}, 'Meta')
  const long = await fetchJson(`${G}/oauth/access_token?${new URLSearchParams({ ...app, grant_type: 'fb_exchange_token', fb_exchange_token: short.access_token })}`, {}, 'Meta')
  const pages = await call('me/accounts?limit=100&fields=id,name,access_token,instagram_business_account{id,username}', long.access_token)
  return (pages.data ?? []).flatMap((p: any) => [
    { platform: 'facebook', id: p.id, name: p.name, token: p.access_token },
    ...(p.instagram_business_account ? [{ platform: 'instagram', id: p.instagram_business_account.id, name: '@' + p.instagram_business_account.username, token: p.access_token }] : []),
  ]) as { platform: string; id: string; name: string; token: string }[]
}
export const caption = (p: Row) => [p.title, p.description, (p.tags as string[]).map(t => '#' + t.replace(/[^\p{L}\p{N}\p{M}_]/gu, '')).filter(t => t.length > 1).join(' ')].filter(Boolean).join('\n\n').slice(0, 2200)

export async function publishFacebook(c: Row, p: Row) {
  const t = decrypt(c.token_enc)
  const s = await call(`${c.external_id}/video_reels`, t, { upload_phase: 'start' })
  await sendFile(s.upload_url ?? `https://rupload.facebook.com/video-upload/${config.meta.version}/${s.video_id}`, t, p)
  await call(`${c.external_id}/video_reels`, t, { upload_phase: 'finish', video_id: s.video_id, video_state: 'PUBLISHED', title: p.title, description: caption(p) })
  return { id: s.video_id as string, url: `https://www.facebook.com/reel/${s.video_id}`, note: 'Facebook accepted the reel and may take a few minutes to show it.' }
}
export async function publishInstagram(c: Row, p: Row) {
  const t = decrypt(c.token_enc)
  const box = await call(`${c.external_id}/media`, t, { media_type: 'REELS', upload_type: 'resumable', caption: caption(p) })
  await sendFile(box.uri ?? `https://rupload.facebook.com/ig-api-upload/${config.meta.version}/${box.id}`, t, p)
  for (let i = 0; ; i++) {
    const s = await call(`${box.id}?fields=status_code,status`, t)
    if (s.status_code === 'FINISHED') break
    if (s.status_code === 'ERROR' || s.status_code === 'EXPIRED') throw new AppError(502, 'upstream', `Instagram couldn’t process the video: ${s.status ?? s.status_code}`)
    if (i >= 60) throw new AppError(504, 'upstream', 'Instagram took over 10 minutes to process the video. Nothing was posted.')
    await wait(10_000)
  }
  const done = await call(`${c.external_id}/media_publish`, t, { creation_id: box.id })
  let url = 'https://www.instagram.com/'
  try { url = (await call(`${done.id}?fields=permalink`, t)).permalink ?? url } catch { /* It is posted; only the link is missing. */ }
  return { id: done.id as string, url, note: undefined }
}
