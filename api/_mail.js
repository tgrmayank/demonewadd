/* Shared server code for sending emails (Resend). Not a route: the file name starts with "_". */
import { createClient } from '@supabase/supabase-js'
import { DEFAULTS, STATUS_KEY, buildVars, renderMail, resolveBiz } from '../src/lib/mailTemplate.js'
import { ICONS } from '../src/lib/mailIcons.js'

export const svc = () => createClient(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } })
export const json = (b, s = 200, h = {}) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...h } })
export class Bad extends Error { constructor(m, s = 400) { super(m); this.status = s } }
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

export async function loadAll(sb) {
  const [s, c] = await Promise.all([
    sb.from('mail_settings').select('*').eq('id', 1).maybeSingle(),
    sb.from('site_content').select('key, value').in('key', ['brand', 'contact', 'social']),
  ])
  const content = {}; for (const r of c.data || []) content[r.key] = r.value
  const settings = { ...(s.data || {}) }
  settings.resend_key = settings.resend_key || process.env.RESEND_API_KEY || ''
  return { settings, content, biz: resolveBiz(settings, content) }
}

export async function getTemplate(sb, key) {
  const d = DEFAULTS[key]; if (!d) return null
  const { data } = await sb.from('mail_templates').select('*').eq('key', key).maybeSingle()
  return { ...d, ...(data || {}), key }
}

/* low level: one email through Resend */
export async function resendSend(settings, { to, subject, html, text, cids = [] }) {
  const inline = cids.filter((c) => ICONS[c])
  if (settings.provider === 'gmail') {
    if (!settings.smtp_user || !settings.smtp_pass) throw new Bad('Enter the Gmail address and App Password in Email settings.')
    const nodemailer = (await import('nodemailer')).default
    const tr = nodemailer.createTransport({ host: 'smtp.gmail.com', port: 465, secure: true, auth: { user: settings.smtp_user, pass: settings.smtp_pass }, connectionTimeout: 12000, socketTimeout: 15000 })
    try {
      const i = await tr.sendMail({ from: { name: (settings.from_name || '').replace(/[<>"]/g, '') || 'Verma Emporium', address: settings.smtp_user }, to, subject, html, text, attachments: inline.map((c) => ({ filename: c + '.png', content: ICONS[c], encoding: 'base64', cid: c, contentType: 'image/png' })), ...(settings.reply_to ? { replyTo: settings.reply_to } : {}) })
      return i.messageId || ''
    } catch (e) { throw new Bad('Gmail: ' + String(e.message || e).slice(0, 160), 502) }
  }
  if (settings.provider === 'brevo') {
    /* Brevo: only API key + one verified sender email (click a link in your inbox). NO domain. Delivers to ANY customer. */
    if (!settings.resend_key) throw new Bad('Brevo API key is not saved yet.')
    if (!settings.from_email) throw new Bad('Enter the From email (the sender verified in Brevo).')
    const base = (process.env.MAIL_ASSET_BASE || settings.site_url || '').replace(/\/$/, '')
    const htmlB = inline.length && base ? html.replace(/cid:([\w-]+)/g, (m, c) => (ICONS[c] ? base + '/mail/' + c + '.png' : m)) : html
    const rb = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST', signal: AbortSignal.timeout(15000),
      headers: { 'content-type': 'application/json', accept: 'application/json', 'api-key': settings.resend_key },
      body: JSON.stringify({ sender: { name: (settings.from_name || '').replace(/[<>"]/g, '') || 'Verma Emporium', email: settings.from_email }, to: [{ email: to }], subject, htmlContent: htmlB, ...(text ? { textContent: text } : {}), ...(settings.reply_to ? { replyTo: { email: settings.reply_to } } : {}) }),
    })
    const db = await rb.json().catch(() => ({}))
    if (!rb.ok) throw new Bad('Brevo: ' + (db.message || db.code || rb.status), 502)
    return db.messageId || ''
  }
  if (!settings.resend_key) throw new Bad('Resend API key is not saved yet.')
  const test = settings.provider === 'resend_test'   // Resend's own address: no domain needed
  const fromAddr = test ? 'onboarding@resend.dev' : settings.from_email
  if (!fromAddr) throw new Bad('Enter the From email in Email settings.')
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST', signal: AbortSignal.timeout(15000),
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + settings.resend_key },
    body: JSON.stringify({ from: `${(settings.from_name || '').replace(/[<>"]/g, '') || 'Verma Emporium'} <${fromAddr}>`, to: [to], subject, html, text, attachments: inline.map((c) => ({ filename: c + '.png', content: ICONS[c], content_id: c, content_type: 'image/png' })), ...(settings.reply_to ? { reply_to: settings.reply_to } : {}) }),
  })
  const d = await r.json().catch(() => ({}))
  if (!r.ok) {
    const msg = String(d.message || d.error || r.status)
    if (r.status === 403 && /testing emails|verify a domain|not verified/i.test(msg)) throw new Bad('Resend only sends to your own email until a domain is verified. To email every customer with no domain, choose "Brevo" in Email settings (or Gmail).', 502)
    throw new Bad('Resend: ' + msg, 502)
  }
  return d.id || ''
}

/* the customer behind an order / account */
export async function who(sb, userId) {
  const { data } = await sb.auth.admin.getUserById(userId)
  const u = data?.user
  return { email: u?.email || '', name: u?.user_metadata?.full_name || u?.user_metadata?.name || '' }
}

/* Sends one templated email. Never throws for "switched off" cases: returns { skipped }. */
export async function sendTemplate(sb, { key, to, userName, order, baseUrl, dedupeOrder, force }) {
  const { settings, biz } = await loadAll(sb)
  if (!force && !settings.enabled) return { skipped: 'Emails are switched OFF.' }
  const tpl = await getTemplate(sb, key)
  if (!tpl) return { skipped: 'Unknown email.' }
  if (!force && !tpl.enabled) return { skipped: 'This email is switched OFF.' }
  if (!to) return { skipped: 'No customer email.' }

  let logId = null
  if (dedupeOrder) {
    const ins = await sb.from('mail_log').insert({ to_email: to, template_key: key, order_id: String(dedupeOrder), status: 'sending' }).select('id').single()
    if (ins.error) { if (ins.error.code === '23505') return { skipped: 'Already sent.' }; throw ins.error }
    logId = ins.data.id
  } else {
    const ins = await sb.from('mail_log').insert({ to_email: to, template_key: key, status: 'sending' }).select('id').single()
    logId = ins.data?.id
  }
  try {
    let items = []
    if (order) { const r = await sb.from('order_items').select('*').eq('order_id', order.id); items = r.data || [] }
    const name = userName || (order && typeof order.address === 'object' && order.address?.name) || 'Customer'
    const vars = buildVars({ order, name, email: to, biz, links: { orders: biz.orders, review: biz.review, site: biz.site }, status: order?.status })
    const m = renderMail({ tpl, vars, order, items, biz, baseUrl, accent: biz.accent })
    const id = await resendSend(settings, { to, ...m })
    if (logId) await sb.from('mail_log').update({ status: 'sent', provider_id: id }).eq('id', logId)
    return { sent: true }
  } catch (e) {
    if (logId) await sb.from('mail_log').update({ status: 'failed', error: String(e.message).slice(0, 300) }).eq('id', logId)
    throw e
  }
}

/* order row -> which email, and send it */
export async function mailForOrder(sb, order, kind, baseUrl) {
  if (!order?.user_id) return { skipped: 'No account on this order.' }
  const key = kind === 'placed' ? 'order_placed' : STATUS_KEY[order.status]
  if (!key) return { skipped: 'No email for this status.' }
  const u = await who(sb, order.user_id)
  const addr = typeof order.address === 'string' ? (() => { try { return JSON.parse(order.address) } catch { return {} } })() : order.address || {}
  return sendTemplate(sb, { key, to: u.email, userName: u.name || addr.name, order, baseUrl, dedupeOrder: order.id })
}

export const baseOf = (request) => process.env.MAIL_ASSET_BASE || new URL(request.url).origin
