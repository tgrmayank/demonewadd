import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { audit } from '../lib/audit'
import { shipApi } from '../lib/ship'
import { Badge, Field, Page, Spinner, useToast } from '../components/ui'

const HOOK_URL = 'https://verma-emporium.vercel.app/api/courier-update'

export default function Shipping() {
  const toast = useToast()
  const [g, setG] = useState(null), [f, setF] = useState({}), [busy, setBusy] = useState(false), [pk, setPk] = useState([])
  const load = async () => {
    const { data, error } = await supabase.rpc('ve_admin_get_shipping')
    if (error) return toast.err(error.message)
    setG(data); setF({ ...data, password: '', webhook: '' })
  }
  useEffect(() => { load() }, []) // eslint-disable-line
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }))
  const save = async () => {
    if (f.enabled && (!f.email?.trim() || (!g.has_password && !f.password))) return toast.err('Enter the API email and password before switching ON.')
    setBusy(true)
    const { error } = await supabase.rpc('ve_admin_set_shipping', {
      p_enabled: !!f.enabled, p_email: f.email || '', p_password: f.password, p_webhook: f.webhook, p_pickup: f.pickup_location || '',
      p_length: Number(f.length_cm) || null, p_breadth: Number(f.breadth_cm) || null, p_height: Number(f.height_cm) || null, p_weight: Number(f.weight_kg) || null,
    })
    setBusy(false)
    if (error) return toast.err(error.message)
    audit('shipping_update', { enabled: !!f.enabled, password_changed: !!f.password, webhook_changed: !!f.webhook }); toast.ok('Saved.'); load()
  }
  const test = async () => {
    setBusy(true)
    try { const d = await shipApi('test'); toast.ok('Shiprocket connected. Pickup: ' + d.pickup) } catch (e) { toast.err(e.message) }
    setBusy(false)
  }
  const fetchPickups = async () => {
    setBusy(true)
    try { const d = await shipApi('pickups'); setPk(d.pickups || []); if (!d.pickups?.length) toast.err('No pickup address in Shiprocket.') } catch (e) { toast.err(e.message) }
    setBusy(false)
  }
  return (
    <Page title="Shipping" sub="Shiprocket settings.">
      {!g ? <Spinner /> : (
        <div className="card wide">
          <h3>Shiprocket <Badge kind={g.enabled ? 'green' : 'red'}>{g.enabled ? 'ON' : 'OFF'}</Badge></h3>
          <label className="jb big"><input type="checkbox" checked={!!f.enabled} onChange={(e) => setF((s) => ({ ...s, enabled: e.target.checked }))} /><span>Shipping is {f.enabled ? 'ON' : 'OFF'}</span></label>
          <div className="fgrid">
            <Field label="API user email" hint="The user created in Shiprocket > Settings > API"><input value={f.email || ''} onChange={set('email')} autoComplete="off" /></Field>
            <Field label={g.has_password ? 'API password (saved)' : 'API password'}><input type="password" value={f.password || ''} onChange={set('password')} placeholder={g.has_password ? 'Leave empty to keep the saved password' : ''} autoComplete="new-password" /></Field>
            <Field label="Pickup location name" hint="Exactly the same name as in Shiprocket"><input value={f.pickup_location || ''} onChange={set('pickup_location')} /></Field>
            <Field label="Default weight (kg)"><input type="number" step="0.1" value={f.weight_kg ?? ''} onChange={set('weight_kg')} /></Field>
            <Field label="Default length (cm)"><input type="number" value={f.length_cm ?? ''} onChange={set('length_cm')} /></Field>
            <Field label="Default breadth (cm)"><input type="number" value={f.breadth_cm ?? ''} onChange={set('breadth_cm')} /></Field>
            <Field label="Default height (cm)"><input type="number" value={f.height_cm ?? ''} onChange={set('height_cm')} /></Field>
            <Field label={g.has_webhook ? 'Webhook token (saved)' : 'Webhook token'} hint="Generate, copy, then Save"><input value={f.webhook || ''} onChange={set('webhook')} autoComplete="off" placeholder={g.has_webhook ? 'Leave empty to keep the saved token' : ''} /></Field>
          </div>
          <div className="bar">
            <button type="button" className="btn" disabled={busy || !g.has_password} onClick={fetchPickups}>Fetch my Shiprocket pickup locations</button>
            {pk.map((x) => <button type="button" key={x.name} className="btn sm" onClick={() => setF((s) => ({ ...s, pickup_location: x.name }))}>{x.name} · {x.city} {x.pin}</button>)}
          </div>
          <p className="muted small">Tap a pickup location to select it, then Save settings.</p>
          <p className="muted small">Webhook URL: <code>{HOOK_URL}</code></p>
          <div className="bar">
            <button type="button" className="btn" onClick={() => setF((s) => ({ ...s, webhook: crypto.randomUUID().replace(/-/g, '') }))}>Generate token</button>
            <button type="button" className="btn" disabled={busy || !g.has_password} onClick={test}>Test connection</button>
            <button type="button" className="btn pri" disabled={busy} onClick={save}>{busy ? 'Please wait…' : 'Save settings'}</button>
          </div>
        </div>)}
    </Page>
  )
}
