import { useEffect, useState } from 'react'
import { audit } from '../lib/audit'
import { notifyApi } from '../lib/mailApi'
import { Badge, Field, Page, Spinner, useToast } from '../components/ui'

export default function OwnerAlerts() {
  const toast = useToast()
  const [g, setG] = useState(null), [f, setF] = useState({}), [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }))

  const load = async () => {
    try {
      const d = await notifyApi('get'); setG(d)
      setF({ notify_to: d.notify_to || '', from_email: d.from_email || '', from_name: d.from_name || '', resend_key: '' })
    } catch (e) { setErr(e.message) }
  }
  useEffect(() => { load() }, [])

  const save = async (extra = {}) => {
    setBusy(true)
    try {
      await notifyApi('save', { notify_to: f.notify_to, from_email: f.from_email, from_name: f.from_name, resend_key: f.resend_key, ...extra })
      audit('notify_settings_update', { key_changed: !!f.resend_key, enabled: extra.enabled ?? g?.enabled, to: f.notify_to })
      toast.ok('Saved.'); await load(); return true
    } catch (e) { toast.err(e.message); return false } finally { setBusy(false) }
  }
  const test = async () => {
    setBusy(true)
    try { const d = await notifyApi('test'); toast.ok('Test alert sent to ' + d.to + '. Check the inbox (and spam).') }
    catch (e) { toast.err(e.message) } finally { setBusy(false) }
  }
  const flip = async () => {
    setBusy(true)
    try { await notifyApi('save', { enabled: !g.enabled }); audit('notify_settings_update', { enabled: !g.enabled }); toast.ok('Owner alerts are ' + (!g.enabled ? 'ON' : 'OFF') + '.'); await load() }
    catch (e) { toast.err(e.message) } finally { setBusy(false) }
  }

  if (err) return <Page title="Owner alerts"><div className="empty">{err}</div></Page>
  return (
    <Page title="Owner alerts" sub="Emails to YOU for every new order, payment, return and website update. Separate from the customer emails.">
      {!g ? <Spinner /> : <>
        {!g.exists ? <p className="err">Not set up yet. Run SETUP-owner-alerts.sql once in Supabase, then come back here.</p> : null}
        <div className="card wide">
          <div className="sumh"><h3>Alerts <Badge kind={g.enabled ? 'green' : 'red'}>{g.enabled ? 'ON' : 'OFF'}</Badge> <Badge kind={g.hasSecret ? 'green' : 'amber'}>{g.hasSecret ? 'Webhook secret saved' : 'Webhook secret missing'}</Badge></h3>
            <span className="sumb"><label className="jb" title="Owner alerts ON / OFF"><input type="checkbox" checked={!!g.enabled} onChange={flip} disabled={busy} aria-label="Owner alerts on or off" /></label></span></div>
          <div className="fgrid">
            <Field label="Send alerts to" hint="One or more emails, separated by comma. With no domain in Resend this must be the email you signed up with in Resend."><input type="text" value={f.notify_to || ''} onChange={set('notify_to')} placeholder="you@example.com" autoComplete="off" /></Field>
            <Field label={g.hasKey ? 'Resend API key (saved)' : 'Resend API key'} hint="From resend.com, API Keys. Stored on the server, never shown again."><input type="password" autoComplete="new-password" value={f.resend_key || ''} onChange={set('resend_key')} placeholder={g.hasKey ? 'Leave empty to keep the saved key' : 're_...'} /></Field>
            <Field label="From email" hint="Leave as onboarding@resend.dev if you have no domain. With a verified domain use e.g. alerts@yourdomain.com."><input value={f.from_email || ''} onChange={set('from_email')} placeholder="onboarding@resend.dev" /></Field>
            <Field label="From name"><input value={f.from_name || ''} onChange={set('from_name')} placeholder="Shop Alerts" /></Field>
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
            <button className="btn pri" disabled={busy} onClick={() => save()}>{busy ? 'Please wait' : 'Save'}</button>
            <button className="btn" disabled={busy || !g.hasKey} onClick={test}>Send test alert</button>
          </div>
          <p className="muted small">Webhook address: <code>{window.location.origin}/api/notify-hook</code>. The webhook secret is set once by the SQL file; if you ever change it you must run the SQL again.</p>
        </div>
      </>}
    </Page>
  )
}
