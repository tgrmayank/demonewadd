/* Owner alert settings, edited from the admin panel (page "Owner alerts").
   Owner admin only. The API key and the secret are NEVER sent back to the browser.
   actions: get | save | test */
import { Bad, json, svc } from './_mail.js'
import { loadCfg, sendOwner } from './_notify.js'
import { fmtIST } from '../src/lib/mailTemplate.js'

const must = ({ data, error }) => { if (error) throw error; return data }
const EMAIL = /^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/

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
    if (staff) throw new Bad('Only the owner can change this.', 403)

    const b = await request.json().catch(() => ({}))

    if (b.action === 'get') {
      const c = await loadCfg(sb)
      const { data: row } = await sb.from('notify_settings').select('id').eq('id', 1).maybeSingle()
      return json({ exists: !!row, enabled: c.enabled, notify_to: c.to.join(', '), from_email: c.from, from_name: c.name, hasKey: !!c.key, hasSecret: !!c.secret })
    }

    if (b.action === 'save') {
      const patch = { id: 1, updated_at: new Date().toISOString() }
      if (typeof b.enabled === 'boolean') patch.enabled = b.enabled
      if (b.notify_to !== undefined) {
        const list = String(b.notify_to).split(',').map((x) => x.trim()).filter(Boolean)
        if (!list.length) throw new Bad('Enter at least one email to send alerts to.')
        const badOne = list.find((x) => !EMAIL.test(x)); if (badOne) throw new Bad('Not a valid email: ' + badOne)
        patch.notify_to = list.join(', ')
      }
      if (b.from_email !== undefined) {
        const v = String(b.from_email).trim()
        if (v && !EMAIL.test(v)) throw new Bad('From email is not valid.')
        patch.from_email = v || 'onboarding@resend.dev'
      }
      if (b.from_name !== undefined) patch.from_name = String(b.from_name).replace(/[<>"]/g, '').trim().slice(0, 60) || 'Shop Alerts'
      const k = String(b.resend_key || '').trim()
      if (k) { if (!/^re_[A-Za-z0-9_\-]{10,}$/.test(k)) throw new Bad('That does not look like a Resend API key (it starts with re_).'); patch.resend_key = k }
      must(await sb.from('notify_settings').upsert(patch, { onConflict: 'id' }).select('id'))
      return json({ ok: true })
    }

    if (b.action === 'test') {
      const c = await loadCfg(sb)
      if (!c.key) throw new Bad('Save the Resend API key first.')
      if (!c.to.length) throw new Bad('Save the email to send alerts to first.')
      try {
        await sendOwner(c, { subject: '[Shop] Test alert - it works', html: `<div style="font-family:Arial,sans-serif;padding:20px"><h2 style="margin:0 0 8px">Owner alerts are working</h2><p style="color:#374151">You will get an email like this for every new order, payment and website update.</p><p style="color:#9ca3af;font-size:12px">${fmtIST()}</p></div>`, text: 'Owner alerts are working.' })
      } catch (e) {
        const m = String(e.message || e)
        if (/testing emails|own email|verify a domain/i.test(m)) throw new Bad('Resend lets you email only the address you signed up with until a domain is verified. Put exactly that email in "Send alerts to".', 502)
        throw new Bad(m.slice(0, 200), 502)
      }
      return json({ ok: true, to: c.to.join(', ') })
    }
    throw new Bad('Unknown action.')
  } catch (e) {
    if (e instanceof Bad) return json({ error: e.message }, e.status)
    console.error('notify-settings', e)
    return json({ error: 'Something went wrong. Did you run SETUP-owner-alerts.sql in Supabase? Check the Vercel logs.' }, 500)
  }
}
