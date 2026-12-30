import { serve } from '@hono/node-server'
import { config } from './config.ts'
import { closeDb } from './db.ts'
import { app } from './app.ts'
import { startWorker } from './publish.ts'

const stop = startWorker()
const server = serve({ fetch: app.fetch, port: config.port }, () => console.log(`Crosspost is running at ${config.appUrl}${config.demo ? ' (demo mode, sample data)' : ''}`))
for (const s of ['SIGINT', 'SIGTERM'] as const) process.on(s, () => { stop(); server.close(async () => { await closeDb(); process.exit(0) }); setTimeout(() => process.exit(0), 10_000).unref() })
