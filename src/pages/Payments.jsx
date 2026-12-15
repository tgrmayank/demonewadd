import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { audit } from '../lib/audit'
import { fmtDT, money } from '../lib/format'
import { Badge, Empty, Page, Spinner, StatusBadge, useConfirm, useToast } from '../components/ui'

function Gateway() {
  const toast = useToast(), confirm = useConfirm()
  const [g, setG] = useState(null), [keyId, setKeyId] = useState(''), [secret, setSecret] = useState(''), [hook, setHook] = useState(''), [on, setOn] = useState(false), [busy, setBusy] = useState(false)
  const load = async () => {
    const { data, error } = await supabase.rpc('ve_admin_get_gateway')
    if (error) return toast.err(error.message)
    setG(data); setOn(!!data.enabled); setKeyId(data.key_id || ''); setSecret(''); setHook('')
  }
  useEffect(() => { load() }, []) // eslint-disable-line
  const save = async () => {
    if (on && !keyId.trim()) return toast.err('Enter the Razorpay Key ID before switching ON.')
    if (on && !g.has_secret && !secret.trim()) return toast.err('Enter the Razorpay Key Secret before switching ON.')
    if (on && !g.has_webhook && !hook.trim()) return toast.err('Enter the webhook secret before switching ON, so late payments are never lost.')
    if (!on && g.enabled && !(await confirm({ title: 'Switch online payment OFF?', text: 'Customers cannot place orders until you switch it ON again.', ok: 'Switch OFF', danger: true }))) return
    setBusy(true)
    const { error } = await supabase.rpc('ve_admin_set_gateway', { p_enabled: on, p_key_id: keyId, p_key_secret: secret, p_webhook: hook })
    setBusy(false)
    if (error) return toast.err(error.message)
    audit('gateway_update', { enabled: on, key_id: keyId, secret_changed: !!secret, webhook_changed: !!hook }); toast.ok('Saved.'); load()
  }
  if (!g) return <Spinner />
  return (
    <div className="card wide">
      <h3>Razorpay online payment <Badge kind={g.enabled ? 'green' : 'red'}>{g.enabled ? 'ON' : 'OFF'}</Badge></h3>
      <p className="muted">ON: customers pay on the website and the order is confirmed automatically. OFF: orders are closed on the website and customers are sent to WhatsApp.</p>
      <label className="jb big"><input type="checkbox" checked={on} onChange={(e) => setOn(e.target.checked)} /><span>Online payment is {on ? 'ON' : 'OFF'}</span></label>
      <div className="fgrid">
        <label className="fld"><span className="fl">Key ID</span><input value={keyId} onChange={(e) => setKeyId(e.target.value)} placeholder="rzp_live_…" autoComplete="off" /></label>
        <label className="fld"><span className="fl">Key Secret {g.has_secret ? <Badge kind="green">saved</Badge> : null}</span><input type="password" value={secret} onChange={(e) => setSecret(e.target.value)} placeholder={g.has_secret ? 'Leave empty to keep the saved secret' : 'Paste key secret'} autoComplete="new-password" /></label>
        <label className="fld"><span className="fl">Webhook Secret {g.has_webhook ? <Badge kind="green">saved</Badge> : null}</span><input type="password" value={hook} onChange={(e) => setHook(e.target.value)} placeholder={g.has_webhook ? 'Leave empty to keep the saved secret' : 'Paste webhook secret'} autoComplete="new-password" /></label>
      </div>
      <p className="muted small">Secrets are saved on the server and are never shown again. Webhook URL for Razorpay: <code>https://verma-emporium.vercel.app/api/rzp-webhook</code></p>
      <button className="btn pri" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save gateway settings'}</button>
    </div>
  )
}

function List() {
  const toast = useToast()
  const [rows, setRows] = useState(null), [flag, setFlag] = useState(false)
  useEffect(() => {
    let s = supabase.from('razorpay_payments').select('*').order('created_at', { ascending: false }).limit(300)
    if (flag) s = s.eq('needs_action', true)
    s.then(({ data, error }) => { if (error) toast.err(error.message); setRows(data || []) })
  }, [flag]) // eslint-disable-line
  return (
    <>
      <div className="bar"><label className="jb"><input type="checkbox" checked={flag} onChange={(e) => setFlag(e.target.checked)} /><span>Only payments that need my attention</span></label></div>
      {!rows ? <Spinner /> : !rows.length ? <Empty>No payments.</Empty> : (
        <div className="tw"><table className="tbl static"><thead><tr><th>Date</th><th>Order</th><th>Payment ID</th><th>Amount</th><th>State</th><th>Note</th></tr></thead>
          <tbody>{rows.map((p) => <tr key={p.payment_id}><td>{fmtDT(p.created_at)}</td><td><b>{p.order_id}</b></td><td><code>{p.payment_id}</code></td><td>{money(p.amount / 100)}</td><td><StatusBadge s={p.state} />{p.needs_action ? ' (needs attention)' : ''}</td><td>{p.note}</td></tr>)}</tbody></table></div>)}
      <p className="muted small">"Needs attention" means money was received but the order could not be confirmed automatically (for example it was already cancelled). Check the order, contact the customer on WhatsApp, or refund in the Razorpay dashboard.</p>
    </>
  )
}

export default function Payments() {
  const [tab, setTab] = useState('list')
  return (
    <Page title="Payments" sub="Razorpay payments and gateway settings.">
      <div className="tabs big"><button className={tab === 'list' ? 'on' : ''} onClick={() => setTab('list')}>Payments</button><button className={tab === 'gw' ? 'on' : ''} onClick={() => setTab('gw')}>Gateway settings</button></div>
      {tab === 'list' ? <List /> : <Gateway />}
    </Page>
  )
}
