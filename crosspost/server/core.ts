import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { config, plans, type PlanId } from './config.ts'
import { q, tx, type Row } from './db.ts'

/** An error whose message is safe and useful to show to the person. */
export class AppError extends Error {
  status: number; code: string
  constructor(status: number, code: string, message: string) { super(message); this.status = status; this.code = code }
}
export const sha = (s: string) => createHash('sha256').update(s).digest('hex')
export const token = (n = 32) => randomBytes(n).toString('base64url')
export const hmac = (secret: string, body: string) => createHmac('sha256', secret).update(body).digest('hex')
export const safeEqual = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y) }

export function encrypt(s: string) {
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', config.encryptionKey, iv)
  const body = Buffer.concat([c.update(s, 'utf8'), c.final()])
  return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64')
}
export function decrypt(s: string) {
  const b = Buffer.from(s, 'base64'), d = createDecipheriv('aes-256-gcm', config.encryptionKey, b.subarray(0, 12))
  d.setAuthTag(b.subarray(12, 28))
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8')
}

/** YouTube's quota day starts at midnight Pacific time. */
export const quotaDay = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(d)
export async function spendQuota(bucket: 'search' | 'uploads' | 'general', units = 1) {
  const rows = await q(`insert into quota values($1,$2,$3) on conflict(day,bucket) do update set used=quota.used+$3 where quota.used+$3<=$4 returning used`,
    [quotaDay(), bucket, units, config.quota[bucket]])
  if (!rows.length) throw new AppError(503, 'quota', 'YouTube’s daily limit for this app is used up. It resets at midnight Pacific time.')
}

export async function refillFree(user: Row) {
  // Paid plans refill when Razorpay confirms a charge. Free plans refill monthly here.
  if (user.plan !== 'free' || new Date(user.credits_reset_at) > new Date()) return user
  const [u] = await q(`update users set credits=$2, credits_reset_at=now()+interval '1 month' where id=$1 and credits_reset_at<=now() returning *`, [user.id, plans.free.credits])
  return u ?? (await q('select * from users where id=$1', [user.id]))[0]
}
/** Takes credits, runs the work, and gives the credits back if the work fails. */
export async function withCredits<T>(userId: string, amount: number, reason: string, work: () => Promise<T>): Promise<T> {
  await tx(async t => {
    const r = await t('update users set credits=credits-$2 where id=$1 and credits>=$2 returning credits', [userId, amount])
    if (!r.length) throw new AppError(402, 'credits', `This needs ${amount} credits and you don’t have enough left. Upgrade your plan or wait for your monthly refill.`)
    await t('insert into credit_ledger(user_id,delta,reason) values($1,$2,$3)', [userId, -amount, reason])
  })
  try { return await work() } catch (e) { await refund(userId, amount, reason); throw e }
}
export const refund = (userId: string, amount: number, reason: string) => tx(async t => {
  await t('update users set credits=credits+$2 where id=$1', [userId, amount])
  await t('insert into credit_ledger(user_id,delta,reason) values($1,$2,$3)', [userId, amount, `Refund: ${reason}`])
})
export async function setPlan(userId: string, plan: PlanId, refill: boolean) {
  await q(`update users set plan=$2, credits=case when $3 then $4 else least(credits,$4) end, credits_reset_at=now()+interval '1 month' where id=$1`, [userId, plan, refill, plans[plan].credits])
}
export const median = (n: number[]) => { if (!n.length) return 0; const s = [...n].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2 }

export async function fetchJson(url: string, init: RequestInit = {}, what = 'The service'): Promise<any> {
  let r: Response
  try { r = await fetch(url, { signal: AbortSignal.timeout(30_000), ...init }) } catch { throw new AppError(502, 'upstream', `${what} didn’t respond. Try again in a minute.`) }
  const text = await r.text()
  let body: any; try { body = text ? JSON.parse(text) : {} } catch { body = {} }
  if (!r.ok) {
    const msg = body?.error?.message ?? body?.error_description ?? body?.error?.description ?? `status ${r.status}`
    const reason = body?.error?.errors?.[0]?.reason
    if (reason === 'quotaExceeded') throw new AppError(503, 'quota', 'YouTube’s daily limit for this app is used up. It resets at midnight Pacific time.')
    throw new AppError(r.status === 401 ? 409 : 502, r.status === 401 ? 'reconnect' : 'upstream', r.status === 401 ? `${what} no longer accepts this connection. Reconnect the account in Settings.` : `${what} refused the request: ${String(msg).replace(/<[^>]+>/g, '').slice(0, 300)}`)
  }
  return body
}
