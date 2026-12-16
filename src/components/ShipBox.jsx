import { useEffect, useState } from 'react'
import { shipApi } from '../lib/ship'
import { audit } from '../lib/audit'
import { Field, Spinner, useConfirm, useToast } from './ui'

export default function ShipBox({ order, onChange }) {
  const toast = useToast(), confirm = useConfirm()
  const [info, setInfo] = useState(null), [box, setBox] = useState({}), [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const load = () => shipApi('info', { orderId: order.id }).then((d) => { setInfo(d); setBox(d.box) }, (e) => setErr(e.message))
  useEffect(() => { load() }, [order.id]) // eslint-disable-line

  const run = async (action, ok, extra) => {
    setBusy(true); setErr('')
    try {
      const d = await shipApi(action, { orderId: order.id, ...extra })
      audit('shipment_' + action, { order: order.id })
      if (d.warnings?.length) setErr(d.warnings.join(' | ')); else toast.ok(ok)
      onChange(d.patch || {})
    } catch (e) { setErr(e.message) }
    await load(); setBusy(false)
  }
  const cancel = async () => {
    if (await confirm({ title: 'Cancel courier shipment?', text: 'The shipment will be cancelled on Shiprocket. The store order will not be cancelled.', ok: 'Cancel shipment', danger: true })) run('cancel', 'Shipment cancelled.')
  }

  if (!info) return <><h4>Shipping</h4>{err ? <p className="muted">{err}</p> : <Spinner />}</>
  const s = info.shipment
  const canShip = info.enabled && order.payment_status === 'paid' && ['confirmed', 'packed'].includes(order.status)
  return (
    <>
      <h4>Shipping (Shiprocket)</h4>
      {s?.awb ? (
        <>
          <p>{s.courier} · AWB <code>{s.awb}</code> {s.last_status ? `· ${s.last_status}` : ''}</p>
          <div className="bar">
            {s.label_url && s.label_url !== 'redo' ? <a className="btn sm" href={s.label_url} target="_blank" rel="noopener noreferrer">Print label</a> : null}
            <button type="button" className="btn sm" disabled={busy} onClick={() => run('label', 'Pickup and label done.')}>Retry pickup / label</button>
            <button type="button" className="btn sm" disabled={busy} onClick={cancel}>Cancel shipment</button>
          </div>
        </>
      ) : canShip ? (
        <>
          <div className="fgrid">
            {[['weight', 'Weight (kg)'], ['length', 'Length (cm)'], ['breadth', 'Breadth (cm)'], ['height', 'Height (cm)']].map(([k, l]) => (
              <Field key={k} label={l}><input type="number" min="0" step="0.1" value={box[k] ?? ''} onChange={(e) => setBox((b) => ({ ...b, [k]: e.target.value }))} /></Field>))}
          </div>
          <p className="muted small">Filled automatically from the products in this order. You can change it before shipping.</p>
          <button type="button" className="btn pri" disabled={busy} onClick={() => run('ship', 'Order sent to Shiprocket.', { box })}>{busy ? 'Sending…' : s?.shipment_id ? 'Retry courier assignment' : 'Ship'}</button>
        </>
      ) : <p className="muted">{info.enabled ? 'The Ship button appears only on paid orders that are confirmed or packed.' : 'Shipping is OFF (see Shipping settings).'}</p>}
      {s?.shipment_id && !s.awb ? <button type="button" className="btn sm" disabled={busy} onClick={cancel}>Cancel shipment</button> : null}
      {err ? <p className="muted" role="alert">{err}</p> : null}
    </>
  )
}
