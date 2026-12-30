import { openAsBlob } from 'node:fs'
import { config } from './config.ts'
import { q, cached, type Row } from './db.ts'
import { AppError, decrypt, encrypt, fetchJson, median, spendQuota } from './core.ts'
import * as demo from './demo.ts'

export type Video = { id: string; title: string; channelId: string; channelTitle: string; publishedAt: string; views: number; likes: number; comments: number; seconds: number; thumb: string; subscribers?: number | null; timesUsual?: number | null }
export type Channel = { id: string; title: string; handle: string; thumb: string; subscribers: number | null; views: number; videos: number; uploads: string }

const API = 'https://www.googleapis.com/youtube/v3'
const get = async (path: string, params: Record<string, string>, bearer?: string, bucket: 'search' | 'general' = 'general') => {
  if (!bearer && !config.youtubeKey) throw new AppError(409, 'connect', 'Connect your YouTube channel to use this.')
  await spendQuota(bucket)
  const u = new URLSearchParams(params); if (!bearer) u.set('key', config.youtubeKey)
  return fetchJson(`${API}/${path}?${u}`, bearer ? { headers: { authorization: `Bearer ${bearer}` } } : {}, 'YouTube')
}
export const isoSeconds = (s = '') => { const m = /P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(s) ?? []; return +(m[1] ?? 0) * 86400 + +(m[2] ?? 0) * 3600 + +(m[3] ?? 0) * 60 + +(m[4] ?? 0) }
const toVideo = (v: any): Video => ({
  id: v.id, title: v.snippet.title, channelId: v.snippet.channelId, channelTitle: v.snippet.channelTitle, publishedAt: v.snippet.publishedAt,
  views: +(v.statistics?.viewCount ?? 0), likes: +(v.statistics?.likeCount ?? 0), comments: +(v.statistics?.commentCount ?? 0),
  seconds: isoSeconds(v.contentDetails?.duration), thumb: v.snippet.thumbnails?.medium?.url ?? '',
})
const toChannel = (c: any): Channel => ({
  id: c.id, title: c.snippet.title, handle: c.snippet.customUrl ?? '', thumb: c.snippet.thumbnails?.default?.url ?? '',
  subscribers: c.statistics?.hiddenSubscriberCount ? null : +(c.statistics?.subscriberCount ?? 0), views: +(c.statistics?.viewCount ?? 0), videos: +(c.statistics?.videoCount ?? 0),
  uploads: c.contentDetails?.relatedPlaylists?.uploads ?? '',
})
const videosByIds = async (ids: string[], bearer?: string): Promise<Video[]> => ids.length ? ((await get('videos', { part: 'snippet,statistics,contentDetails', id: ids.join(',') }, bearer)).items ?? []).map(toVideo) : []

/** Adds "times usual views": a video's views divided by the median of that channel's recent uploads. Our figure, not YouTube's. */
export function addTimesUsual(videos: Video[]): Video[] {
  if (!config.derived || videos.length < 5) return videos.map(v => ({ ...v, timesUsual: null }))
  const mid = median(videos.map(v => v.views))
  return videos.map(v => ({ ...v, timesUsual: mid ? Math.round(v.views / mid * 10) / 10 : null }))
}

export async function search(term: string, days: number, region: string, bearer?: string): Promise<{ videos: Video[]; cached: boolean }> {
  if (config.demo) return { videos: demo.search(term), cached: false }
  const r = await cached(`search:${region}:${days}:${term.toLowerCase()}`, 24 * 60, async () => {
    const p: Record<string, string> = { part: 'snippet', type: 'video', q: term, maxResults: '25', regionCode: region, order: 'viewCount' }
    if (days) p.publishedAfter = new Date(Date.now() - days * 864e5).toISOString()
    const s = await get('search', p, bearer, 'search')
    const videos = await videosByIds((s.items ?? []).map((i: any) => i.id.videoId).filter(Boolean), bearer)
    const ids = [...new Set(videos.map(v => v.channelId))]
    const ch = ids.length ? await get('channels', { part: 'statistics', id: ids.join(',') }, bearer) : { items: [] }
    const subs = new Map<string, number | null>((ch.items ?? []).map((c: any) => [c.id, c.statistics.hiddenSubscriberCount ? null : +c.statistics.subscriberCount]))
    return videos.map(v => ({ ...v, subscribers: subs.get(v.channelId) ?? null }))
  })
  return { videos: r.value, cached: r.hit }
}
export async function searchIsCached(term: string, days: number, region: string) {
  return (await q('select 1 from cache where key=$1 and expires_at>now()', [`search:${region}:${days}:${term.toLowerCase()}`])).length > 0
}
/** Accepts a channel ID, @handle, or channel URL. */
export async function findChannel(input: string, bearer?: string): Promise<Channel> {
  const s = input.trim()
  const id = /(?:channel\/)?(UC[\w-]{22})/.exec(s)?.[1]
  const handle = /@([^\s/?#]+)/.exec(s)?.[1] ?? (id ? undefined : /^[^\s/]+$/.test(s) ? s : undefined)
  if (!id && !handle) throw new AppError(400, 'channel', 'Enter a channel’s @handle or its YouTube link.')
  if (config.demo) return demo.channel(id ?? handle!)
  return (await cached(`channel:${id ?? '@' + handle!.toLowerCase()}`, 12 * 60, async () => {
    const r = await get('channels', { part: 'snippet,statistics,contentDetails', ...(id ? { id } : { forHandle: handle! }) }, bearer)
    if (!r.items?.length) throw new AppError(404, 'channel', `No YouTube channel found for “${s}”. Check the handle.`)
    return toChannel(r.items[0])
  })).value
}
export async function recentVideos(channel: Channel, bearer?: string): Promise<Video[]> {
  if (config.demo) return addTimesUsual(demo.videos(channel))
  const { value } = await cached(`recent:${channel.id}`, 6 * 60, async () => {
    const r = await get('playlistItems', { part: 'contentDetails', playlistId: channel.uploads, maxResults: '30' }, bearer)
    return videosByIds((r.items ?? []).map((i: any) => i.contentDetails.videoId), bearer)
  })
  return addTimesUsual(value)
}

export async function accessToken(c: Row): Promise<string> {
  if (c.token_expires_at && new Date(c.token_expires_at).getTime() > Date.now() + 120_000) return decrypt(c.token_enc)
  if (!c.refresh_enc) throw new AppError(409, 'reconnect', `Reconnect ${c.name} in Settings.`)
  try {
    const r = await fetchJson('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ client_id: config.google.id, client_secret: config.google.secret, refresh_token: decrypt(c.refresh_enc), grant_type: 'refresh_token' }) }, 'Google')
    await q(`update connections set token_enc=$2, token_expires_at=now()+make_interval(secs=>$3), status='ok' where id=$1`, [c.id, encrypt(r.access_token), r.expires_in])
    return r.access_token
  } catch (e) {
    if (e instanceof AppError && /invalid_grant|expired|revoked/i.test(e.message)) {
      await q(`update connections set status='reconnect' where id=$1`, [c.id])
      throw new AppError(409, 'reconnect', `Google access for ${c.name} has ended. Reconnect it in Settings.`)
    }
    throw e
  }
}
export const myChannel = async (bearer: string): Promise<Channel> => {
  const r = await get('channels', { part: 'snippet,statistics,contentDetails', mine: 'true' }, bearer)
  if (!r.items?.length) throw new AppError(400, 'channel', 'That Google account has no YouTube channel. Choose the account that owns your channel.')
  return toChannel(r.items[0])
}

export type Overview = { channel: Channel; days: { day: string; views: number; minutes: number; subs: number }[]; videos: Video[]; bestTimes: { weekday: number; hour: number; medianViews: number; uploads: number }[]; audit: { level: 'good' | 'fix'; title: string; detail: string }[] }

export async function overview(c: Row, tz: string): Promise<Overview> {
  if (config.demo) return finish(demo.channel('demo'), demo.days(), addTimesUsual(demo.videos(demo.channel('demo'))), tz)
  const { value } = await cached(`overview:${c.id}`, 3 * 60, async () => {
    const t = await accessToken(c), channel = await myChannel(t)
    const p = new URLSearchParams({ ids: 'channel==MINE', startDate: new Date(Date.now() - 56 * 864e5).toISOString().slice(0, 10), endDate: new Date().toISOString().slice(0, 10), metrics: 'views,estimatedMinutesWatched,subscribersGained,subscribersLost', dimensions: 'day', sort: 'day' })
    const r = await fetchJson(`https://youtubeanalytics.googleapis.com/v2/reports?${p}`, { headers: { authorization: `Bearer ${t}` } }, 'YouTube Analytics')
    const days = (r.rows ?? []).map((x: any[]) => ({ day: x[0], views: x[1], minutes: x[2], subs: x[3] - x[4] }))
    const list = await get('playlistItems', { part: 'contentDetails', playlistId: channel.uploads, maxResults: '50' }, t)
    return { channel, days, videos: await videosByIds((list.items ?? []).map((i: any) => i.contentDetails.videoId), t) }
  })
  return finish(value.channel, value.days, addTimesUsual(value.videos), tz)
}
function finish(channel: Channel, days: Overview['days'], videos: Video[], tz: string): Overview {
  const slots = new Map<string, number[]>()
  const fmt = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', hour: 'numeric', hourCycle: 'h23' })
  const wd = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  for (const v of videos) {
    const p = fmt.formatToParts(new Date(v.publishedAt))
    const k = `${wd.indexOf(p.find(x => x.type === 'weekday')!.value)}:${Math.floor(+p.find(x => x.type === 'hour')!.value / 3) * 3}`
    slots.set(k, [...(slots.get(k) ?? []), v.views])
  }
  const bestTimes = config.derived ? [...slots].map(([k, n]) => ({ weekday: +k.split(':')[0]!, hour: +k.split(':')[1]!, medianViews: Math.round(median(n)), uploads: n.length })) : []
  return { channel, days, videos, bestTimes, audit: audit(videos) }
}
export function audit(videos: Video[], now = Date.now()): Overview['audit'] {
  const out: Overview['audit'] = []
  if (!videos.length) return [{ level: 'fix', title: 'Publish your first video', detail: 'There are no public uploads to review yet.' }]
  const recent = videos.filter(v => now - Date.parse(v.publishedAt) < 28 * 864e5).length
  out.push(recent >= 4 ? { level: 'good', title: 'You publish regularly', detail: `${recent} uploads in the last 28 days.` } : { level: 'fix', title: 'Publish more often', detail: `${recent} uploads in the last 28 days. Aim for at least one a week.` })
  const long = videos.filter(v => v.title.length > 70).length
  out.push(long > videos.length * .25 ? { level: 'fix', title: 'Shorten your titles', detail: `${long} of ${videos.length} titles are over 70 characters, so phones cut them off.` } : { level: 'good', title: 'Titles fit on phones', detail: `${videos.length - long} of ${videos.length} titles are 70 characters or fewer.` })
  const quiet = videos.filter(v => v.comments === 0).length
  out.push(quiet > videos.length * .5 ? { level: 'fix', title: 'Ask viewers a question', detail: `${quiet} of ${videos.length} videos have no comments.` } : { level: 'good', title: 'Viewers are commenting', detail: `${videos.length - quiet} of ${videos.length} videos have comments.` })
  return out
}

export type Comment = { id: string; author: string; text: string; videoId: string; at: string; likes: number; replies: number }
export async function comments(c: Row): Promise<Comment[]> {
  if (config.demo) return demo.comments()
  return (await cached(`comments:${c.id}`, 10, async () => {
    const r = await get('commentThreads', { part: 'snippet', allThreadsRelatedToChannelId: c.external_id, maxResults: '50', order: 'time', textFormat: 'plainText' }, await accessToken(c))
    return (r.items ?? []).map((i: any) => { const s = i.snippet.topLevelComment.snippet; return { id: i.snippet.topLevelComment.id, author: s.authorDisplayName, text: s.textDisplay, videoId: i.snippet.videoId, at: s.publishedAt, likes: s.likeCount, replies: i.snippet.totalReplyCount } })
  })).value
}
export async function reply(c: Row, parentId: string, text: string) {
  if (config.demo) return
  const t = await accessToken(c); await spendQuota('general', 50)
  await fetchJson(`${API}/comments?part=snippet`, { method: 'POST', headers: { authorization: `Bearer ${t}`, 'content-type': 'application/json' }, body: JSON.stringify({ snippet: { parentId, textOriginal: text } }) }, 'YouTube')
  await q('delete from cache where key=$1', [`comments:${c.id}`])
}
export async function getMetadata(c: Row, id: string) {
  if (config.demo) { const v = demo.videos(demo.channel('demo')).find(x => x.id === id); if (!v) throw new AppError(404, 'video', 'Video not found.'); return { title: v.title, description: 'Sample description for this demo video.', tags: ['demo', 'ai news'], categoryId: '28', defaultLanguage: undefined } }
  const r = await get('videos', { part: 'snippet', id }, await accessToken(c))
  const s = r.items?.[0]?.snippet
  if (!s || s.channelId !== c.external_id) throw new AppError(404, 'video', 'That video isn’t on your connected channel.')
  return { title: s.title, description: s.description, tags: s.tags ?? [], categoryId: s.categoryId, defaultLanguage: s.defaultLanguage }
}
export async function updateMetadata(c: Row, id: string, m: { title: string; description: string; tags: string[] }) {
  const now = await getMetadata(c, id)
  if (config.demo) return
  const t = await accessToken(c); await spendQuota('general', 50)
  await fetchJson(`${API}/videos?part=snippet`, { method: 'PUT', headers: { authorization: `Bearer ${t}`, 'content-type': 'application/json' }, body: JSON.stringify({ id, snippet: { ...now, ...m } }) }, 'YouTube')
  await q('delete from cache where key=$1', [`overview:${c.id}`])
}

export async function upload(c: Row, p: Row): Promise<{ id: string; url: string; note?: string }> {
  const t = await accessToken(c); await spendQuota('uploads')
  const start = await fetch('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', {
    method: 'POST', signal: AbortSignal.timeout(30_000),
    headers: { authorization: `Bearer ${t}`, 'content-type': 'application/json', 'x-upload-content-type': p.file_type, 'x-upload-content-length': String(p.file_size) },
    body: JSON.stringify({ snippet: { title: p.title, description: p.description, tags: p.tags, categoryId: '22' }, status: { privacyStatus: p.visibility, selfDeclaredMadeForKids: p.made_for_kids, containsSyntheticMedia: p.contains_synthetic } }),
  })
  const loc = start.headers.get('location')
  if (!start.ok || !loc) throw new AppError(502, 'upstream', `YouTube refused the upload: ${(await start.text()).replace(/\s+/g, ' ').slice(0, 250)}`)
  const done = await fetchJson(loc, { method: 'PUT', headers: { 'content-type': p.file_type }, body: await openAsBlob(p.file_path), signal: AbortSignal.timeout(60 * 60_000) }, 'YouTube')
  let note = done.status?.privacyStatus && done.status.privacyStatus !== p.visibility ? `YouTube set this video to ${done.status.privacyStatus}.` : undefined
  if (p.thumb_path) {
    try {
      await spendQuota('general', 50)
      await fetchJson(`https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${done.id}`, { method: 'POST', headers: { authorization: `Bearer ${t}`, 'content-type': p.thumb_type }, body: await openAsBlob(p.thumb_path) }, 'YouTube')
    } catch (e) { note = `${note ? note + ' ' : ''}The video is up, but its thumbnail wasn’t set: ${(e as Error).message}` }
  }
  return { id: done.id, url: `https://www.youtube.com/watch?v=${done.id}`, note }
}
