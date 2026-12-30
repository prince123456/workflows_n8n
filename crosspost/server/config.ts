import { existsSync } from 'node:fs'
if (existsSync('.env')) process.loadEnvFile('.env')
const e = process.env
const prod = e.NODE_ENV === 'production'
const demo = e.DEMO_MODE === '1'
// Demo mode gives anyone a throwaway account, so it must never run beside real credentials.
if (demo && [e.GOOGLE_CLIENT_ID, e.YOUTUBE_API_KEY, e.META_APP_ID, e.AI_API_KEY, e.RAZORPAY_KEY_ID].some(Boolean)) throw new Error('Remove DEMO_MODE before adding real keys: demo mode lets anyone in.')
if (!demo && !/^[0-9a-f]{64}$/i.test(e.ENCRYPTION_KEY ?? '')) throw new Error('ENCRYPTION_KEY must be 64 hex characters. Run: openssl rand -hex 32')
if (prod && !e.DATABASE_URL) throw new Error('DATABASE_URL is required in production.')
if (prod && !e.APP_URL?.startsWith('https://')) throw new Error('APP_URL must be an https address in production.')

export const config = {
  prod, demo,
  port: Number(e.PORT ?? 8080),
  appUrl: (e.APP_URL || `http://localhost:${e.PORT ?? 8080}`).replace(/\/$/, ''),
  databaseUrl: e.DATABASE_URL ?? '',
  dataDir: e.DATA_DIR ?? './data/db',
  uploadDir: e.UPLOAD_DIR ?? './data/uploads',
  encryptionKey: Buffer.from(e.ENCRYPTION_KEY || '0'.repeat(64), 'hex'),
  google: { id: e.GOOGLE_CLIENT_ID ?? '', secret: e.GOOGLE_CLIENT_SECRET ?? '' },
  youtubeKey: e.YOUTUBE_API_KEY ?? '',
  quota: {
    search: Number(e.QUOTA_SEARCH_PER_DAY ?? 100),
    uploads: Number(e.QUOTA_UPLOADS_PER_DAY ?? 100),
    general: Number(e.QUOTA_GENERAL_PER_DAY ?? 10000),
  } as Record<string, number>,
  derived: demo || e.DERIVED_METRICS === '1',
  meta: { id: e.META_APP_ID ?? '', secret: e.META_APP_SECRET ?? '', version: e.META_VERSION || 'v25.0' },
  ai: { provider: e.AI_PROVIDER || 'anthropic', key: e.AI_API_KEY ?? '', model: e.AI_MODEL || 'claude-haiku-5-5', base: e.AI_BASE_URL ?? '' },
  razorpay: { id: e.RAZORPAY_KEY_ID ?? '', secret: e.RAZORPAY_KEY_SECRET ?? '', webhook: e.RAZORPAY_WEBHOOK_SECRET ?? '' },
  company: e.COMPANY_NAME || 'Crosspost', support: e.SUPPORT_EMAIL || '',
}

export type PlanId = 'free' | 'creator' | 'pro'
// Prices shown in the app. They must match the plans you create in Razorpay.
export const plans: Record<PlanId, { name: string; inr: number; credits: number; competitors: number; accounts: number; maxUploadMb: number; razorpayPlan: string }> = {
  free: { name: 'Free', inr: 0, credits: 50, competitors: 3, accounts: 2, maxUploadMb: 200, razorpayPlan: '' },
  creator: { name: 'Creator', inr: 499, credits: 600, competitors: 15, accounts: 5, maxUploadMb: 1024, razorpayPlan: e.RAZORPAY_PLAN_CREATOR ?? '' },
  pro: { name: 'Pro', inr: 1499, credits: 2500, competitors: 50, accounts: 20, maxUploadMb: 4096, razorpayPlan: e.RAZORPAY_PLAN_PRO ?? '' },
}
export const costs = { search: 2, titles: 1, description: 1, ideas: 2, script: 3, thumbnail: 1, reply: 1, keywords: 1 } as const
