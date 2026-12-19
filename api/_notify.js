/* OWNER ALERTS - a separate system from the customer emails (api/_mail.js).
   Own API key, own receiver, own secret. Not a route: the file name starts with "_".
   All settings are saved in the Supabase table notify_settings (see SETUP-owner-alerts.sql):
     resend_key, notify_to (with no domain: the email you signed up with in Resend), from_email, from_name, secret, enabled */
import { esc, fmtIST } from '../src/lib/mailTemplate.js'
import { who } from './_mail.js'

/* Settings live in Supabase table "notify_settings" (row id = 1). Env vars still work as a fallback. */
export async function loadCfg(sb) {
  const { data } = await sb.from('notify_settings').select('*').eq('id', 1).maybeSingle()
  const d = data || {}
  return {
    key: (d.resend_key || process.env.NOTIFY_RESEND_KEY || process.env.RESEND_API_KEY || '').trim(),
    to: (d.notify_to || process.env.NOTIFY_TO || '').split(',').map((x) => x.trim()).filter(Boolean),
    from: (d.from_email || process.env.NOTIFY_FROM || 'onboarding@resend.dev').trim(),
    name: String(d.from_name || process.env.NOTIFY_FROM_NAME || 'Shop Alerts').replace(/[<>"]/g, ''),
    secret: (d.secret || process.env.NOTIFY_SECRET || '').trim(),
    enabled: d.enabled !== false,
  }
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms))

/* one email to the owner through Resend. Retries twice on a temporary failure. */
export async function sendOwner(c, { subject, html, text }) {
  let last = 'unknown error'
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch('https://api.resend.com/emails', {
        method: 'POST', signal: AbortSignal.timeout(12000),
        headers: { 'content-type': 'application/json', authorization: 'Bearer ' + c.key },
        body: JSON.stringify({ from: `${c.name} <${c.from}>`, to: c.to, subject, html, text }),
      })
      const d = await r.json().catch(() => ({}))
      if (r.ok) return d.id || ''
      last = `Resend ${r.status}: ${d.message || d.error || ''}`
      if (r.status !== 429 && r.status < 500) break     // a real error (bad key, bad address): do not retry
    } catch (e) { last = String(e.message || e) }
    await wait(800 * (i + 1))
  }
  throw new Error(last)
}

const money = (n) => '\u20B9' + Number(n || 0).toLocaleString('en-IN')
const SECRET_COL = /key|secret|token|pass|hash|otp/i
const SKIP_COL = new Set(['updated_at', 'created_at'])
const short = (v) => { const s = typeof v === 'object' && v !== null ? JSON.stringify(v) : String(v ?? ''); return s.length > 180 ? s.slice(0, 180) + '...' : s }

const addrOf = (a) => {
  let o = a; if (typeof a === 'string') { try { o = JSON.parse(a) } catch { return a } }
  if (!o || typeof o !== 'object') return ''
  return [o.name, o.phone, o.house, o.area, o.landmark, o.city, o.state, o.pin].filter(Boolean).join(', ')
}

const row = (k, v) => `<tr><td style="padding:6px 12px 6px 0;color:#6b7280;font-size:13px;vertical-align:top;white-space:nowrap">${esc(k)}</td><td style="padding:6px 0;font-size:14px;color:#111827">${esc(v)}</td></tr>`
const table = (rows) => `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse">${rows.join('')}</table>`

function shell(title, color, inner, footer) {
  return `<!doctype html><html><body style="margin:0;background:#f3f4f6;font-family:Arial,Helvetica,sans-serif"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:20px 10px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#fff;border-radius:10px;overflow:hidden"><tr><td style="background:${color};padding:18px 22px;color:#fff;font-size:18px;font-weight:bold">${esc(title)}</td></tr><tr><td style="padding:20px 22px">${inner}</td></tr><tr><td style="padding:12px 22px;background:#f9fafb;color:#9ca3af;font-size:12px">${esc(footer)}</td></tr></table></td></tr></table></body></html>`
}

/* everything about one order, for the owner */
async function orderBlock(sb, orderId) {
  const { data: o } = await sb.from('orders').select('*').eq('id', String(orderId)).maybeSingle()
  if (!o) return { html: '', text: '', order: null }
  const [it, pay, cu] = await Promise.all([
    sb.from('order_items').select('*').eq('order_id', o.id),
    sb.from('razorpay_payments').select('*').eq('order_id', String(o.id)),
    o.user_id ? who(sb, o.user_id).catch(() => ({ email: '', name: '' })) : { email: '', name: '' },
  ])
  const items = it.data || [], pays = pay.data || []
  const itemRows = items.map((i) => `<tr><td style="padding:6px 0;border-bottom:1px solid #eee;font-size:14px">${esc(i.name)}${i.size ? ' (' + esc(i.size) + ')' : ''}</td><td style="padding:6px 8px;border-bottom:1px solid #eee;font-size:14px;text-align:center">x${esc(i.qty)}</td><td style="padding:6px 0;border-bottom:1px solid #eee;font-size:14px;text-align:right">${money((i.unit_price || 0) * (i.qty || 1))}</td></tr>`).join('')
  const html = table([
    row('Order', o.id), row('Placed', fmtIST(o.created_at)), row('Status', o.status), row('Payment', o.payment_status),
    row('Customer', [cu.name, cu.email].filter(Boolean).join(' - ') || '-'), row('Phone', o.phone || (o.address && o.address.phone) || '-'),
    row('Address', addrOf(o.address) || '-'), row('Subtotal / discount', `${money(o.subtotal)} / ${money(o.discount)}`),
    o.coupon_code ? row('Coupon', o.coupon_code) : '', row('TOTAL', money(o.total)),
    o.courier ? row('Courier / AWB', `${o.courier} ${o.awb || ''}`) : '',
    ...pays.map((p) => row('Razorpay', `${p.payment_id} - ${money((p.amount || 0) / 100)} - ${p.state}`)),
  ].filter(Boolean)) + (items.length ? `<h3 style="margin:18px 0 6px;font-size:14px;color:#374151">Items</h3><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${itemRows}</table>` : '')
  const text = [`Order ${o.id}`, `Status: ${o.status} | Payment: ${o.payment_status}`, `Customer: ${cu.name} ${cu.email}`, `Phone: ${o.phone || ''}`, `Address: ${addrOf(o.address)}`, `Total: ${money(o.total)}`, ...items.map((i) => `- ${i.name} ${i.size || ''} x${i.qty}`)].join('\n')
  return { html, text, order: o, cust: cu }
}

/* Supabase webhook event -> { subject, html, text }  (null = nothing worth sending) */
export async function buildAlert(sb, ev) {
  const type = ev.type, rec = ev.record || ev.old_record || {}, old = ev.old_record || {}, t = ev.table || 'unknown'
  const changed = type === 'UPDATE'
    ? Object.keys(rec).filter((k) => !SKIP_COL.has(k) && JSON.stringify(rec[k]) !== JSON.stringify(old[k]))
    : []
  if (type === 'UPDATE' && !changed.length) return null
  const diff = () => changed.length ? table(changed.map((k) => row(k, SECRET_COL.test(k) ? '(changed, hidden)' : `${short(old[k])}  ->  ${short(rec[k])}`))) : ''
  const foot = `${t} - ${type} - ${fmtIST()}`

  if (t === 'orders' && type === 'DELETE') {
    const inner = table([row('Order', rec.id), row('Status', rec.status), row('Payment', rec.payment_status), row('Total', money(rec.total)), row('Phone', rec.phone || '-')])
    return { subject: `[Shop] Order DELETED: ${rec.id} - ${money(rec.total)}`, html: shell(`Order deleted - ${rec.id}`, '#dc2626', inner, foot), text: `Order ${rec.id} was deleted (${money(rec.total)}).` }
  }

  if (t === 'orders') {
    const b = await orderBlock(sb, rec.id)
    const paidNow = rec.payment_status === 'paid' && (type === 'INSERT' || old.payment_status !== 'paid')
    let title, color = '#2563eb', lead = ''
    if (type === 'INSERT') { title = 'New order'; color = '#16a34a' }
    else if (paidNow) { title = 'Payment received'; color = '#16a34a' }
    else if (changed.includes('payment_status')) { title = 'Payment ' + rec.payment_status; color = rec.payment_status === 'failed' ? '#dc2626' : '#d97706' }
    else if (changed.includes('status')) { title = 'Order ' + String(rec.status).replace(/_/g, ' '); color = rec.status === 'cancelled' ? '#dc2626' : '#2563eb' }
    else title = 'Order updated'
    if (type === 'UPDATE') lead = `<h3 style="margin:0 0 6px;font-size:14px;color:#374151">What changed</h3>${diff()}<hr style="border:0;border-top:1px solid #eee;margin:16px 0">`
    return { subject: `[Shop] ${title}: ${rec.id} - ${money(rec.total)}`, html: shell(`${title} - ${rec.id}`, color, lead + b.html, foot), text: `${title}\n\n${b.text}` }
  }

  if (t === 'razorpay_payments') {
    const b = rec.order_id ? await orderBlock(sb, rec.order_id) : { html: '', text: '' }
    const bad = /fail|refund|attention/i.test(String(rec.state)) || rec.needs_action
    const title = `Payment ${rec.state || type.toLowerCase()}${rec.needs_action ? ' (needs attention)' : ''}`
    const inner = table([row('Payment id', rec.payment_id), row('Order', rec.order_id), row('Amount', money((rec.amount || 0) / 100)), row('State', rec.state), rec.note ? row('Note', rec.note) : ''].filter(Boolean)) + (b.html ? '<hr style="border:0;border-top:1px solid #eee;margin:16px 0">' + b.html : '')
    return { subject: `[Shop] ${title}: ${rec.order_id || ''} - ${money((rec.amount || 0) / 100)}`, html: shell(title, bad ? '#dc2626' : '#16a34a', inner, foot), text: `${title}\nOrder ${rec.order_id}\n${b.text}` }
  }

  if (t === 'return_requests') {
    const b = rec.order_id ? await orderBlock(sb, rec.order_id) : { html: '', text: '' }
    const title = type === 'INSERT' ? 'New return request' : 'Return request updated'
    const inner = table(Object.keys(rec).filter((k) => !SKIP_COL.has(k) && !SECRET_COL.test(k) && rec[k] != null && rec[k] !== '').slice(0, 14).map((k) => row(k, short(rec[k])))) + (type === 'UPDATE' ? `<h3 style="margin:16px 0 6px;font-size:14px;color:#374151">What changed</h3>${diff()}` : '') + (b.html ? '<hr style="border:0;border-top:1px solid #eee;margin:16px 0">' + b.html : '')
    return { subject: `[Shop] ${title}${rec.order_id ? ': ' + rec.order_id : ''}`, html: shell(title, '#d97706', inner, foot), text: `${title}\nOrder ${rec.order_id || ''}` }
  }

  /* any other table: products, categories, site content, staff, shipments ... */
  const label = t.replace(/_/g, ' ')
  const what = type === 'INSERT' ? 'added' : type === 'DELETE' ? 'deleted' : 'updated'
  const name = rec.name || rec.title || rec.key || rec.id || ''
  const inner = (type === 'UPDATE' ? diff() : table(Object.keys(rec).filter((k) => !SKIP_COL.has(k) && !SECRET_COL.test(k) && rec[k] != null && rec[k] !== '').slice(0, 12).map((k) => row(k, short(rec[k])))))
  return { subject: `[Shop] ${label} ${what}${name ? ': ' + short(name).slice(0, 50) : ''}`, html: shell(`${label} ${what}`, type === 'DELETE' ? '#dc2626' : '#4b5563', inner, foot), text: `${label} ${what} ${name}` }
}
