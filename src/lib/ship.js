import { supabase } from './supabase'
export async function shipApi(action, extra = {}) {
  const { data } = await supabase.auth.getSession()
  const r = await fetch('/api/ship', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + data.session?.access_token }, body: JSON.stringify({ action, ...extra }) })
  const d = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(d.error || 'Request failed (' + r.status + ')')
  return d
}
