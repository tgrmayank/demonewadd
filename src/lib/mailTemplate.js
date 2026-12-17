import { ICONS } from './mailIcons.js'

/* Email builder. Pure JavaScript, no dependencies: the admin panel uses it for the live preview
   and the Vercel functions (api/_mail.js) use the very same code to send, so preview = real email.
   Layout is table based with inline styles (the only thing Gmail / Outlook / Apple Mail all accept).
   Icons are PNG files from /public/mail (SVG and emoji do not work in email). */

export const STATUS_KEY = {
  confirmed: 'status_confirmed', packed: 'status_packed', shipped: 'status_shipped',
  out_for_delivery: 'status_out_for_delivery', delivered: 'status_delivered', cancelled: 'status_cancelled',
}

export const PLACEHOLDERS = [
  ['name', 'Customer name'], ['order_id', 'Order number'], ['total', 'Order total'], ['status', 'Order status'],
  ['courier', 'Courier'], ['awb', 'Tracking number'], ['eta', 'Expected delivery'], ['location', 'Current location'],
  ['message', 'Your status message'], ['email', 'Customer email'], ['time', 'Date and time'],
  ['business_name', 'Shop name'], ['orders_url', 'My orders link'], ['review_url', 'Review link'], ['site_url', 'Website link'],
]

const base = { show_items: false, show_tracking: false, show_address: false, show_review: false, button_url: '{{orders_url}}', enabled: true }
export const DEFAULTS = {
  order_placed: { ...base, label: 'Order placed', when: 'When the customer pays and the order is placed.', icon: 'check',
    subject: 'Order {{order_id}} confirmed - thank you, {{name}}', heading: 'Thank you for your order',
    body: 'Hi {{name}},\n\nWe have received your order and our team has started preparing it. You will get another email as soon as it moves ahead.',
    button_text: 'View my order', show_items: true, show_address: true },
  status_confirmed: { ...base, label: 'Status: Confirmed', when: 'When you set the order to Confirmed.', icon: 'check', enabled: false,
    subject: 'Your order {{order_id}} is confirmed', heading: 'Your order is confirmed',
    body: 'Hi {{name}},\n\nYour order {{order_id}} is confirmed and will be packed shortly.', button_text: 'View my order' },
  status_packed: { ...base, label: 'Status: Packed', when: 'When you set the order to Packed.', icon: 'box',
    subject: 'Your order {{order_id}} is packed', heading: 'Your order is packed',
    body: 'Hi {{name}},\n\nYour order has been carefully packed and is ready for pickup by the courier.', button_text: 'Track my order', show_tracking: true },
  status_shipped: { ...base, label: 'Status: Shipped', when: 'When you set the order to Shipped.', icon: 'truck',
    subject: 'Your order {{order_id}} has been shipped', heading: 'Your order is on its way',
    body: 'Hi {{name}},\n\nGood news, your order has left our shop and is now with the courier.', button_text: 'Track my order', show_tracking: true },
  status_out_for_delivery: { ...base, label: 'Status: Out for delivery', when: 'When you set the order to Out for delivery.', icon: 'truck',
    subject: 'Your order {{order_id}} is out for delivery', heading: 'Out for delivery today',
    body: 'Hi {{name}},\n\nYour order is out for delivery and should reach you today. Please keep your phone nearby.', button_text: 'Track my order', show_tracking: true },
  status_delivered: { ...base, label: 'Status: Delivered (asks for a review)', when: 'When you set the order to Delivered. Also asks the customer for a review.', icon: 'check',
    subject: 'Delivered: how was your order {{order_id}}?', heading: 'Your order has been delivered',
    body: 'Hi {{name}},\n\nYour order {{order_id}} has been delivered. We hope you love it.\n\nYour feedback helps other customers and helps us improve. Please take a minute to share your experience.',
    button_text: 'Write a review', button_url: '{{review_url}}', show_review: true },
  status_cancelled: { ...base, label: 'Status: Cancelled', when: 'When you set the order to Cancelled.', icon: 'x',
    subject: 'Your order {{order_id}} has been cancelled', heading: 'Your order is cancelled',
    body: 'Hi {{name}},\n\nYour order {{order_id}} has been cancelled. If you paid online, any refund is processed to your original payment method. For any help, just reply to this email.', button_text: 'Visit our shop', button_url: '{{site_url}}', show_items: true },
  signin: { ...base, label: 'Account sign-in', when: 'When a customer signs in to their account on the website.', icon: 'lock',
    subject: 'New sign-in to your {{business_name}} account', heading: 'You just signed in',
    body: 'Hi {{name}},\n\nYour account ({{email}}) was signed in on {{time}}.\n\nIf this was you, there is nothing more to do. If it was not you, please contact us right away.', button_text: 'Open my account', button_url: '{{site_url}}' },
}
export const TEMPLATE_KEYS = Object.keys(DEFAULTS)

export const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
export const fill = (s, vars) => String(s ?? '').replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (_, k) => (vars[k] == null ? '' : String(vars[k])))
const safeUrl = (u) => (/^https?:\/\/[^\s"'<>]+$/i.test(String(u || '').trim()) ? String(u).trim() : '')
const color = (c, d) => (/^#[0-9a-f]{6}$/i.test(String(c || '')) ? c : d)
const money = (n) => '₹' + Number(n || 0).toLocaleString('en-IN')
const FONT = "Arial,'Helvetica Neue',Helvetica,sans-serif", SERIF = "Georgia,'Times New Roman',serif"

export const fmtIST = (d) => new Date(d || Date.now()).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' }) + ' IST'
export const addressLines = (a) => {
  if (!a) return []
  if (typeof a === 'string') { try { a = JSON.parse(a) } catch { return a.split('\n').filter(Boolean) } }
  return [a.name, a.phone ? '+91 ' + a.phone : '', [a.house, a.area, a.landmark].filter(Boolean).join(', '), [a.city, a.state, a.pin].filter(Boolean).join(', ')].filter(Boolean)
}

/* Values for {{placeholders}} */
export function buildVars({ order, name, email, biz, links, status, when }) {
  const o = order || {}
  return {
    name: name || 'Customer', email: email || '', order_id: o.id ?? '', total: o.total != null ? money(o.total) : '',
    status: String(status || o.status || '').replace(/_/g, ' '), courier: o.courier || '', awb: o.awb || '',
    eta: o.eta ? new Date(o.eta).toLocaleDateString('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' }) : '',
    location: o.current_location || '', message: o.status_message || '', time: fmtIST(when),
    business_name: biz.name, orders_url: links.orders, review_url: links.review, site_url: links.site,
  }
}

const para = (t, a = {}) => String(t || '').split(/\n{2,}/).filter((x) => x.trim()).map((p) => `<p style="margin:0 0 14px;font:15px/1.65 ${FONT};color:#3d4349">${esc(p.trim()).replace(/\n/g, '<br>')}</p>`).join('')
const kv = (k, v) => (v ? `<tr><td style="padding:6px 0;font:13px ${FONT};color:#6b6f76;width:38%;vertical-align:top">${esc(k)}</td><td style="padding:6px 0;font:600 14px ${FONT};color:#202428;vertical-align:top">${esc(v)}</td></tr>` : '')
const card = (title, inner, ln) => `<tr><td style="padding:0 32px 18px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${ln};border-radius:8px"><tr><td style="padding:16px 18px"><div style="font:700 12px ${FONT};letter-spacing:.08em;text-transform:uppercase;color:#6b6f76;margin-bottom:8px">${esc(title)}</div>${inner}</td></tr></table></td></tr>`

/* Builds the final email. tpl = template row, biz = business details, base = public URL where /mail/*.png is served */
export function renderMail({ tpl, vars, order, items, biz, baseUrl, accent, iconMode = 'cid' }) {
  const ac = color(accent, '#1f4e8c'), ln = '#e4e1d8'
  const icon = (n) => (iconMode === 'data' ? `data:image/png;base64,${ICONS[n] || ''}` : iconMode === 'url' ? `${String(baseUrl || '').replace(/\/$/, '')}/mail/${n}.png` : `cid:${n}`)
  const subject = fill(tpl.subject, vars).replace(/[\r\n]+/g, ' ').trim()
  const heading = fill(tpl.heading, vars), body = fill(tpl.body, vars)
  const btnUrl = safeUrl(fill(tpl.button_url, vars)), btnText = fill(tpl.button_text, vars)
  const logo = safeUrl(biz.logo)
  const pre = esc(body.replace(/\s+/g, ' ').slice(0, 110))

  const head = logo
    ? `<img src="${esc(logo)}" alt="${esc(biz.name)}" height="44" style="display:block;height:44px;max-width:220px;width:auto;border:0;margin:0 auto">`
    : `<div style="font:700 24px ${SERIF};color:${ac};letter-spacing:.01em">${esc(biz.name)}</div>`

  const rows = []
  if (tpl.show_tracking && (vars.status || vars.courier || vars.awb || vars.eta || vars.location || vars.message)) {
    rows.push(card('Shipment details', `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${kv('Status', vars.status ? vars.status.charAt(0).toUpperCase() + vars.status.slice(1) : '')}${kv('Courier', vars.courier)}${kv('Tracking number', vars.awb)}${kv('Expected delivery', vars.eta)}${kv('Current location', vars.location)}${kv('Note', vars.message)}</table>`, ln))
  }
  if (tpl.show_items && items && items.length) {
    const o = order || {}
    const lines = items.map((i) => `<tr><td style="padding:9px 0;border-bottom:1px solid ${ln};font:14px/1.4 ${FONT};color:#202428">${esc(i.name)}${i.size ? `<div style="font:12px ${FONT};color:#6b6f76">Size: ${esc(i.size)}</div>` : ''}</td><td style="padding:9px 8px;border-bottom:1px solid ${ln};font:14px ${FONT};color:#6b6f76;text-align:center;white-space:nowrap">x ${esc(i.qty)}</td><td style="padding:9px 0;border-bottom:1px solid ${ln};font:600 14px ${FONT};color:#202428;text-align:right;white-space:nowrap">${money(Number(i.unit_price) * Number(i.qty || 1))}</td></tr>`).join('')
    const tot = (k, v, b) => `<tr><td colspan="2" style="padding:5px 0;font:${b ? '700 15px' : '13px'} ${FONT};color:${b ? '#202428' : '#6b6f76'};text-align:right">${k}</td><td style="padding:5px 0 5px 12px;font:${b ? '700 15px' : '600 13px'} ${FONT};color:#202428;text-align:right;white-space:nowrap">${v}</td></tr>`
    rows.push(card(`Order ${vars.order_id}`, `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${lines}${o.subtotal != null ? tot('Subtotal', money(o.subtotal)) : ''}${Number(o.discount) > 0 ? tot('Discount', '- ' + money(o.discount)) : ''}${o.total != null ? tot('Total paid', money(o.total), true) : ''}</table>`, ln))
  }
  if (tpl.show_address && order && addressLines(order.address).length) {
    rows.push(card('Delivering to', addressLines(order.address).map((l) => `<div style="font:14px/1.6 ${FONT};color:#202428">${esc(l)}</div>`).join(''), ln))
  }

  const button = btnUrl && btnText
    ? `<tr><td align="center" style="padding:6px 32px 26px"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td align="center" bgcolor="${ac}" style="background:${ac};border-radius:6px"><a href="${esc(btnUrl)}" target="_blank" style="display:inline-block;padding:13px 30px;font:700 15px ${FONT};color:#ffffff;text-decoration:none;border-radius:6px">${esc(btnText)}</a></td></tr></table></td></tr>` : ''

  const review = tpl.show_review && safeUrl(vars.review_url)
    ? `<tr><td style="padding:0 32px 22px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#faf8f2;border:1px solid ${ln};border-radius:8px"><tr><td align="center" style="padding:20px 18px"><div style="font:700 15px ${FONT};color:#202428;margin-bottom:4px">Rate your experience</div><div style="font:13px ${FONT};color:#6b6f76;margin-bottom:12px">Tap a star to tell us how we did</div><a href="${esc(vars.review_url)}" target="_blank" style="text-decoration:none">${[1, 2, 3, 4, 5].map(() => `<img src="${icon('a-star')}" width="28" height="28" alt="Star" style="border:0;margin:0 3px;display:inline-block">`).join('')}</a></td></tr></table></td></tr>` : ''

  const contact = [['g-phone', biz.phone], ['g-mail', biz.email], ['g-pin', biz.address], ['g-clock', biz.hours]].filter(([, v]) => v)
    .map(([ic, v]) => `<tr><td width="22" valign="top" style="padding:4px 0"><img src="${icon(ic)}" width="14" height="14" alt="" style="display:block;border:0"></td><td style="padding:3px 0;font:13px/1.5 ${FONT};color:#4b5057">${esc(v)}</td></tr>`).join('')

  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:#f2f1ec"><div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#f2f1ec">${pre}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f2f1ec"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border:1px solid ${ln};border-radius:10px;overflow:hidden">
<tr><td style="height:5px;background:${ac};font-size:0;line-height:0">&nbsp;</td></tr>
<tr><td align="center" style="padding:26px 32px 8px">${head}</td></tr>
<tr><td align="center" style="padding:18px 32px 4px"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td width="64" height="64" align="center" valign="middle" bgcolor="${ac}" style="width:64px;height:64px;background:${ac};border-radius:32px"><img src="${icon('w-' + (tpl.icon || 'check'))}" width="30" height="30" alt="" style="display:block;border:0;margin:0 auto"></td></tr></table></td></tr>
<tr><td align="center" style="padding:16px 32px 6px"><h1 style="margin:0;font:700 26px/1.25 ${SERIF};color:#202428">${esc(heading)}</h1></td></tr>
<tr><td style="padding:12px 32px 8px">${para(body)}</td></tr>
${rows.join('')}${review}${button}
<tr><td style="padding:0 32px"><div style="border-top:1px solid ${ln};height:1px;line-height:1px;font-size:0">&nbsp;</div></td></tr>
<tr><td style="padding:20px 32px 6px"><div style="font:700 14px ${FONT};color:#202428;margin-bottom:8px">${esc(biz.name)}</div><table role="presentation" cellpadding="0" cellspacing="0">${contact}</table></td></tr>
<tr><td style="padding:10px 32px 26px;font:12px/1.6 ${FONT};color:#8a8e95">${esc(biz.note || 'You are receiving this email because of your activity at ' + biz.name + '.')}</td></tr>
</table></td></tr></table></body></html>`

  const text = [heading, '', body, '',
    tpl.show_tracking ? [vars.status && 'Status: ' + vars.status, vars.courier && 'Courier: ' + vars.courier, vars.awb && 'Tracking: ' + vars.awb, vars.eta && 'Expected: ' + vars.eta, vars.location && 'Location: ' + vars.location].filter(Boolean).join('\n') : '',
    tpl.show_items && items ? items.map((i) => `${i.name}${i.size ? ' (' + i.size + ')' : ''} x ${i.qty} - ${money(Number(i.unit_price) * Number(i.qty || 1))}`).join('\n') : '',
    btnUrl && btnText ? `${btnText}: ${btnUrl}` : '', '', biz.name, [biz.phone, biz.email, biz.address].filter(Boolean).join(' | ')].filter((x) => x !== '' && x !== false).join('\n')
  const cids = iconMode === 'cid' ? [...new Set([...html.matchAll(/cid:([a-z-]+)/g)].map((m) => m[1]))] : []
  return { subject, html, text, cids }
}

/* Picks shop details out of the website's own settings (site_content: brand / contact) when you did not type your own. */
const deep = (o, re, depth = 0) => {
  if (!o || depth > 4) return ''
  if (typeof o === 'string') return ''
  for (const [k, v] of Object.entries(o)) if (re.test(k) && typeof v === 'string' && v.trim()) return v.trim()
  for (const v of Object.values(o)) if (v && typeof v === 'object') { const r = deep(v, re, depth + 1); if (r) return r }
  return ''
}
export function resolveBiz(settings = {}, content = {}) {
  const s = settings, brand = content.brand || {}, contact = content.contact || {}, site = String(s.site_url || '').replace(/\/$/, '')
  let logo = s.biz_logo || deep(brand, /logo/i) || deep(brand, /image|img/i)
  if (logo && logo.startsWith('/') && site) logo = site + logo
  const addr = s.biz_address || (typeof contact.address === 'string' ? contact.address : '') || deep(contact, /address|location/i)
  const phone = s.biz_phone || deep(contact, /phone|mobile|call/i) || deep(contact, /whats/i)
  return {
    name: s.biz_name || deep(brand, /^(name|shop_?name|title|brand)/i) || deep(brand, /name|title/i) || 'Verma Emporium',
    logo, logoIsSvg: /\.svg(\?|$)/i.test(logo || '') || /^data:image\/svg/i.test(logo || ''),
    phone, email: s.biz_email || deep(contact, /mail/i), address: addr, hours: s.biz_hours || deep(contact, /hours|timing/i), note: s.footer_note || '',
    site, orders: s.orders_url || site, review: s.review_url || s.orders_url || site, accent: s.accent || '#1f4e8c',
  }
}
