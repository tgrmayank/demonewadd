/* Courier (Shiprocket) actions. Sirf server: password / token browser me kabhi nahi jata. */
import { createClient } from '@supabase/supabase-js'

const BASE = 'https://apiv2.shiprocket.in/v1/external'
const json = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })
class Bad extends Error { constructor(m, s = 400) { super(m); this.status = s } }
const must = ({ data, error }) => { if (error) throw error; return data }
const svc = () => createClient(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } })

async function call(path, { token, body, method = 'POST' } = {}) {
  const r = await fetch(BASE + path, {
    method, signal: AbortSignal.timeout(20000),
    headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  })
  const d = await r.json().catch(() => ({}))
  if (!r.ok) {
    const more = d.errors ? ' ' + Object.values(d.errors).flat().join(' ') : ''
    throw new Bad('Shiprocket: ' + (d.message || r.status) + more, r.status === 401 ? 401 : 502)
  }
  return d
}

async function login(sb, g) {
  if (!g.email || !g.password) throw new Bad('Save the API email and password in Shipping settings.')
  const d = await call('/auth/login', { body: { email: g.email, password: g.password } })
  if (!d.token) throw new Bad('Shiprocket login failed.')
  must(await sb.from('shipping_gateway').update({ token: d.token, token_at: new Date().toISOString() }).eq('id', 1))
  g.token = d.token; g.token_at = new Date().toISOString()
  return d.token
}
/* token 10 din chalta hai; 9 din baad naya */
async function api(sb, g, path, body, method = 'POST') {
  const fresh = g.token && Date.now() - new Date(g.token_at).getTime() < 9 * 864e5
  const token = fresh ? g.token : await login(sb, g)
  try { return await call(path, { token, body, method }) } catch (e) {
    if (e.status !== 401) throw e
    return call(path, { token: await login(sb, g), body, method })
  }
}

/* ---- PICKUP LOCATION FIX ----
   Shiprocket "Wrong pickup location" tab aata hai jab pickup_location ka naam Shiprocket me saved
   naam se EXACT match nahi karta (spelling, space, capital/small, ya poora address likh diya).
   Ab hum Shiprocket se asli list mangwate hain aur sahi naam apne aap chun lete hain. */
const norm = (s) => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim()
const loose = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '')

async function pickupList(sb, g) {
  const d = await api(sb, g, '/settings/company/pickup', undefined, 'GET')
  const raw = d?.data?.shipping_address || d?.shipping_address || []
  return raw.filter((x) => x && x.pickup_location)
}

async function pickupName(sb, g) {
  const list = await pickupList(sb, g)
  if (!list.length) throw new Bad('No pickup address found in your Shiprocket account. Add one in Shiprocket > Settings > Pickup Addresses.')
  const typed = String(g.pickup_location || '')
  const names = list.map((x) => x.pickup_location).join(', ')
  let hit = list.find((x) => x.pickup_location === typed)
    || list.find((x) => norm(x.pickup_location) === norm(typed))
    || list.find((x) => loose(x.pickup_location) === loose(typed) && loose(typed))
  if (!hit && typed) {
    const pin = (typed.match(/\b\d{6}\b/) || [])[0], t = loose(typed)
    hit = (pin && list.filter((x) => String(x.pin_code) === pin).length === 1 && list.find((x) => String(x.pin_code) === pin))
      || list.find((x) => t.length > 5 && loose([x.address, x.address_2, x.city].join('')).includes(t))
      || undefined
  }
  if (!hit && (!typed || list.length === 1)) hit = list.find((x) => Number(x.is_primary_location) === 1) || list[0]
  if (!hit) throw new Bad(`Pickup location "${typed}" not found in Shiprocket. Use one of these exact names: ${names}`)
  return hit.pickup_location
}

const rowOf = async (sb, id) => must(await sb.from('shipments').select('*').eq('order_id', id).maybeSingle())
const setRow = async (sb, id, patch) => must(await sb.from('shipments').update({ ...patch, updated_at: new Date().toISOString() }).eq('order_id', id))

/* double tap se do parcel na banein */
async function claim(sb, id) {
  const row = await rowOf(sb, id)
  if (!row) {
    const { error } = await sb.from('shipments').insert({ order_id: id, last_status: 'WORKING' })
    if (error) throw new Bad('This order is being processed. Check again in 1 minute.', 409)
    return { order_id: id }
  }
  if (row.last_status === 'WORKING' && Date.now() - new Date(row.updated_at).getTime() < 90000) throw new Bad('This order is being processed. Check again in 1 minute.', 409)
  const got = must(await sb.from('shipments').update({ last_status: 'WORKING', updated_at: new Date().toISOString() }).eq('order_id', id).eq('updated_at', row.updated_at).select())
  if (!got.length) throw new Bad('This order is being processed.', 409)
  return row
}

async function pickupAndLabel(sb, g, id, shipmentId) {
  const warnings = []
  try { await api(sb, g, '/courier/generate/pickup', { shipment_id: [Number(shipmentId)] }) } catch (e) { warnings.push('Pickup: ' + e.message) }
  try {
    const l = await api(sb, g, '/courier/generate/label', { shipment_id: [Number(shipmentId)] })
    if (l.label_url) await setRow(sb, id, { label_url: l.label_url })
    else warnings.push('The label is not ready yet.')
  } catch (e) { warnings.push('Label: ' + e.message) }
  return warnings
}

/* weight adds up, pieces are stacked (height adds up), length and breadth use the biggest item.
   A product with an empty field uses the default from Shipping settings. */
async function parcel(sb, g, orderId) {
  const items = must(await sb.from('order_items').select('product_id, qty').eq('order_id', orderId))
  const ids = items.map((i) => i.product_id).filter(Boolean)
  const list = ids.length ? must(await sb.from('products').select('id, weight_kg, length_cm, breadth_cm, height_cm').in('id', ids)) : []
  const byId = Object.fromEntries(list.map((p) => [p.id, p]))
  let weight = 0, length = 0, breadth = 0, height = 0
  for (const i of items) {
    const p = byId[i.product_id] || {}, v = (k) => (Number(p[k]) > 0 ? Number(p[k]) : Number(g[k])), q = Number(i.qty) || 1
    weight += v('weight_kg') * q
    height += v('height_cm') * q
    length = Math.max(length, v('length_cm'))
    breadth = Math.max(breadth, v('breadth_cm'))
  }
  const r = (n) => Math.round(n * 100) / 100
  return items.length ? { weight: r(weight), length: r(length), breadth: r(breadth), height: r(height) }
    : { weight: g.weight_kg, length: g.length_cm, breadth: g.breadth_cm, height: g.height_cm }
}

async function ship(sb, g, order, box) {
  if (!g.enabled) throw new Bad('Shipping is OFF. Switch it ON in Shipping settings.')
  if (order.payment_status !== 'paid') throw new Bad('This order is not paid.')
  if (!['confirmed', 'packed'].includes(order.status)) throw new Bad('Only confirmed or packed orders can be shipped.')
  const num = (v) => { const n = Number(v); if (!(n > 0 && n < 1000)) throw new Bad('Enter a valid weight and box size.'); return n }
  const size = { weight: num(box.weight), length: num(box.length), breadth: num(box.breadth), height: num(box.height) }

  const id = String(order.id)
  const row = await claim(sb, id)
  let srId = row.sr_order_id, shipmentId = row.shipment_id, awb = row.awb, courier = row.courier
  try {
    if (!shipmentId) {
      const a = typeof order.address === 'string' ? JSON.parse(order.address) : order.address || {}
      const items = must(await sb.from('order_items').select('*').eq('order_id', order.id))
      if (!items.length) throw new Bad('This order has no items.')
      const { data: u } = await sb.auth.admin.getUserById(order.user_id)
      const pickup = await pickupName(sb, g)
      const phone = String(a.phone || order.phone || '').replace(/\D/g, '').slice(-10)
      const ist = new Date(new Date(order.created_at).getTime() + 19800000).toISOString()
      const d = await api(sb, g, '/orders/create/adhoc', {
        // cancel ke baad dobara bhejne par naya number chahiye
        order_id: row.label_url === 'redo' ? `${id}-R${Date.now() % 100000}` : id,
        order_date: ist.slice(0, 10) + ' ' + ist.slice(11, 16),
        pickup_location: pickup,
        billing_customer_name: a.name || 'Customer', billing_last_name: '',
        billing_address: [a.house, a.area].filter(Boolean).join(', '), billing_address_2: a.landmark || '',
        billing_city: a.city, billing_state: a.state, billing_pincode: String(a.pin || ''), billing_country: 'India',
        billing_email: u?.user?.email || g.email, billing_phone: phone,
        shipping_is_billing: true,
        order_items: items.map((i, n) => ({ name: (i.name + (i.size ? ` (${i.size})` : '')).slice(0, 200), sku: `${id}-${n + 1}`, units: i.qty, selling_price: Number(i.unit_price) })),
        payment_method: 'Prepaid', sub_total: Number(order.total),
        ...size,
      })
      if (!d.shipment_id) throw new Bad('Shiprocket: ' + (d.message || 'order was not created'))
      srId = String(d.order_id); shipmentId = String(d.shipment_id)
      await setRow(sb, id, { sr_order_id: srId, shipment_id: shipmentId, label_url: null })
    }
    if (!awb) {
      const d = await api(sb, g, '/courier/assign/awb', { shipment_id: Number(shipmentId) })
      awb = d.response?.data?.awb_code
      courier = d.response?.data?.courier_name
      if (!awb) throw new Bad('Courier was not assigned: ' + (d.response?.data?.awb_assign_error || d.message || 'check wallet balance and pincode'))
      await setRow(sb, id, { awb, courier })
    }
  } catch (e) {
    await setRow(sb, id, { last_status: 'ERROR' })
    if (/pickup/i.test(e.message) && !/exact names/.test(e.message)) {
      try { e.message += ' | Available pickup names: ' + (await pickupList(sb, g)).map((x) => x.pickup_location).join(', ') } catch { /* ignore */ }
    }
    throw e
  }
  await setRow(sb, id, { last_status: 'AWB ASSIGNED' })
  const patch = { status: 'packed', awb, courier: courier || '' }
  must(await sb.from('orders').update(patch).eq('id', order.id))
  return { patch, warnings: await pickupAndLabel(sb, g, id, shipmentId) }
}

async function cancel(sb, g, order) {
  const id = String(order.id), row = await rowOf(sb, id)
  if (!row?.sr_order_id) return { patch: {} }
  await api(sb, g, '/orders/cancel', { ids: [Number(row.sr_order_id)] })
  await setRow(sb, id, { sr_order_id: null, shipment_id: null, awb: null, courier: null, label_url: 'redo', last_status: 'CANCELLED' })
  const patch = { awb: null, courier: null }
  must(await sb.from('orders').update(patch).eq('id', order.id))
  return { patch: { awb: '', courier: '' } }
}

export const POST = async (request) => {
  try {
    const sb = svc()
    const token = (request.headers.get('authorization') || '').replace(/^Bearer /, '')
    const { data } = token ? await sb.auth.getUser(token) : { data: null }
    if (!data?.user) throw new Bad('Please login again.', 401)
    if (!must(await sb.from('admin_users').select('user_id').eq('user_id', data.user.id).maybeSingle())) throw new Bad('Not allowed.', 403)

    const b = await request.json().catch(() => ({}))
    const g = must(await sb.from('shipping_gateway').select('*').eq('id', 1).maybeSingle())
    if (!g) throw new Bad('Run shiprocket.sql first.')
    if (b.action === 'test') { await login(sb, g); const pickup = await pickupName(sb, g); return json({ ok: true, pickup }) }
    if (b.action === 'pickups') {
      await login(sb, g)
      const list = await pickupList(sb, g)
      return json({ pickups: list.map((x) => ({ name: x.pickup_location, city: x.city, pin: x.pin_code, verified: x.phone_verified })) })
    }

    const order = must(await sb.from('orders').select('*').eq('id', String(b.orderId || '')).maybeSingle())
    if (!order) throw new Bad('Order not found.', 404)
    if (b.action === 'info') {
      return json({ shipment: await rowOf(sb, String(order.id)), enabled: g.enabled, box: await parcel(sb, g, order.id) })
    }
    if (b.action === 'ship') return json(await ship(sb, g, order, b.box || {}))
    if (b.action === 'cancel') return json(await cancel(sb, g, order))
    if (b.action === 'label') {
      const row = await rowOf(sb, String(order.id))
      if (!row?.awb) throw new Bad('Ship the order first.')
      return json({ patch: {}, warnings: await pickupAndLabel(sb, g, String(order.id), row.shipment_id) })
    }
    throw new Bad('Unknown action.')
  } catch (e) {
    if (e instanceof Bad) return json({ error: e.message }, e.status === 401 && !/login again/.test(e.message) ? 502 : e.status)
    console.error(e)
    return json({ error: 'Something went wrong. Check the Vercel logs.' }, 500)
  }
}
