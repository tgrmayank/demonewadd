import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { audit } from '../lib/audit'
import { fmtDT, money } from '../lib/format'
import { Select } from '../components/Pickers'
import { Empty, Field, Modal, Page, Spinner, StatusBadge, useToast } from '../components/ui'

const STATUS = ['pending', 'approved', 'rejected', 'processing', 'completed']
export default function Returns() {
  const toast = useToast()
  const [rows, setRows] = useState(null), [st, setSt] = useState(''), [cur, setCur] = useState(null), [f, setF] = useState({}), [media, setMedia] = useState({ video: '', photos: [] }), [busy, setBusy] = useState(false)
  const load = async () => {
    let s = supabase.from('return_requests').select('*').order('created_at', { ascending: false }).limit(300)
    if (st) s = s.eq('status', st)
    const { data, error } = await s; if (error) toast.err(error.message); setRows(data || [])
  }
  useEffect(() => { load() }, [st]) // eslint-disable-line
  const sign = async (path) => { if (!path) return ''; const { data } = await supabase.storage.from('return-proofs').createSignedUrl(path, 900); return data?.signedUrl || '' }
  const open = async (r) => {
    setCur(r); setMedia({ video: '', photos: [] })
    setF({ status: r.status, admin_note: r.admin_note || '', resolution: r.resolution || '', refund_status: r.refund_status || '', refund_amount: r.refund_amount ?? '', refund_reference: r.refund_reference || '' })
    setMedia({ video: await sign(r.video_path), photos: await Promise.all((r.photo_paths || []).map(sign)) })
  }
  const save = async () => {
    setBusy(true)
    const patch = { status: f.status, admin_note: f.admin_note.trim() || null, resolution: f.resolution || null, refund_status: f.refund_status || null, refund_amount: f.refund_amount === '' ? null : Number(f.refund_amount), refund_reference: f.refund_reference.trim() || null, updated_at: new Date().toISOString() }
    if (['approved', 'rejected'].includes(f.status) && cur.status === 'pending') patch.decided_at = new Date().toISOString()
    const { error } = await supabase.from('return_requests').update(patch).eq('id', cur.id)
    if (!error && f.status !== cur.status) { const { data } = await supabase.auth.getSession(); await supabase.from('return_events').insert({ return_id: cur.id, status: f.status, message: patch.admin_note, created_by: data.session?.user.id }) }
    setBusy(false)
    if (error) return toast.err(error.message)
    audit('return_update', { ref: cur.reference, status: f.status }); toast.ok('Saved.'); setCur(null); load()
  }
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value })), setV = (k) => (v) => setF((s) => ({ ...s, [k]: v }))
  return (
    <Page title="Returns & Exchanges" sub="Check the unboxing video, then accept or reject. Refunds are sent by you to the customer's UPI ID.">
      <div className="bar"><Select value={st} onChange={setSt} title="Status" options={[{ v: '', l: 'All status' }, ...STATUS.map((x) => ({ v: x, l: x }))]} /></div>
      {!rows ? <Spinner /> : !rows.length ? <Empty>No return requests.</Empty> : (
        <div className="tw"><table className="tbl"><thead><tr><th>Reference</th><th>Order</th><th>Date</th><th>Reason</th><th>Status</th><th>Refund</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.id} onClick={() => open(r)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && open(r)}><td><b>{r.reference}</b></td><td>{r.order_id}</td><td>{fmtDT(r.created_at)}</td><td>{r.reason}</td><td><StatusBadge s={r.status} /></td><td>{r.refund_status ? <StatusBadge s={r.refund_status} /> : ''}</td></tr>)}</tbody></table></div>)}
      {cur ? (
        <Modal wide title={`Return ${cur.reference}`} onClose={() => setCur(null)} foot={<><span className="grow" /><button className="btn" onClick={() => setCur(null)}>Close</button><button className="btn pri" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save'}</button></>}>
          <div className="kv"><div><span>Order</span><b>{cur.order_id}</b></div><div><span>Reason</span><b>{cur.reason}</b></div><div><span>Customer choice</span><b>{cur.resolution || 'not chosen yet'}</b></div>{cur.refund_upi ? <div><span>Refund UPI ID</span><b>{cur.refund_upi}</b></div> : null}</div>
          {cur.details ? <p className="note">{cur.details}</p> : null}
          <h4>Items</h4><ul className="plain">{(cur.items || []).map((i, k) => <li key={k}>{i.name}{i.size ? ` · ${i.size}` : ''} × {i.qty}</li>)}</ul>
          <h4>Unboxing video</h4>{media.video ? <video className="vid" src={media.video} controls preload="metadata" /> : <p className="muted">Loading or not available…</p>}
          {media.photos.length ? <><h4>Photos</h4><div className="imgs">{media.photos.filter(Boolean).map((u) => <a key={u} href={u} target="_blank" rel="noopener noreferrer" className="im"><img src={u} alt="" /></a>)}</div></> : null}
          <h4>Decision</h4>
          <div className="fgrid">
            <Field label="Status"><Select value={f.status} onChange={setV('status')} title="Status" options={STATUS.map((x) => ({ v: x, l: x }))} /></Field>
            <Field label="Resolution"><Select value={f.resolution} onChange={setV('resolution')} title="Resolution" options={[{ v: '', l: 'Not decided' }, { v: 'refund', l: 'Refund' }, { v: 'exchange', l: 'Exchange' }]} /></Field>
            <Field label="Refund status"><Select value={f.refund_status} onChange={setV('refund_status')} title="Refund status" options={[{ v: '', l: 'Not started' }, { v: 'processing', l: 'Processing' }, { v: 'paid', l: 'Paid' }, { v: 'failed', l: 'Failed' }]} /></Field>
            <Field label="Refund amount (₹)"><input type="number" value={f.refund_amount} onChange={set('refund_amount')} /></Field>
            <Field label="Refund UTR / reference"><input value={f.refund_reference} maxLength={60} onChange={set('refund_reference')} /></Field>
            <label className="fld full"><span className="fl">Message to customer (shown in their return history)</span><textarea rows={2} maxLength={500} value={f.admin_note} onChange={set('admin_note')} /></label>
          </div>
          <p className="muted small">Refund amount: {cur.refund_amount != null ? money(cur.refund_amount) : 'not set'}</p>
        </Modal>) : null}
    </Page>
  )
}
