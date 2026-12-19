import { useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { audit } from '../lib/audit'
import { fmtDT } from '../lib/format'
import { mailApi } from '../lib/mailApi'
import { confirmTwice } from '../lib/confirmTwice'
import { DEFAULTS, PLACEHOLDERS, TEMPLATE_KEYS, buildVars, renderMail } from '../lib/mailTemplate'
import { ImageInput } from '../components/ImageInput'
import { Select } from '../components/Pickers'
import { Badge, Empty, Field, Modal, Page, Spinner, StatusBadge, useConfirm, useToast } from '../components/ui'

const SAMPLE_ORDER = { id: 'VE-SAMPLE', status: 'shipped', total: 1498, subtotal: 1598, discount: 100, courier: 'Delhivery', awb: '1234567890', eta: new Date(Date.now() + 4 * 864e5).toISOString(), current_location: 'Lucknow hub', status_message: 'Your parcel is moving to your city.', address: { name: 'Sample Customer', phone: '9876543210', house: '12 Sample Street', area: 'Civil Lines', city: 'Kashipur', state: 'Uttarakhand', pin: '244713' } }
const SAMPLE_ITEMS = [{ name: 'Cotton Suit Set', size: 'M', qty: 1, unit_price: 899 }, { name: 'Printed Dupatta', size: '', qty: 1, unit_price: 699 }]
const HOOK = (typeof window !== 'undefined' ? window.location.origin : '') + '/api/mail-hook'
const COLS = ['enabled', 'subject', 'heading', 'body', 'button_text', 'button_url', 'show_items', 'show_tracking', 'show_address', 'show_review']
const PROV = { gmail: 'Gmail', resend: 'Resend (own domain)', resend_test: 'Resend (no domain, test only)', brevo: 'Brevo (API key only, any customer)' }
const SECRETS = { resend_key: '', smtp_pass: '', webhook_secret: '' }

/* One summary card: read-only lines + a single Edit button */
const Sum = ({ title, badge, rows, onEdit, extra, children }) => (
  <div className="card wide"><div className="sumh"><h3>{title} {badge}</h3><span className="sumb">{extra}<button className="btn sm" onClick={onEdit}>Edit</button></span></div>
    {children}<dl className="sum">{rows.filter(([, v]) => v !== undefined).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v || <span className="muted">Not set</span>}</dd></div>)}</dl></div>
)

export default function MailSettings() {
  const toast = useToast(), confirm = useConfirm()
  const [g, setG] = useState(null), [f, setF] = useState({}), [sec, setSec] = useState(null), [det, setDet] = useState(null), [rows, setRows] = useState({}), [log, setLog] = useState(null)
  const [busy, setBusy] = useState(false), [testTo, setTestTo] = useState(''), [edit, setEdit] = useState(null), [testOpen, setTestOpen] = useState(false)

  const load = async () => {
    const { data, error } = await supabase.rpc('ve_admin_get_mail')
    if (error) return toast.err(error.message)
    setG(data)
    mailApi('details').then(setDet, () => {})
    const [t, l] = await Promise.all([supabase.from('mail_templates').select('*'), supabase.from('mail_log').select('*').order('at', { ascending: false }).limit(30)])
    setRows(Object.fromEntries((t.data || []).map((r) => [r.key, r]))); setLog(l.data || [])
  }
  useEffect(() => { load() }, []) // eslint-disable-line
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }))
  const tpl = (k) => ({ ...DEFAULTS[k], ...(rows[k] || {}), key: k })
  const openSec = (name) => { setF({ ...g, ...SECRETS }); setSec(name) }

  /* sends the whole form to the server; empty secret boxes keep the saved secrets */
  const persist = async (p, ok = 'Saved.') => {
    setBusy(true)
    const { error } = await supabase.rpc('ve_admin_set_mail', { p })
    setBusy(false)
    if (error) { toast.err(error.message); return false }
    audit('mail_settings_update', { enabled: !!p.enabled, provider: p.provider, key_changed: !!(p.resend_key || p.smtp_pass), secret_changed: !!p.webhook_secret }); toast.ok(ok); await load(); return true
  }
  const ready = (p) => (p.provider === 'gmail' ? !!p.smtp_user?.trim() && (g.has_smtp || !!p.smtp_pass?.trim())
    : (g.has_key || !!p.resend_key?.trim()) && (p.provider === 'resend_test' || !!p.from_email?.trim()))  // brevo needs From email too

  const saveSec = async () => {
    if (f.enabled && !ready(f)) return toast.err(f.provider === 'gmail' ? 'Enter the Gmail address and App Password first.' : 'Enter the Resend API key' + (f.provider === 'resend_test' ? '' : ' and From email') + ' first.')
    const risky = sec !== 'shop' && (f.provider !== g.provider || f.resend_key || f.smtp_pass || f.webhook_secret || (f.smtp_user || '') !== (g.smtp_user || '') || (f.from_email || '') !== (g.from_email || ''))
    if (risky && !(await confirmTwice(confirm, { title: 'Save these security settings?', text: 'Sending keys, passwords or the webhook secret will change. If they are wrong, customers will stop getting emails.', ok: 'Save' }))) return
    if (await persist(f)) setSec(null)
  }
  const flipMaster = async () => {
    const on = !g.enabled
    if (on && !ready(g)) return toast.err('Open Edit and finish the sending details first.')
    if (!(await confirmTwice(confirm, { title: on ? 'Switch ALL customer emails ON?' : 'Switch ALL customer emails OFF?', text: on ? 'Customers will start getting emails.' : 'No customer will get any email until you switch it ON again.', danger: !on }))) return
    persist({ ...g, ...SECRETS, enabled: on }, on ? 'Emails are ON.' : 'Emails are OFF.')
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
  const hasSend = g && (g.provider === 'gmail' ? g.has_smtp : g.has_key)
  const sendLine = g && (g.provider === 'gmail' ? g.smtp_user : g.provider === 'resend_test' ? 'onboarding@resend.dev (Resend)' : g.from_email)

  return (
    <Page title="Email settings" sub="Automatic emails to customers: order placed, every status change, delivered + review, sign-in. Press Edit on a card to change it.">
      {!g ? <Spinner /> : <>
        <Sum title="Sending" badge={<Badge kind={g.enabled ? 'green' : 'red'}>{g.enabled ? 'ON' : 'OFF'}</Badge>} onEdit={() => openSec('send')}
          extra={<><label className="jb" title="All customer emails ON / OFF"><input type="checkbox" checked={!!g.enabled} onChange={flipMaster} disabled={busy} aria-label="All customer emails on or off" /></label><button className="btn sm" disabled={!hasSend} onClick={() => setTestOpen(true)}>Send test</button></>}
          rows={[['Sent using', PROV[g.provider] || g.provider], ['Sent from', sendLine], ['Key / password', hasSend ? 'Saved (hidden)' : ''], ['From name', g.from_name], ['Reply-to', g.reply_to]]} />

        <Sum title="Shop details in emails" onEdit={() => openSec('shop')} rows={[['Shop name', det?.biz.name], ['Phone', det?.biz.phone], ['Email', det?.biz.email], ['Address', det?.biz.address], ['Hours', det?.biz.hours], ['Brand colour', det ? <span className="sw"><i style={{ background: det.biz.accent }} />{det.biz.accent}</span> : ''], ['Website', g.site_url], ['My orders link', g.orders_url], ['Review link', g.review_url]]}>
          {det ? (det.biz.logo ? <div className="logoprev"><img src={det.biz.logo} alt="Logo" />{det.biz.logoIsSvg ? <span className="err">This logo is an SVG, email apps cannot show it. Upload a PNG or JPG logo.</span> : <span className="muted small">Logo used in emails</span>}</div> : <p className="err">No logo yet. Press Edit and upload your logo.</p>) : null}
        </Sum>

        <Sum title="Automatic sending (webhook)" badge={<Badge kind={g.has_secret ? 'green' : 'amber'}>{g.has_secret ? 'Secret saved' : 'Not set'}</Badge>} onEdit={() => openSec('hook')} rows={[['Webhook URL', <code key="u">{HOOK}</code>], ['Secret', g.has_secret ? 'Saved (hidden)' : '']]}>
          <p className="muted small">Supabase, Integrations, Database Webhooks: table <code>orders</code>, Insert and Update, POST, header <code>x-webhook-secret</code>. Catches courier status changes too.</p>
        </Sum>

        <h4>Emails</h4>
        <div className="clist">{TEMPLATE_KEYS.map((k) => { const t = tpl(k); return (
          <div key={k} className="crow mrow"><span className="ct"><b>{DEFAULTS[k].label}</b><small>{DEFAULTS[k].when}</small></span>
            <span className="cm"><label className="jb" title="ON / OFF"><input type="checkbox" checked={!!t.enabled} onChange={() => flip(k)} aria-label={DEFAULTS[k].label + ' on or off'} /></label><button className="btn sm" onClick={() => setEdit(t)}>Edit</button></span></div>) })}</div>

        <h4>Recent emails</h4>
        {!log ? <Spinner /> : !log.length ? <Empty>No email sent yet.</Empty> : <div className="tw"><table className="tbl static"><thead><tr><th>When</th><th>To</th><th>Email</th><th>Order</th><th>Result</th></tr></thead><tbody>{log.map((r) => <tr key={r.id}><td>{fmtDT(r.at)}</td><td>{r.to_email}</td><td>{DEFAULTS[r.template_key]?.label || r.template_key}</td><td>{r.order_id || '-'}</td><td><StatusBadge s={r.status === 'sent' ? 'completed' : r.status} />{r.error ? <small className="muted"> {r.error}</small> : null}</td></tr>)}</tbody></table></div>}
      </>}

      {sec === 'send' ? <Modal wide title="Edit sending" onClose={() => setSec(null)} foot={<><span className="grow" /><button className="btn" onClick={() => setSec(null)}>Cancel</button><button className="btn pri" disabled={busy} onClick={saveSec}>{busy ? 'Saving…' : 'Save'}</button></>}>
        <div className="fgrid">
          <Field label="Send emails using"><Select value={f.provider || 'resend'} onChange={(v) => setF((s) => ({ ...s, provider: v }))} title="Send emails using" options={[{ v: 'gmail', l: 'Gmail (any Gmail address)' }, { v: 'resend', l: 'Resend (own domain)' }, { v: 'resend_test', l: 'Resend (no domain, test only)' }, { v: 'brevo', l: 'Brevo (API key only, any customer, no domain)' }]} /></Field>
          <Field label="From name"><input value={f.from_name || ''} onChange={set('from_name')} placeholder="Verma Emporium" /></Field>
          {f.provider === 'gmail' ? <>
            <Field label="Gmail address" hint="Customers will see mail coming from this address."><input type="email" value={f.smtp_user || ''} onChange={set('smtp_user')} placeholder="yourshop@gmail.com" autoComplete="off" /></Field>
            <Field label={g.has_smtp ? 'App Password (saved)' : 'App Password'} hint="Not your Gmail password. Google Account, Security, 2-Step Verification ON, App passwords, create one (16 letters)."><input type="password" autoComplete="new-password" value={f.smtp_pass || ''} onChange={set('smtp_pass')} placeholder={g.has_smtp ? 'Leave empty to keep the saved one' : 'xxxx xxxx xxxx xxxx'} /></Field>
          </> : <>
            <Field label={(f.provider === 'brevo' ? 'Brevo' : 'Resend') + (g.has_key ? ' API key (saved)' : ' API key')} hint={f.provider === 'brevo' ? 'From brevo.com: SMTP & API, API Keys (xkeysib-...). Stored on the server, never shown again.' : 'From resend.com, API Keys. Stored on the server, never shown again.'}><input type="password" autoComplete="new-password" value={f.resend_key || ''} onChange={set('resend_key')} placeholder={g.has_key ? 'Leave empty to keep the saved key' : (f.provider === 'brevo' ? 'xkeysib-...' : 're_...')} /></Field>
            {f.provider === 'resend_test'
              ? <p className="err full">Only the API key is needed. Mail goes from Resend's own address and Resend delivers it ONLY to the email you signed up with in Resend. Customers will not receive it. Test only.</p>
              : <Field label="From email" hint={f.provider === 'brevo' ? 'Any email you own (even Gmail). Add it in Brevo, Senders, and click the verify link sent to it. No domain needed.' : 'Must be on a domain you verified in Resend, e.g. orders@yourdomain.com'}><input value={f.from_email || ''} onChange={set('from_email')} /></Field>}
          </>}
          <Field label="Reply-to email" hint="Where customer replies go. Empty = the sending address."><input value={f.reply_to || ''} onChange={set('reply_to')} /></Field>
        </div></Modal> : null}

      {sec === 'shop' ? <Modal wide title="Edit shop details" onClose={() => setSec(null)} foot={<><span className="grow" /><button className="btn" onClick={() => setSec(null)}>Cancel</button><button className="btn pri" disabled={busy} onClick={saveSec}>{busy ? 'Saving…' : 'Save'}</button></>}>
        <p className="muted small">Leave a box empty to use what is saved in your website settings.</p>
        <Field label="Logo" hint="Upload a PNG or JPG. Email apps cannot show SVG. Empty = your website's logo."><ImageInput value={f.biz_logo || ''} onChange={(u) => setF((s) => ({ ...s, biz_logo: u }))} bucket="site-images" folder="mail" /></Field>
        <div className="fgrid">
          <Field label="Shop name"><input value={f.biz_name || ''} onChange={set('biz_name')} placeholder={det?.biz.name} /></Field>
          <Field label="Phone"><input value={f.biz_phone || ''} onChange={set('biz_phone')} placeholder={det?.biz.phone} /></Field>
          <Field label="Support email"><input value={f.biz_email || ''} onChange={set('biz_email')} placeholder={det?.biz.email} /></Field>
          <Field label="Address"><input value={f.biz_address || ''} onChange={set('biz_address')} placeholder={det?.biz.address} /></Field>
          <Field label="Opening hours"><input value={f.biz_hours || ''} onChange={set('biz_hours')} placeholder="Mon-Sat, 10 AM - 8 PM" /></Field>
          <Field label="Brand colour" hint="Your website's main colour, like #1f4e8c"><div className="pwrow"><input value={f.accent || ''} onChange={set('accent')} placeholder="#1f4e8c" /><input type="color" aria-label="Pick colour" value={/^#[0-9a-f]{6}$/i.test(f.accent || '') ? f.accent : '#1f4e8c'} onChange={set('accent')} style={{ width: 48, padding: 2, height: 40 }} /></div></Field>
          <Field label="Website link"><input value={f.site_url || ''} onChange={set('site_url')} placeholder="https://vermasemporium.com" /></Field>
          <Field label="My orders page link" hint="The button on order emails opens this."><input value={f.orders_url || ''} onChange={set('orders_url')} /></Field>
          <Field label="Review page link" hint="The button on the delivered email opens this."><input value={f.review_url || ''} onChange={set('review_url')} /></Field>
          <label className="fld full"><span className="fl">Small text at the bottom</span><input value={f.footer_note || ''} onChange={set('footer_note')} maxLength={200} /></label>
        </div></Modal> : null}

      {sec === 'hook' ? <Modal title="Edit webhook secret" onClose={() => setSec(null)} foot={<><span className="grow" /><button className="btn" onClick={() => setSec(null)}>Cancel</button><button className="btn pri" disabled={busy || !f.webhook_secret} onClick={saveSec}>{busy ? 'Saving…' : 'Save'}</button></>}>
        <p className="muted small">The secret is a password shared between Supabase and this panel. Generate it, copy it, paste it as the <code>x-webhook-secret</code> header in Supabase, then Save here.</p>
        <Field label={g.has_secret ? 'New secret (a secret is already saved)' : 'Secret'}><input value={f.webhook_secret || ''} onChange={set('webhook_secret')} autoComplete="off" placeholder="Press Generate secret" /></Field>
        <div className="bar"><button className="btn" onClick={() => setF((s) => ({ ...s, webhook_secret: crypto.randomUUID().replace(/-/g, '') + crypto.randomUUID().replace(/-/g, '') }))}>Generate secret</button><button className="btn" disabled={!f.webhook_secret} onClick={() => navigator.clipboard?.writeText(f.webhook_secret).then(() => toast.ok('Copied.'))}>Copy</button></div>
      </Modal> : null}

      {testOpen ? <Modal title="Send a test email" onClose={() => setTestOpen(false)} foot={<><span className="grow" /><button className="btn" onClick={() => setTestOpen(false)}>Close</button><button className="btn pri" disabled={busy || !testTo} onClick={() => test('order_placed')}>{busy ? 'Sending…' : 'Send'}</button></>}>
        <Field label="Send to"><input type="email" value={testTo} onChange={(e) => setTestTo(e.target.value)} placeholder="your@email.com" /></Field></Modal> : null}

      {edit ? <Editor t={edit} det={det} testTo={testTo} onClose={() => setEdit(null)} onSave={async (t) => { if (await saveTpl(t)) { toast.ok('Saved.'); setEdit(null) } }} onTest={test} setTestTo={setTestTo} hasKey={hasSend} busy={busy} /> : null}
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
