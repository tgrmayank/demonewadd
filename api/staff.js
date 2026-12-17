/* Staff accounts. Only the main admin (not staff) can use this. */
import { createClient } from '@supabase/supabase-js'
import { ALL_PERMS } from '../src/lib/perms.js'

const json = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })
class Bad extends Error { constructor(m, s = 400) { super(m); this.status = s } }
const must = ({ data, error }) => { if (error) throw error; return data }
const svc = () => createClient(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } })
const perms = (p) => [...new Set((Array.isArray(p) ? p : []).filter((x) => ALL_PERMS.includes(x)))]
const okPw = (p) => typeof p === 'string' && p.length >= 12 && p.length <= 100 && /[a-z]/.test(p) && /[A-Z]/.test(p) && /\d/.test(p)
const PW = 'Password needs 12+ characters with capital letters, small letters and numbers.'

export const POST = async (request) => {
  try {
    const sb = svc()
    const token = (request.headers.get('authorization') || '').replace(/^Bearer /, '')
    const { data } = token ? await sb.auth.getUser(token) : { data: null }
    const me = data?.user
    if (!me) throw new Bad('Please login again.', 401)
    if (!must(await sb.from('admin_users').select('user_id').eq('user_id', me.id).maybeSingle())) throw new Bad('Not allowed.', 403)
    if (must(await sb.from('staff_profiles').select('user_id').eq('user_id', me.id).maybeSingle())) throw new Bad('Only the main admin can manage staff.', 403)

    const b = await request.json().catch(() => ({}))
    const log = (action, detail) => sb.from('admin_audit').insert({ admin_id: me.id, admin_email: me.email, action, detail })
    const target = async () => {
      const row = must(await sb.from('staff_profiles').select('*').eq('user_id', String(b.userId || '')).maybeSingle())
      if (!row) throw new Bad('Staff member not found.', 404)
      return row
    }

    if (b.action === 'create') {
      const email = String(b.email || '').trim().toLowerCase(), name = String(b.name || '').trim().slice(0, 80)
      if (!/^[^\s@]{1,64}@[^\s@]{1,190}$/.test(email)) throw new Bad('Enter a valid email.')
      if (!okPw(b.password)) throw new Bad(PW)
      const p = perms(b.permissions)
      if (!p.length) throw new Bad('Give at least one permission.')
      const { data: cu, error } = await sb.auth.admin.createUser({ email, password: b.password, email_confirm: true, user_metadata: { full_name: name, staff: true } })
      if (error || !cu?.user) throw new Bad(/already|registered|exists/i.test(error?.message || '') ? 'This email already has an account.' : 'Could not create the login: ' + (error?.message || ''))
      const id = cu.user.id
      try {
        must(await sb.from('staff_profiles').insert({ user_id: id, email, name, permissions: p, active: true, created_by: me.id }))
        must(await sb.from('admin_users').insert({ user_id: id }))
      } catch (e) { await sb.auth.admin.deleteUser(id); throw e }
      await log('staff_create', { email, permissions: p })
      return json({ ok: true, userId: id })
    }

    if (b.action === 'update') {
      const row = await target(), patch = { updated_at: new Date().toISOString() }
      if (b.name !== undefined) patch.name = String(b.name).trim().slice(0, 80)
      if (b.permissions !== undefined) { patch.permissions = perms(b.permissions); if (!patch.permissions.length) throw new Bad('Give at least one permission.') }
      if (b.active !== undefined) {
        patch.active = !!b.active
        if (patch.active) { await sb.from('admin_users').upsert({ user_id: row.user_id }) }
        else {
          must(await sb.from('admin_users').delete().eq('user_id', row.user_id))
          await sb.auth.admin.signOut(row.user_id, 'global').catch(() => {})
        }
      }
      must(await sb.from('staff_profiles').update(patch).eq('user_id', row.user_id))
      await log('staff_update', { email: row.email, ...(b.permissions !== undefined ? { permissions: patch.permissions } : {}), ...(b.active !== undefined ? { active: patch.active } : {}) })
      return json({ ok: true })
    }

    if (b.action === 'password') {
      const row = await target()
      if (!okPw(b.password)) throw new Bad(PW)
      const { error } = await sb.auth.admin.updateUserById(row.user_id, { password: b.password })
      if (error) throw new Bad('Could not change the password.')
      await log('staff_password', { email: row.email })
      return json({ ok: true })
    }

    if (b.action === 'remove') {
      const row = await target()
      must(await sb.from('admin_users').delete().eq('user_id', row.user_id))
      must(await sb.from('staff_profiles').delete().eq('user_id', row.user_id))
      const { error } = await sb.auth.admin.deleteUser(row.user_id)
      if (error) await sb.auth.admin.updateUserById(row.user_id, { ban_duration: '876000h' })
      await log('staff_remove', { email: row.email })
      return json({ ok: true })
    }
    throw new Bad('Unknown action.')
  } catch (e) {
    if (e instanceof Bad) return json({ error: e.message }, e.status)
    console.error(e)
    return json({ error: 'Something went wrong. Check the Vercel logs.' }, 500)
  }
}
