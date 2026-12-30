import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js'
import { z } from 'zod'
import { q, type Row } from './db.ts'
import { AppError } from './core.ts'
import { costs } from './config.ts'
import * as yt from './youtube.ts'
import { scoreTitle, type Task } from './ai.ts'
import { channelOf, languages, listPosts, publicAccess, publishDraft, runAi, runSearch } from './app.ts'

/** Stateless: every request builds a server bound to the key's owner, so tools can only reach that person's data. */
export async function handleMcp(req: Request, user: Row): Promise<Response> {
  const s = new McpServer({ name: 'crosspost', version: '0.1.0' })
  const run = (fn: () => Promise<unknown>) => fn().then(
    v => ({ content: [{ type: 'text' as const, text: JSON.stringify(v) }] }),
    e => { if (!(e instanceof AppError)) console.error('mcp', e); return { isError: true, content: [{ type: 'text' as const, text: e instanceof AppError ? e.message : 'Something broke on our side. Try again.' }] } })
  const read = { readOnlyHint: true, openWorldHint: true }

  s.registerTool('search_videos', { description: `Find top YouTube videos for a phrase. Costs ${costs.search} credits, or nothing if searched today.`, inputSchema: { phrase: z.string(), days: z.union([z.literal(7), z.literal(30), z.literal(90), z.literal(365)]).default(30), region: z.string().length(2).default('IN') }, annotations: read }, a => run(() => runSearch(user, a.phrase, a.days, a.region.toUpperCase())))
  s.registerTool('inspect_channel', { description: 'Public stats and recent uploads of any YouTube channel, by @handle or link.', inputSchema: { channel: z.string() }, annotations: read }, a => run(async () => { const b = await publicAccess(user.id), channel = await yt.findChannel(a.channel, b); return { channel, videos: await yt.recentVideos(channel, b) } }))
  s.registerTool('my_channel', { description: 'Your connected channel: 8 weeks of analytics, recent videos and an audit.', inputSchema: {}, annotations: read }, () => run(async () => yt.overview(await channelOf(user.id), 'Asia/Kolkata')))
  s.registerTool('score_title', { description: 'Check a title against a fixed writing checklist. Not a prediction of views.', inputSchema: { title: z.string(), phrase: z.string().default('') }, annotations: { readOnlyHint: true } }, a => run(async () => scoreTitle(a.title, a.phrase)))
  s.registerTool('write', { description: 'Write titles, a description, ideas, a script, thumbnail concepts, a comment reply or search phrases. Uses 1 to 3 credits.', inputSchema: { task: z.enum(['titles', 'description', 'ideas', 'script', 'thumbnail', 'reply', 'keywords']), brief: z.string().min(2).max(6000), language: z.enum(languages).default('English') } }, a => run(() => runAi(user, a.task as Task, a.brief, a.language)))
  s.registerTool('save_idea', { description: 'Save a video idea to the idea board.', inputSchema: { title: z.string().min(1).max(200), notes: z.string().max(10000).default('') } }, a => run(async () => (await q('insert into ideas(user_id,title,notes) values($1,$2,$3) returning id,title', [user.id, a.title, a.notes]))[0]))
  s.registerTool('list_posts', { description: 'Drafts, scheduled posts and recent posts, with the result on each platform.', inputSchema: {}, annotations: { readOnlyHint: true } }, () => run(() => listPosts(user.id)))
  s.registerTool('publish_post', { description: 'Publish a draft or scheduled post now to every account chosen for it. This goes public and can’t be undone here. Ask the person first.', inputSchema: { post_id: z.string() }, annotations: { destructiveHint: true, openWorldHint: true } }, a => run(async () => { await publishDraft(user.id, a.post_id); return { status: 'publishing', next: 'Call list_posts to see the result on each platform.' } }))

  const t = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true })
  await s.connect(t)
  return t.handleRequest(req)
}
