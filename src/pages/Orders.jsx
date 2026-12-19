import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { audit } from '../lib/audit'
import { fmtDT, money, waLink } from '../lib/format'
import { Empty, Field, Modal, Page, Spinner, StatusBadge, useConfirm, useToast } from '../components/ui'
import { DatePicker, Select } from '../components/Pickers'
import ShipBox from '../components/ShipBox'
import { shipApi } from '../lib/ship'
import { mailApi, orderApi } from '../lib/mailApi'
import { usePerms } from '../lib/perms.jsx'

const STATUSES = ['payment_pending', 'confirmed', 'packed', 'shipped', 'out_for_delivery', 'delivered', 'cancelled']
const addrText = (a) => {
  if (!a) return ''
  if (typeof a === 'string') return a
  return [a.name, a.phone ? '+91 ' + a.phone : '', a.alt ? 'Alt: +91 ' + a.alt : '', [a.house, a.area, a.landmark].filter(Boolean).join(', '), [a.city, a.state, a.pin].filter(Boolean).join(', ')].filter(Boolean).join('\n')
}

export default function Orders() {
  const toast = useToast(), confirm = useConfirm(), { isStaff } = usePerms()
  const [delAsk, setDelAsk] = useState(null)   // step 3 of 3: type the order number
  const [sp] = useSearchParams()
  const [rows, setRows] = useState(null), [st, setSt] = useState(''), [pay, setPay] = useState(''), [q, setQ] = useState(sp.get('q') || ''), [limit, setLimit] = useState(200), [from, setFrom] = useState(''), [to, setTo] = useState('')
  const [cur, setCur] = useState(null), [f, setF] = useState({}), [ev, setEv] = useState([]), [pays, setPays] = useState([]), [busy, setBusy] = useState(false)

  const load = async () => {
    let s = supabase.from('orders').select('*, order_items(*)').order('created_at', { ascending: false }).limit(limit)
    if (st) s = s.eq('status', st)
    if (pay === 'unpaid') s = s.neq('payment_status', 'paid'); else if (pay) s = s.eq('payment_status', pay)
    if (from) s = s.gte('created_at', new Date(from + 'T00:00:00+05:30').toISOString())
    if (to) s = s.lt('created_at', new Date(new Date(to + 'T00:00:00+05:30').getTime() + 864e5).toISOString())
    const { data, error } = await s
    if (error) toast.err(error.message)
    setRows(data || [])
  }
  useEffect(() => { load() }, [st, pay, from, to, limit]) // eslint-disable-line
  const shown = useMemo(() => {
    const k = q.trim().toLowerCase(); if (!k || !rows) return rows
    return rows.filter((o) => [o.id, o.phone, o.acct_phone, o.awb, typeof o.address === 'object' ? JSON.stringify(o.address) : o.address].some((x) => String(x ?? '').toLowerCase().includes(k)))
  }, [rows, q])

  /* delete an order for good: 3 confirmations (2 questions + type the order number) */
  const startDelete = async () => {
    const id = String(cur.id)
    if (!(await confirm({ title: `Delete order ${id}?`, text: 'The order will be removed from your admin panel AND from the database.', ok: 'Yes, continue', danger: true }))) return
    if (!(await confirm({ title: 'Are you really sure? (2 of 3)', text: `Items, payment records, shipment and return requests of order ${id} will be erased too. This cannot be undone.${cur.payment_status === 'paid' ? ' This order is PAID: deleting it does not refund the money.' : ''}`, ok: 'Yes, I am sure', danger: true }))) return
    setDelAsk({ id, typed: '' })
  }
  const doDelete = async () => {
    setBusy(true)
    try {
      await orderApi('delete', { orderId: delAsk.id, confirmId: delAsk.typed.trim(), steps: 3 })
      audit('order_delete_ui', { id: delAsk.id }); toast.ok(`Order ${delAsk.id} deleted.`)
      setDelAsk(null); setCur(null); load()
    } catch (e) { toast.err(e.message) } finally { setBusy(false) }
  }
  const exportCsv = () => {
    const esc = (v) => { let t = String(v ?? ''); if (/^[=+\-@]/.test(t)) t = "'" + t; return '"' + t.replace(/"/g, '""') + '"' }
    const head = ['Order', 'Date', 'Phone', 'Pieces', 'Subtotal', 'Discount', 'Total', 'Status', 'Payment', 'Coupon', 'Courier', 'AWB']
    const lines = [head.join(',')].concat(shown.map((o) => [o.id, fmtDT(o.created_at), o.phone, (o.order_items || []).reduce((a, i) => a + (i.qty || 0), 0), o.subtotal, o.discount, o.total, o.status, o.payment_status, o.coupon_code, o.courier, o.awb].map(esc).join(',')))
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv' })); a.download = `orders-${from || 'all'}-${to || 'all'}.csv`; a.click(); URL.revokeObjectURL(a.href)
  }
  const open = async (o) => {
    setCur(o); setEv([]); setPays([])
    setF({ status: o.status, status_message: o.status_message || '', current_location: o.current_location || '', courier: o.courier || '', awb: o.awb || '', eta: o.eta ? String(o.eta).slice(0, 10) : '', admin_note: o.admin_note || '' })
    const [e, p] = await Promise.all([
      supabase.from('order_events').select('*').eq('order_id', o.id).order('created_at', { ascending: false }),
      supabase.from('razorpay_payments').select('*').eq('order_id', String(o.id)).order('created_at', { ascending: false }),
    ])
    setEv(e.data || []); setPays(p.data || [])
  }
  const save = async () => {
    if (f.status === 'cancelled' && cur.payment_status === 'paid' && !(await confirm({ title: 'This order is already paid', text: 'Cancelling does not refund the money. Refund it in the Razorpay dashboard.', ok: 'Cancel order', danger: true }))) return
    setBusy(true)
    if (f.status === 'cancelled' && cur.status !== 'cancelled') {
      try {
        const d = await shipApi('cancel', { orderId: cur.id })
        Object.assign(f, d.patch)
      } catch (e) {
        if (!(await confirm({ title: 'Courier was not cancelled', text: e.message + ' Cancel the order anyway? You will have to check Shiprocket yourself.', ok: 'Cancel order', danger: true }))) return setBusy(false)
      }
    }
    const patch = { status: f.status, status_message: f.status_message.trim() || null, current_location: f.current_location.trim() || null, courier: f.courier.trim() || null, awb: f.awb.trim() || null, eta: f.eta || null, admin_note: f.admin_note.trim() || null }
    const { error } = await supabase.from('orders').update(patch).eq('id', cur.id)
    setBusy(false)
    if (error) return toast.err(error.message)
    audit('order_update', { order: cur.id, status: patch.status }); if (patch.status !== cur.status) mailApi('order_status', { orderId: cur.id }).catch(() => {}); toast.ok('Order updated. The customer sees it in My Orders.'); setCur(null); load()
  }
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value })), setV = (k) => (v) => setF((s) => ({ ...s, [k]: v }))

  return (
    <Page title="Orders" sub="Update status, courier and tracking. The customer sees every change.">
      <div className="bar"><input className="search" placeholder="Search order ID, phone, tracking…" value={q} onChange={(e) => setQ(e.target.value)} />
        <Select value={st} onChange={setSt} title="Status" options={[{ v: '', l: 'All status' }, ...STATUSES.map((x) => ({ v: x, l: x.replace(/_/g, ' ') }))]} />
        <Select value={pay} onChange={setPay} title="Payment" options={[{ v: '', l: 'Any payment' }, { v: 'paid', l: 'Paid' }, { v: 'unpaid', l: 'Not paid' }, { v: 'failed', l: 'Failed' }]} />
        <div className="dt"><span>From</span><DatePicker value={from} max={to || undefined} clearable placeholder="Any date" onChange={setFrom} /></div>
        <div className="dt"><span>To</span><DatePicker value={to} min={from || undefined} clearable placeholder="Any date" onChange={setTo} /></div>
        {from || to ? <button className="btn sm" onClick={() => { setFrom(''); setTo('') }}>Clear dates</button> : null}
        <button className="btn sm" disabled={!shown || !shown.length} onClick={exportCsv}>Export CSV</button></div>
      {!rows ? <Spinner /> : !shown.length ? <Empty>No orders found.</Empty> : (
        <div className="tw"><table className="tbl"><thead><tr><th>Order</th><th>Date</th><th>Phone</th><th>Items</th><th>Total</th><th>Status</th><th>Payment</th></tr></thead>
          <tbody>{shown.map((o) => <tr key={o.id} onClick={() => open(o)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && open(o)}>
            <td><b>{o.id}</b></td><td>{fmtDT(o.created_at)}</td><td>{o.phone}</td><td>{(o.order_items || []).reduce((a, i) => a + (i.qty || 0), 0)}</td><td>{o.total != null ? money(o.total) : '-'}</td><td><StatusBadge s={o.status} /></td><td><StatusBadge s={o.payment_status} /></td></tr>)}</tbody></table></div>)}
      {rows && rows.length >= limit ? <div className="pager"><button className="btn sm" onClick={() => setLimit(limit + 200)}>Load more</button></div> : null}

      {cur ? (
        <Modal wide title={`Order ${cur.id}`} onClose={() => setCur(null)} foot={<>{waLink(cur.phone) ? <a className="btn" target="_blank" rel="noopener noreferrer" href={waLink(cur.phone, `Hello, about your Verma Emporium order ${cur.id}.`)}>WhatsApp customer</a> : null}{!isStaff ? <button className="btn danger" disabled={busy} onClick={startDelete}>Delete order</button> : null}<span className="grow" /><button className="btn" onClick={() => setCur(null)}>Close</button><button className="btn pri" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save changes'}</button></>}>
          <div className="kv"><div><span>Placed</span><b>{fmtDT(cur.created_at)}</b></div><div><span>Total</span><b>{cur.total != null ? money(cur.total) : '-'}</b></div><div><span>Subtotal / discount</span><b>{money(cur.subtotal)} / {money(cur.discount)}</b></div><div><span>Payment</span><b><StatusBadge s={cur.payment_status} /></b></div>{cur.coupon_code ? <div><span>Coupon</span><b>{cur.coupon_code}</b></div> : null}</div>
          <h4>Items</h4><ul className="plain">{(cur.order_items || []).map((i) => <li key={i.id}>{i.name}{i.size ? ` · ${i.size}` : ''} × {i.qty} - {money(i.unit_price)}</li>)}</ul>
          <h4>Delivery address</h4><pre className="addr">{addrText(cur.address)}</pre>
          <ShipBox key={cur.id} order={cur} onChange={(p) => { setF((s) => ({ ...s, ...p })); setCur((c) => c && { ...c, ...p }); load() }} />
          <h4>Update order</h4>
          <div className="fgrid">
            <Field label="Status"><Select value={f.status} onChange={setV('status')} title="Status" options={STATUSES.map((x) => ({ v: x, l: x.replace(/_/g, ' ') }))} /></Field>
            <Field label="Expected delivery date"><DatePicker value={f.eta} clearable placeholder="Not set" onChange={setV('eta')} /></Field>
            <Field label="Courier"><input value={f.courier} maxLength={60} onChange={set('courier')} /></Field>
            <Field label="Tracking number (AWB)"><input value={f.awb} maxLength={60} onChange={set('awb')} /></Field>
            <Field label="Current location"><input value={f.current_location} maxLength={80} onChange={set('current_location')} /></Field>
            <Field label="Message to customer"><input value={f.status_message} maxLength={200} onChange={set('status_message')} /></Field>
            <label className="fld full"><span className="fl">Private note (customer cannot see)</span><textarea rows={2} value={f.admin_note} maxLength={500} onChange={set('admin_note')} /></label>
          </div>
          {pays.length ? <><h4>Razorpay payments</h4><ul className="plain">{pays.map((p) => <li key={p.payment_id}><code>{p.payment_id}</code> - {money(p.amount / 100)} - <StatusBadge s={p.state} />{p.needs_action ? ' (needs attention)' : ''} {p.note ? `· ${p.note}` : ''}</li>)}</ul></> : null}
          {ev.length ? <><h4>History</h4><ul className="plain">{ev.map((e) => <li key={e.id}>{fmtDT(e.created_at)} - <StatusBadge s={e.status} /> {e.location ? `· ${e.location}` : ''} {e.message ? `· ${e.message}` : ''}</li>)}</ul></> : null}
        </Modal>) : null}
      {delAsk ? (
        <Modal title="Final confirmation (3 of 3)" onClose={() => !busy && setDelAsk(null)} foot={<><span className="grow" /><button className="btn" disabled={busy} onClick={() => setDelAsk(null)}>Cancel</button><button className="btn dangerfill" disabled={busy || delAsk.typed.trim() !== delAsk.id} onClick={doDelete}>{busy ? 'Deleting…' : 'Delete forever'}</button></>}>
          <p>This permanently deletes order <b>{delAsk.id}</b> from the database. To confirm, type the order number below.</p>
          <Field label="Type the order number"><input value={delAsk.typed} onChange={(e) => setDelAsk((s) => ({ ...s, typed: e.target.value }))} placeholder={delAsk.id} autoComplete="off" autoFocus /></Field>
        </Modal>) : null}
    </Page>
  )
}
