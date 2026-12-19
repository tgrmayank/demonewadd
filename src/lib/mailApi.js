import { supabase } from './supabase'
const call = async (url, body) => {
  const { data } = await supabase.auth.getSession()
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + data.session?.access_token }, body: JSON.stringify(body) })
  const d = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(d.error || 'Request failed (' + r.status + ')')
  return d
}
export const mailApi = (action, extra = {}) => call('/api/mail', { action, ...extra })
export const notifyApi = (action, extra = {}) => call('/api/notify-settings', { action, ...extra })
export const staffApi = (action, extra = {}) => call('/api/staff', { action, ...extra })
/* Delete an order for good (owner only). Server file: api/order-delete.js */
export const orderApi = (action, extra = {}) => call('/api/order-delete', { action, ...extra })
