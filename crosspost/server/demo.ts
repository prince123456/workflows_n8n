/** Invented sample data for DEMO_MODE. None of these channels, videos or people are real. */
import type { Channel, Comment, Video } from './youtube.ts'
const hash = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0 }
const rnd = (seed: string) => { let a = hash(seed); return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
const names = ['Sample Tech Desk', 'Sample Code Chai', 'Sample Future Lab', 'Sample Gadget Gali', 'Sample AI Adda', 'Sample Build Room']
const shapes = ['%s explained in 60 seconds', 'I tried %s for 7 days', '5 mistakes everyone makes with %s', '%s: what nobody tells you', 'Is %s worth it in 2027?', 'How %s actually works', 'The free way to do %s', '%s vs the old way', 'Stop doing %s like this', 'Build your first %s project', 'What changed in %s this month', '%s for complete beginners']
const topics = ['AI agents', 'voice cloning', 'local AI models', 'robot helpers', 'AI video tools', 'smart glasses', 'coding with AI']
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const make = (seed: string, i: number, topic: string, ch: Channel, base: number): Video => {
  const r = rnd(seed + i), hit = r() > .86 ? 3 + r() * 7 : .5 + r() * 1.1, views = Math.round(base * hit)
  const at = new Date(Date.now() - (i * 2.3 + r()) * 864e5); at.setUTCHours([3, 6, 12, 13, 15][Math.floor(r() * 5)]!, 0, 0)
  return { id: `demo${hash(seed + i).toString(36)}`, title: cap(shapes[i % shapes.length]!.replace('%s', topic)), channelId: ch.id, channelTitle: ch.title, publishedAt: at.toISOString(), views, likes: Math.round(views * (.02 + r() * .05)), comments: Math.round(views * r() * .004), seconds: r() > .4 ? 28 + Math.round(r() * 30) : 240 + Math.round(r() * 600), thumb: '', subscribers: ch.subscribers }
}
export const channel = (key: string): Channel => {
  const mine = key === 'demo', h = hash(key.toLowerCase())
  return { id: key.startsWith('UCdemo') ? key : `UCdemo${h.toString(36)}`, title: mine ? 'Your sample channel' : key.startsWith('UCdemo') ? names[h % names.length]! : `Sample: ${key}`, handle: mine ? '@sample' : '@' + key.slice(0, 20), thumb: '', subscribers: mine ? 4820 : 2000 + h % 380000, views: mine ? 612400 : 1e5 + h % 5e7, videos: mine ? 86 : 40 + h % 600, uploads: '' }
}
export const search = (term: string) => Array.from({ length: 18 }, (_, i) => { const ch = channel('UCdemo' + hash(term + i % 6).toString(36)); return make(term, i, term, { ...ch, title: names[i % names.length]! }, 4000 + hash(term + i) % 160000) }).sort((a, b) => b.views - a.views)
export const videos = (ch: Channel) => Array.from({ length: 24 }, (_, i) => make(ch.id, i, topics[(i * 3 + hash(ch.id)) % topics.length]!, ch, Math.max(900, (ch.subscribers ?? 1000) * .35)))
export const days = () => { const r = rnd('days'); return Array.from({ length: 56 }, (_, i) => { const views = Math.round(900 + i * 22 + Math.sin(i / 3.5) * 260 + r() * 420); return { day: new Date(Date.now() - (56 - i) * 864e5).toISOString().slice(0, 10), views, minutes: Math.round(views * (.6 + r() * .3)), subs: Math.round(views * .008 + r() * 6 - 1) } }) }
export const comments = (): Comment[] => ['Which tool did you use for the voice?', 'Bhai Hindi me bhi banao please', 'This saved me two hours today, thank you', 'The link in the description is not working', 'Can you compare it with the free version?'].map((text, i) => ({ id: `c${i}`, author: `@sample_viewer${i + 1}`, text, videoId: videos(channel('demo'))[i]!.id, at: new Date(Date.now() - (i * 5 + 2) * 36e5).toISOString(), likes: [12, 7, 3, 1, 0][i]!, replies: 0 }))
