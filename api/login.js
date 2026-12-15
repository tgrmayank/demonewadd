/* Admin login. The password is checked HERE (server), with rate limits, so the browser never talks to the login directly. */
import { createClient } from '@supabase/supabase-js'

const url = () => process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
const mk = (key) => createClient(url(), key, { auth: { persistSession: false, autoRefreshToken: false } })
const svc = () => mk(process.env.SUPABASE_SERVICE_ROLE_KEY)
const anon = () => mk(process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY)
const json = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const BAD = 'Wrong email or password.'

export const POST = async (request) => {
  try {
    const ip = (request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'unknown').split(',')[0].trim()
    const allow = (process.env.ADMIN_ALLOWED_IPS || '').split(',').map((x) => x.trim()).filter(Boolean)
    if (allow.length && !allow.includes(ip)) { await sleep(800); return json({ error: BAD }, 401) }

    const b = await request.json().catch(() => ({}))
    const email = String(b.email || '').trim().toLowerCase(), password = String(b.password || '')
    if (!/^[^\s@]{1,64}@[^\s@]{1,190}$/.test(email) || password.length < 6 || password.length > 200) { await sleep(600); return json({ error: BAD }, 401) }

    const sb = svc()
    const hit = async (bucket) => { const { data, error } = await sb.rpc('ve_rl_hit', { p_bucket: bucket, p_window: 900 }); if (error) throw error; return data }
    const [byIp, byMail] = [await hit('ip:' + ip), await hit('em:' + email)]
    if (byIp > 20 || byMail > 5) return json({ error: 'Too many attempts. Please try again after 15 minutes.' }, 429)

    const { data, error } = await anon().auth.signInWithPassword({ email, password })
    if (error || !data?.session) { await sleep(600 + Math.random() * 500); return json({ error: BAD }, 401) }

    const { data: adm } = await sb.from('admin_users').select('user_id').eq('user_id', data.user.id).maybeSingle()
    if (!adm) { try { await sb.auth.admin.signOut(data.session.access_token) } catch { /* ignore */ } await sleep(600); return json({ error: BAD }, 401) }

    await sb.rpc('ve_rl_clear', { p_bucket: 'em:' + email })
    await sb.from('admin_audit').insert({ admin_id: data.user.id, admin_email: email, action: 'login', detail: { ip } })
    return json({ access_token: data.session.access_token, refresh_token: data.session.refresh_token })
  } catch (e) {
    console.error(e)
    return json({ error: 'Login is not available right now. Please try again.' }, 500)
  }
}
