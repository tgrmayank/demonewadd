/* Email actions called from browsers.
   test / order_status : logged-in admin or staff (order_status) / owner (test)
   signin              : called by the customer website after a customer signs in (their own token) */
import { Bad, baseOf, json, loadAll, mailForOrder, resendSend, sendTemplate, svc, getTemplate, who } from './_mail.js'
import { buildVars, renderMail } from '../src/lib/mailTemplate.js'

const must = ({ data, error }) => { if (error) throw error; return data }

const cors = async (sb, request) => {
  const origin = request.headers.get('origin') || ''
  if (!origin) return {}
  const { data } = await sb.from('mail_settings').select('site_url').eq('id', 1).maybeSingle()
  const ok = new Set([...(process.env.MAIL_ALLOWED_ORIGINS || '').split(',').map((x) => x.trim()).filter(Boolean)])
  try { if (data?.site_url) ok.add(new URL(data.site_url).origin) } catch { /* ignore */ }
  return ok.has(origin) ? { 'access-control-allow-origin': origin, 'access-control-allow-headers': 'content-type, authorization', 'access-control-allow-methods': 'POST, OPTIONS', vary: 'origin' } : {}
}

export const OPTIONS = async (request) => new Response(null, { status: 204, headers: await cors(svc(), request) })

export const POST = async (request) => {
  const sb = svc(); let h = {}
  try {
    h = await cors(sb, request)
    const token = (request.headers.get('authorization') || '').replace(/^Bearer /, '')
    const { data } = token ? await sb.auth.getUser(token) : { data: null }
    const user = data?.user
    if (!user) throw new Bad('Please login again.', 401)
    const b = await request.json().catch(() => ({}))
    const base = baseOf(request)

    if (b.action === 'signin') {
      const { data: since } = await sb.from('mail_log').select('id').eq('template_key', 'signin').eq('to_email', user.email).gte('at', new Date(Date.now() - 30 * 60000).toISOString()).limit(1)
      if (since?.length) return json({ skipped: 'Sent recently.' }, 200, h)
      const adm = await sb.from('admin_users').select('user_id').eq('user_id', user.id).maybeSingle()
      if (adm.data) return json({ skipped: 'Admin accounts do not get this email.' }, 200, h)
      const r = await sendTemplate(sb, { key: 'signin', to: user.email, userName: user.user_metadata?.full_name || user.user_metadata?.name, baseUrl: base })
      return json(r, 200, h)
    }

    // everything below: admin / staff only
    const adm = must(await sb.from('admin_users').select('user_id').eq('user_id', user.id).maybeSingle())
    if (!adm) throw new Bad('Not allowed.', 403)
    const staff = must(await sb.from('staff_profiles').select('permissions, active').eq('user_id', user.id).maybeSingle())

    if (b.action === 'order_status') {
      if (staff && !(staff.permissions || []).includes('orders')) throw new Bad('Not allowed.', 403)
      const order = must(await sb.from('orders').select('*').eq('id', String(b.orderId || '')).maybeSingle())
      if (!order) throw new Bad('Order not found.', 404)
      return json(await mailForOrder(sb, order, 'status', base), 200, h)
    }

    if (staff) throw new Bad('Not allowed.', 403)

    if (b.action === 'details') {
      const { settings, biz } = await loadAll(sb)
      return json({ biz, hasKey: !!settings.resend_key }, 200, h)
    }
    if (b.action === 'test') {
      const to = String(b.to || '').trim()
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) throw new Bad('Enter a valid email address.')
      const { settings, biz } = await loadAll(sb)
      const tpl = { ...(await getTemplate(sb, b.key)), ...(b.draft || {}) }
      if (!tpl.subject) throw new Bad('Unknown email.')
      const order = { id: 'VE-SAMPLE', status: 'shipped', total: 1498, subtotal: 1598, discount: 100, courier: 'Delhivery', awb: '1234567890', eta: new Date(Date.now() + 4 * 864e5).toISOString(), current_location: 'Lucknow hub', status_message: 'Your parcel is moving to your city.', address: { name: 'Sample Customer', phone: '9876543210', house: '12 Sample Street', area: 'Civil Lines', city: 'Kashipur', state: 'Uttarakhand', pin: '244713' } }
      const items = [{ name: 'Cotton Suit Set', size: 'M', qty: 1, unit_price: 899 }, { name: 'Printed Dupatta', size: '', qty: 1, unit_price: 699 }]
      const vars = buildVars({ order, name: 'Sample Customer', email: to, biz, links: { orders: biz.orders, review: biz.review, site: biz.site }, status: order.status })
      const m = renderMail({ tpl, vars, order, items, biz, baseUrl: base, accent: biz.accent })
      await resendSend(settings, { to, ...m, subject: '[TEST] ' + m.subject })
      return json({ ok: true }, 200, h)
    }
    throw new Bad('Unknown action.')
  } catch (e) {
    if (e instanceof Bad) return json({ error: e.message }, e.status, h)
    console.error(e)
    return json({ error: 'Something went wrong. Check the Vercel logs.' }, 500, h)
  }
}
