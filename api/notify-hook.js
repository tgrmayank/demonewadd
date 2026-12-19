/* OWNER ALERT RECEIVER (separate system, own secret + own API key: see api/_notify.js).
   A Supabase Database Webhook on any table calls this; the owner gets an email with all details.
   URL: https://YOUR-SITE/api/notify-hook   Header: x-webhook-secret = the secret saved in table notify_settings */
import { timingSafeEqual } from 'node:crypto'
import { json, svc } from './_mail.js'
import { buildAlert, loadCfg, sendOwner } from './_notify.js'

const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y) }
const NEVER = new Set(['mail_log', 'mail_settings', 'mail_templates', 'shipping_gateway', 'admin_audit'])   // noisy or secret tables

const CASCADE = new Set(['razorpay_payments', 'return_requests', 'shipments'])

export const POST = async (request) => {
  try {
    const sb = svc()
    const c = await loadCfg(sb)
    const given = request.headers.get('x-webhook-secret') || (request.headers.get('authorization') || '').replace(/^Bearer /, '')
    if (!c.secret || !given || !same(given, c.secret)) return json({ error: 'Not allowed.' }, 401)
    if (!c.key || !c.to.length) return json({ error: 'Fill resend_key and notify_to in the Supabase table notify_settings.' }, 500)
    if (!c.enabled) return json({ skipped: 'Alerts are switched off.' })

    const ev = await request.json().catch(() => ({}))
    if (!ev.table || !ev.type) return json({ skipped: 'Not a webhook event.' })
    if (NEVER.has(ev.table)) return json({ skipped: 'Table not alerted.' })
    if (ev.type === 'DELETE' && CASCADE.has(ev.table)) return json({ skipped: 'Part of an order delete.' })   // one mail for the order, not one per row

    const m = await buildAlert(sb, ev)
    if (!m) return json({ skipped: 'No real change.' })
    const id = await sendOwner(c, m)
    try { await sb.from('mail_log').insert({ to_email: c.to.join(','), template_key: 'owner_alert', status: 'sent', provider_id: id }) } catch { /* log is optional */ }
    return json({ ok: true, id })
  } catch (e) {
    console.error('notify-hook', e)
    return json({ error: String(e.message || 'Failed.').slice(0, 200) }, 502)
  }
}
