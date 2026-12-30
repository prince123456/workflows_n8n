import { config, plans, type PlanId } from './config.ts'
import { q, tx, type Row } from './db.ts'
import { AppError, fetchJson, hmac, safeEqual, setPlan } from './core.ts'

const rz = (path: string, body: any) => fetchJson(`https://api.razorpay.com/v1/${path}`, { method: 'POST', headers: { authorization: 'Basic ' + Buffer.from(`${config.razorpay.id}:${config.razorpay.secret}`).toString('base64'), 'content-type': 'application/json' }, body: JSON.stringify(body) }, 'Razorpay')

export async function subscribe(user: Row, plan: PlanId) {
  if (plan === 'free') throw new AppError(400, 'plan', 'Choose a paid plan.')
  if (config.demo) { await setPlan(user.id, plan, true); return { demo: true } }
  if (!config.razorpay.id || !plans[plan].razorpayPlan) throw new AppError(503, 'setup', 'Payments aren’t set up yet.')
  const [live] = await q(`select 1 from subscriptions where user_id=$1 and status='active' and not cancel_at_end`, [user.id])
  if (live) throw new AppError(409, 'plan', 'You already have a paid plan. Cancel it first; you keep it until the end of the paid period.')
  const s = await rz('subscriptions', { plan_id: plans[plan].razorpayPlan, total_count: 120, customer_notify: true, notes: { user_id: user.id } })
  await q('insert into subscriptions(id,user_id,plan,status) values($1,$2,$3,$4)', [s.id, user.id, plan, 'created'])
  return { subscriptionId: s.id, keyId: config.razorpay.id }
}
export async function cancel(user: Row) {
  if (config.demo) { await setPlan(user.id, 'free', false); return }
  const [s] = await q(`select * from subscriptions where user_id=$1 and status='active' and not cancel_at_end order by updated_at desc limit 1`, [user.id])
  if (!s) throw new AppError(404, 'plan', 'You have no active paid plan.')
  await rz(`subscriptions/${s.id}/cancel`, { cancel_at_cycle_end: true })
  await q('update subscriptions set cancel_at_end=true, updated_at=now() where id=$1', [s.id])
}
/** Before an account is deleted, stop its payments right away. */
export async function cancelNow(user: Row) {
  if (config.demo) return
  for (const s of await q(`select id from subscriptions where user_id=$1 and status in ('active','pending','halted')`, [user.id])) await rz(`subscriptions/${s.id}/cancel`, { cancel_at_cycle_end: false })
}
/** The only place a paid plan is granted. The signature proves the message came from Razorpay. */
export async function webhook(raw: string, signature: string, eventId: string) {
  if (!config.razorpay.webhook || !signature || !eventId || !safeEqual(hmac(config.razorpay.webhook, raw), signature)) throw new AppError(400, 'signature', 'Invalid signature.')
  const e = JSON.parse(raw), sub = e.payload?.subscription?.entity
  if (!sub?.id) return
  await tx(async t => {
    if (!(await t('insert into webhook_events(id) values($1) on conflict do nothing returning id', [eventId])).length) return
    const [s] = await t('select * from subscriptions where id=$1 for update', [sub.id])
    if (!s) return
    if (e.event === 'subscription.charged') {
      const credits = plans[s.plan as PlanId].credits
      await t(`update subscriptions set status='active', updated_at=now() where id=$1`, [s.id])
      await t(`update users set plan=$2, credits=$3, credits_reset_at=now()+interval '1 month' where id=$1`, [s.user_id, s.plan, credits])
      await t('insert into credit_ledger(user_id,delta,reason) values($1,$2,$3)', [s.user_id, credits, `${s.plan} plan renewed`])
    } else if (['subscription.cancelled', 'subscription.halted', 'subscription.completed', 'subscription.expired'].includes(e.event)) {
      await t('update subscriptions set status=$2, updated_at=now() where id=$1', [s.id, e.event.split('.')[1]])
      const [other] = await t(`select 1 from subscriptions where user_id=$1 and status='active'`, [s.user_id])
      if (!other) await t(`update users set plan='free', credits=least(credits,$2), credits_reset_at=now()+interval '1 month' where id=$1`, [s.user_id, plans.free.credits])
    }
  })
}
