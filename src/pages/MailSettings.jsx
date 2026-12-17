import { useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { audit } from '../lib/audit'
import { fmtDT } from '../lib/format'
import { mailApi } from '../lib/mailApi'
import { DEFAULTS, PLACEHOLDERS, TEMPLATE_KEYS, buildVars, renderMail } from '../lib/mailTemplate'
import { Select } from '../components/Pickers'
import { Badge, Empty, Field, Modal, Page, Spinner, StatusBadge, useToast } from '../components/ui'

const SAMPLE_ORDER = { id: 'VE-SAMPLE', status: 'shipped', total: 1498, subtotal: 1598, discount: 100, courier: 'Delhivery', awb: '1234567890', eta: new Date(Date.now() + 4 * 864e5).toISOString(), current_location: 'Lucknow hub', status_message: 'Your parcel is moving to your city.', address: { name: 'Sample Customer', phone: '9876543210', house: '12 Sample Street', area: 'Civil Lines', city: 'Kashipur', state: 'Uttarakhand', pin: '244713' } }
const SAMPLE_ITEMS = [{ name: 'Cotton Suit Set', size: 'M', qty: 1, unit_price: 899 }, { name: 'Printed Dupatta', size: '', qty: 1, unit_price: 699 }]
const HOOK = (typeof window !== 'undefined' ? window.location.origin : '') + '/api/mail-hook'
const COLS = ['enabled', 'subject', 'heading', 'body', 'button_text', 'button_url', 'show_items', 'show_tracking', 'show_address', 'show_review']

export default function MailSettings() {
  const toast = useToast()
  const [g, setG] = useState(null), [f, setF] = useState({}), [det, setDet] = useState(null), [rows, setRows] = useState({}), [log, setLog] = useState(null)
  const [busy, setBusy] = useState(false), [testTo, setTestTo] = useState(''), [edit, setEdit] = useState(null)

  const load = async () => {
    const { data, error } = await supabase.rpc('ve_admin_get_mail')
    if (error) return toast.err(error.message)
    setG(data); setF({ ...data, resend_key: '', smtp_pass: '', webhook_secret: '' })
    mailApi('details').then(setDet, () => {})
    const [t, l] = await Promise.all([supabase.from('mail_templates').select('*'), supabase.from('mail_log').select('*').order('at', { ascending: false }).limit(30)])
    setRows(Object.fromEntries((t.data || []).map((r) => [r.key, r]))); setLog(l.data || [])
  }
  useEffect(() => { load() }, []) // eslint-disable-line
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }))
  const tpl = (k) => ({ ...DEFAULTS[k], ...(rows[k] || {}), key: k })

  const save = async () => {
    if (f.enabled && f.provider === 'gmail') { if (!f.smtp_user?.trim() || (!g.has_smtp && !f.smtp_pass?.trim())) return toast.err('Enter the Gmail address and App Password before switching emails ON.') }
    else {
      if (f.enabled && !g.has_key && !f.resend_key.trim()) return toast.err('Enter the Resend API key before switching emails ON.')
      if (f.enabled && f.provider !== 'resend_test' && !f.from_email?.trim()) return toast.err('Enter the From email before switching emails ON.')
    }
    setBusy(true)
    const { error } = await supabase.rpc('ve_admin_set_mail', { p: { ...f, enabled: !!f.enabled } })
    setBusy(false)
    if (error) return toast.err(error.message)
    audit('mail_settings_update', { enabled: !!f.enabled, key_changed: !!f.resend_key, secret_changed: !!f.webhook_secret }); toast.ok('Saved.'); load()
  }
  const test = async (key, draft) => {
    setBusy(true)
    try { await mailApi('test', { to: testTo, key: key || 'order_placed', draft }); toast.ok('Test email sent to ' + testTo) } catch (e) { toast.err(e.message) }
    setBusy(false)
  }
  const saveTpl = async (t) => {
    const row = { key: t.key, updated_at: new Date().toISOString() }; COLS.forEach((c) => { row[c] = t[c] ?? (typeof DEFAULTS[t.key][c] === 'boolean' ? false : null) })
    const { error } = await supabase.from('mail_templates').upsert(row, { onConflict: 'key' })
    if (error) { toast.err(error.message); return false }
    audit('mail_template_update', { key: t.key, enabled: row.enabled }); await load(); return true
  }
  const flip = async (k) => { const t = tpl(k); if (await saveTpl({ ...t, enabled: !t.enabled })) toast.ok(`${DEFAULTS[k].label} is ${!t.enabled ? 'ON' : 'OFF'}.`) }

  return (
    <Page title="Email settings" sub="Automatic emails to customers: order placed, every status change, delivered + review, sign-in. Switch each one ON or OFF and edit its words.">
      {!g ? <Spinner /> : <>
        <div className="card wide">
          <h3>Sending <Badge kind={g.enabled ? 'green' : 'red'}>{g.enabled ? 'ON' : 'OFF'}</Badge></h3>
          <label className="jb big"><input type="checkbox" checked={!!f.enabled} onChange={(e) => setF((s) => ({ ...s, enabled: e.target.checked }))} /><span>All customer emails are {f.enabled ? 'ON' : 'OFF'}</span></label>
          <div className="fgrid">
            <Field label="Send emails using"><Select value={f.provider || 'resend'} onChange={(v) => setF((s) => ({ ...s, provider: v }))} title="Send emails using" options={[{ v: 'gmail', l: 'Gmail (any Gmail address)' }, { v: 'resend', l: 'Resend (own domain)' }, { v: 'resend_test', l: 'Resend (no domain, test only)' }]} /></Field>
            <Field label="From name"><input value={f.from_name || ''} onChange={set('from_name')} placeholder="Verma Emporium" /></Field>
            {f.provider === 'gmail' ? <>
              <Field label="Gmail address" hint="Customers will see mail coming from this address."><input type="email" value={f.smtp_user || ''} onChange={set('smtp_user')} placeholder="yourshop@gmail.com" autoComplete="off" /></Field>
              <Field label={g.has_smtp ? 'App Password (saved)' : 'App Password'} hint="Not your Gmail password. Google Account > Security > 2-Step Verification ON > App passwords > create one (16 letters)."><input type="password" autoComplete="new-password" value={f.smtp_pass || ''} onChange={set('smtp_pass')} placeholder={g.has_smtp ? 'Leave empty to keep the saved one' : 'xxxx xxxx xxxx xxxx'} /></Field>
            </> : <>
              <Field label={g.has_key ? 'Resend API key (saved)' : 'Resend API key'} hint="From resend.com > API Keys. It is stored on the server and never shown again."><input type="password" autoComplete="new-password" value={f.resend_key || ''} onChange={set('resend_key')} placeholder={g.has_key ? 'Leave empty to keep the saved key' : 're_...'} /></Field>
              {f.provider === 'resend_test'
                ? <p className="err full">Only the API key is needed. Mail is sent from Resend's own address (onboarding@resend.dev) and Resend delivers it ONLY to the email you signed up with in Resend. Real customers will not receive it. Use this just for testing.</p>
                : <Field label="From email" hint="Must be on a domain you verified in Resend, e.g. orders@yourdomain.com"><input value={f.from_email || ''} onChange={set('from_email')} /></Field>}
            </>}
            <Field label="Reply-to email" hint="Where customer replies go. Empty = the sending address."><input value={f.reply_to || ''} onChange={set('reply_to')} /></Field>
          </div>
        </div>

        <div className="card wide">
          <h3>Shop details shown in every email</h3>
          <p className="muted small">Leave a box empty to use what is already saved in your website settings (name, logo, phone, address).{det ? <> Right now emails use: <b>{det.biz.name}</b>{det.biz.phone ? ' · ' + det.biz.phone : ''}{det.biz.address ? ' · ' + det.biz.address : ''}.</> : null}</p>
          {det ? (det.biz.logo ? <div className="logoprev"><img src={det.biz.logo} alt="Logo" />{det.biz.logoIsSvg ? <span className="err">This logo is an SVG. Email apps cannot show SVG: paste a PNG or JPG logo link below.</span> : <span className="muted small">Logo used in emails</span>}</div> : <p className="err">No logo found. Paste a PNG or JPG logo link below.</p>) : null}
          <div className="fgrid">
            <Field label="Shop name"><input value={f.biz_name || ''} onChange={set('biz_name')} placeholder={det?.biz.name} /></Field>
            <Field label="Logo link (PNG or JPG)"><input value={f.biz_logo || ''} onChange={set('biz_logo')} placeholder="https://..." /></Field>
            <Field label="Phone"><input value={f.biz_phone || ''} onChange={set('biz_phone')} placeholder={det?.biz.phone} /></Field>
            <Field label="Support email"><input value={f.biz_email || ''} onChange={set('biz_email')} placeholder={det?.biz.email} /></Field>
            <Field label="Address"><input value={f.biz_address || ''} onChange={set('biz_address')} placeholder={det?.biz.address} /></Field>
            <Field label="Opening hours"><input value={f.biz_hours || ''} onChange={set('biz_hours')} placeholder="Mon-Sat, 10 AM - 8 PM" /></Field>
            <Field label="Brand colour" hint="Use your website's main colour, like #1f4e8c"><div className="pwrow"><input value={f.accent || ''} onChange={set('accent')} placeholder="#1f4e8c" /><input type="color" aria-label="Pick colour" value={/^#[0-9a-f]{6}$/i.test(f.accent || '') ? f.accent : '#1f4e8c'} onChange={set('accent')} style={{ width: 48, padding: 2, height: 40 }} /></div></Field>
            <Field label="Website link"><input value={f.site_url || ''} onChange={set('site_url')} placeholder="https://verma-emporium.vercel.app" /></Field>
            <Field label="'My orders' page link" hint="The button on order emails opens this."><input value={f.orders_url || ''} onChange={set('orders_url')} placeholder="https://verma-emporium.vercel.app/orders" /></Field>
            <Field label="Review page link" hint="The button on the delivered email opens this."><input value={f.review_url || ''} onChange={set('review_url')} /></Field>
            <label className="fld full"><span className="fl">Small text at the bottom</span><input value={f.footer_note || ''} onChange={set('footer_note')} maxLength={200} /></label>
          </div>
          <div className="bar"><button className="btn pri" disabled={busy} onClick={save}>{busy ? 'Please wait…' : 'Save settings'}</button>
            <input className="search" type="email" placeholder="your@email.com" value={testTo} onChange={(e) => setTestTo(e.target.value)} /><button className="btn" disabled={busy || !testTo || !(g.provider === 'gmail' ? g.has_smtp : g.has_key)} onClick={() => test('order_placed')}>Send test email</button></div>
        </div>

        <div className="card wide">
          <h3>Automatic sending (order placed + status changes)</h3>
          <p className="muted small">Create one webhook in Supabase, Database, Webhooks: table <code>orders</code>, events Insert and Update, method POST, URL below, and add the HTTP header <code>x-webhook-secret</code> with the secret. This also catches status changes done by the courier, not only by you.</p>
          <p className="small">URL: <code>{HOOK}</code></p>
          <div className="fgrid"><Field label={g.has_secret ? 'Webhook secret (saved)' : 'Webhook secret'} hint="Generate, copy it into Supabase, then Save settings."><input value={f.webhook_secret || ''} onChange={set('webhook_secret')} autoComplete="off" placeholder={g.has_secret ? 'Leave empty to keep the saved secret' : ''} /></Field></div>
          <div className="bar"><button className="btn" onClick={() => setF((s) => ({ ...s, webhook_secret: crypto.randomUUID().replace(/-/g, '') + crypto.randomUUID().replace(/-/g, '') }))}>Generate secret</button><button className="btn pri" disabled={busy} onClick={save}>Save settings</button></div>
        </div>

        <h4>Emails</h4>
        <div className="clist">{TEMPLATE_KEYS.map((k) => { const t = tpl(k); return (
          <div key={k} className="crow mrow"><span className="ct"><b>{DEFAULTS[k].label}</b><small>{DEFAULTS[k].when}</small></span>
            <span className="cm"><label className="jb" title="ON / OFF"><input type="checkbox" checked={!!t.enabled} onChange={() => flip(k)} aria-label={DEFAULTS[k].label + ' on or off'} /></label><button className="btn sm" onClick={() => setEdit(t)}>Edit</button></span></div>) })}</div>

        <h4>Recent emails</h4>
        {!log ? <Spinner /> : !log.length ? <Empty>No email sent yet.</Empty> : <div className="tw"><table className="tbl static"><thead><tr><th>When</th><th>To</th><th>Email</th><th>Order</th><th>Result</th></tr></thead><tbody>{log.map((r) => <tr key={r.id}><td>{fmtDT(r.at)}</td><td>{r.to_email}</td><td>{DEFAULTS[r.template_key]?.label || r.template_key}</td><td>{r.order_id || '-'}</td><td><StatusBadge s={r.status === 'sent' ? 'completed' : r.status} />{r.error ? <small className="muted"> {r.error}</small> : null}</td></tr>)}</tbody></table></div>}
      </>}
      {edit ? <Editor t={edit} det={det} testTo={testTo} onClose={() => setEdit(null)} onSave={async (t) => { if (await saveTpl(t)) { toast.ok('Saved.'); setEdit(null) } }} onTest={test} setTestTo={setTestTo} hasKey={g?.provider === 'gmail' ? g?.has_smtp : g?.has_key} busy={busy} /> : null}
    </Page>
  )
}

function Editor({ t, det, testTo, setTestTo, onClose, onSave, onTest, hasKey, busy }) {
  const [d, setD] = useState(t), last = useRef('body')
  const set = (k) => (e) => setD((s) => ({ ...s, [k]: e.target.value })), chk = (k) => (e) => setD((s) => ({ ...s, [k]: e.target.checked }))
  const add = (p) => setD((s) => ({ ...s, [last.current]: (s[last.current] || '') + `{{${p}}}` }))
  const html = useMemo(() => {
    const biz = det?.biz || { name: 'Verma Emporium', logo: '', phone: '', email: '', address: '', hours: '', note: '', site: '', orders: '', review: '', accent: '#1f4e8c' }
    const o = { ...SAMPLE_ORDER, status: d.key.replace('status_', '') in { packed: 1, shipped: 1, out_for_delivery: 1, delivered: 1, cancelled: 1, confirmed: 1 } ? d.key.replace('status_', '') : 'shipped' }
    const vars = buildVars({ order: o, name: 'Sample Customer', email: 'customer@example.com', biz, links: { orders: biz.orders, review: biz.review, site: biz.site }, status: o.status })
    return renderMail({ tpl: d, vars, order: o, items: SAMPLE_ITEMS, biz, baseUrl: window.location.origin, accent: biz.accent, iconMode: 'data' }).html
  }, [d, det])
  const reset = () => setD((s) => ({ ...s, ...Object.fromEntries(COLS.filter((c) => c !== 'enabled').map((c) => [c, DEFAULTS[s.key][c]])) }))
  return (
    <Modal wide title={DEFAULTS[d.key].label} onClose={onClose} foot={<><button className="btn" onClick={reset}>Reset words</button><span className="grow" /><button className="btn" onClick={onClose}>Close</button><button className="btn pri" onClick={() => onSave(d)}>Save</button></>}>
      <label className="jb big"><input type="checkbox" checked={!!d.enabled} onChange={chk('enabled')} /><span>This email is {d.enabled ? 'ON' : 'OFF'}</span></label>
      <div className="fgrid">
        <label className="fld full"><span className="fl">Subject</span><input value={d.subject || ''} maxLength={200} onFocus={() => (last.current = 'subject')} onChange={set('subject')} /></label>
        <label className="fld full"><span className="fl">Big heading</span><input value={d.heading || ''} maxLength={120} onFocus={() => (last.current = 'heading')} onChange={set('heading')} /></label>
        <label className="fld full"><span className="fl">Message</span><textarea rows={6} value={d.body || ''} maxLength={2000} onFocus={() => (last.current = 'body')} onChange={set('body')} /><small className="muted">Leave a blank line for a new paragraph. Tap a word below to insert it where you last typed.</small></label>
        <div className="full chips">{PLACEHOLDERS.map(([k, l]) => <button type="button" key={k} className="chip" title={l} onClick={() => add(k)}>{'{{' + k + '}}'}</button>)}</div>
        <Field label="Button text"><input value={d.button_text || ''} maxLength={40} onChange={set('button_text')} /></Field>
        <Field label="Button link" hint="Use {{orders_url}}, {{review_url}}, {{site_url}} or a full link."><input value={d.button_url || ''} onChange={set('button_url')} /></Field>
      </div>
      <div className="chk"><label className="jb"><input type="checkbox" checked={!!d.show_items} onChange={chk('show_items')} />Show items and total</label><label className="jb"><input type="checkbox" checked={!!d.show_tracking} onChange={chk('show_tracking')} />Show courier and tracking</label><label className="jb"><input type="checkbox" checked={!!d.show_address} onChange={chk('show_address')} />Show delivery address</label><label className="jb"><input type="checkbox" checked={!!d.show_review} onChange={chk('show_review')} />Show review stars</label></div>
      <h4>Preview (sample order)</h4>
      <iframe title="Email preview" className="mprev" sandbox="" srcDoc={html} />
      <div className="bar"><input className="search" type="email" placeholder="Send this draft to…" value={testTo} onChange={(e) => setTestTo(e.target.value)} /><button className="btn" disabled={busy || !testTo || !hasKey} onClick={() => onTest(d.key, d)}>Send test</button></div>
    </Modal>
  )
}
