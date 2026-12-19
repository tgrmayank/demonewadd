/* Supabase Database Webhook on table "orders" (Insert + Update) calls this.
   It sends: order placed (when payment is done) and every status change (shipped, delivered ...),
   even when the status was changed by the courier webhook and not by an admin. */
import { timingSafeEqual } from 'node:crypto'
import { baseOf, json, mailForOrder, sleep, svc } from './_mail.js'

const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y) }

export const POST = async (request) => {
  try {
    const sb = svc()
    const { data: s } = await sb.from('mail_settings').select('webhook_secret').eq('id', 1).maybeSingle()
    const given = request.headers.get('x-webhook-secret') || (request.headers.get('authorization') || '').replace(/^Bearer /, '')
    if (!s?.webhook_secret || !given || !same(given, s.webhook_secret)) return json({ error: 'Not allowed.' }, 401)

    const ev = await request.json().catch(() => ({}))
    const o = ev.record, old = ev.old_record || {}
    if (ev.table && ev.table !== 'orders') return json({ skipped: 'Not the orders table.' })
    if (!o?.id) return json({ skipped: 'No order.' })
    const base = baseOf(request), out = []

    const cod = ev.type === 'INSERT' && /cod|cash/i.test(String(o.payment_method || o.payment_mode || o.payment_type || ''))
    const paidNow = cod || (o.payment_status === 'paid' && (ev.type === 'INSERT' || old.payment_status !== 'paid'))   // cash on delivery: mail at once, paid orders: when paid
    if (paidNow) {
      // items are saved right after the order row: give them a moment
      const { count } = await sb.from('order_items').select('id', { count: 'exact', head: true }).eq('order_id', o.id)
      if (!count) await sleep(3000)
      out.push(await mailForOrder(sb, o, 'placed', base))
    }
    if (ev.type === 'UPDATE' && old.status !== o.status) out.push(await mailForOrder(sb, o, 'status', base))
    return json({ ok: true, out })
  } catch (e) {
    console.error(e)
    return json({ error: 'Failed.' }, 500)
  }
}
