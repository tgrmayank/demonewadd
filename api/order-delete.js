/* Delete one order for good: the order row AND everything that belongs to it in the database.
   Owner admin only. The browser asks 3 times and sends the typed order number as proof. */
import { Bad, json, svc } from './_mail.js'

const must = ({ data, error }) => { if (error) throw error; return data }
/* a table or column that does not exist in this project is not an error here */
const IGNORE = new Set(['42P01', '42703', 'PGRST204', 'PGRST205'])
const soft = async (p) => { const r = await p; if (r.error && !IGNORE.has(r.error.code)) throw r.error; return r.data }

export const POST = async (request) => {
  const sb = svc()
  try {
    const token = (request.headers.get('authorization') || '').replace(/^Bearer /, '')
    const { data } = token ? await sb.auth.getUser(token) : { data: null }
    const user = data?.user
    if (!user) throw new Bad('Please login again.', 401)
    const adm = must(await sb.from('admin_users').select('user_id').eq('user_id', user.id).maybeSingle())
    if (!adm) throw new Bad('Not allowed.', 403)
    const staff = must(await sb.from('staff_profiles').select('user_id').eq('user_id', user.id).maybeSingle())
    if (staff) throw new Bad('Only the owner can delete orders.', 403)

    const b = await request.json().catch(() => ({}))
    const id = String(b.orderId || '').trim()
    if (!id) throw new Bad('No order given.')
    if (b.steps !== 3 || String(b.confirmId || '').trim() !== id) throw new Bad('Deleting needs all 3 confirmations.')

    const order = must(await sb.from('orders').select('*').eq('id', id).maybeSingle())
    if (!order) throw new Bad('Order not found (maybe already deleted).', 404)

    // 1. return requests of this order (+ their proof photos / video in storage)
    const rets = (await soft(sb.from('return_requests').select('id, video_path, photo_paths').eq('order_id', id))) || []
    const files = rets.flatMap((r) => [r.video_path, ...(Array.isArray(r.photo_paths) ? r.photo_paths : [])]).filter(Boolean)
    if (files.length) { try { await sb.storage.from('return-proofs').remove(files) } catch { /* files are best effort */ } }
    if (rets.length) await soft(sb.from('return_events').delete().in('return_id', rets.map((r) => r.id)))
    await soft(sb.from('return_requests').delete().eq('order_id', id))

    // 2. everything else that hangs on the order
    await soft(sb.from('shipments').delete().eq('order_id', id))
    await soft(sb.from('razorpay_payments').delete().eq('order_id', id))
    await soft(sb.from('order_events').delete().eq('order_id', id))
    await soft(sb.from('order_items').delete().eq('order_id', id))
    await soft(sb.from('mail_log').delete().eq('order_id', id))

    // 3. the order itself
    const del = await sb.from('orders').delete().eq('id', id)
    if (del.error) {
      if (del.error.code === '23503') throw new Bad('This order is still linked to another record in your database, so it could not be removed: ' + String(del.error.details || del.error.message).slice(0, 160), 409)
      throw del.error
    }

    try { await sb.from('admin_audit').insert({ admin_id: user.id, admin_email: user.email, action: 'order_deleted', detail: { id, total: order.total, status: order.status, payment_status: order.payment_status, placed: order.created_at } }) } catch { /* log is best effort */ }
    return json({ ok: true })
  } catch (e) {
    if (e instanceof Bad) return json({ error: e.message }, e.status)
    console.error('order-delete', e)
    return json({ error: 'Could not delete: ' + String(e.message || 'unknown error').slice(0, 160) }, 500)
  }
}
