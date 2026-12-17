import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { staffApi } from '../lib/mailApi'
import { fmtDT } from '../lib/format'
import { confirmTwice } from '../lib/confirmTwice'
import { ALL_PERMS, PERM_GROUPS } from '../lib/perms'
import { Badge, Empty, Field, Modal, Page, Spinner, useConfirm, useToast } from '../components/ui'

const LABEL = Object.fromEntries(PERM_GROUPS.flatMap(([, i]) => i))
const genPw = () => { const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ', b = 'abcdefghijkmnpqrstuvwxyz', c = '23456789', all = a + b + c + '!@#$%'; const r = (s) => s[crypto.getRandomValues(new Uint32Array(1))[0] % s.length]; return [r(a), r(b), r(c), ...Array.from({ length: 13 }, () => r(all))].sort(() => crypto.getRandomValues(new Uint32Array(1))[0] % 2 - 0.5).join('') }

/* Friendly sentence for one activity row */
export const sayAction = (r) => {
  const d = r.detail || {}, a = r.action
  if (a === 'login') return 'Logged in'
  if (a === 'order_update') return `Updated order ${d.order || ''}${d.status ? ' to ' + String(d.status).replace(/_/g, ' ') : ''}`
  if (a.startsWith('shipment_')) return `Courier: ${a.replace('shipment_', '')} for order ${d.order || ''}`
  if (a === 'password_change') return 'Changed own password'
  if (a.startsWith('mail_')) return 'Changed email settings'
  const t = d.table ? String(d.table).replace(/_/g, ' ') : ''
  if (['insert', 'create', 'add'].includes(a)) return `Added in ${t}${d.name ? ': ' + d.name : ''}`
  if (['update', 'edit'].includes(a)) return `Edited ${t}${d.key ? ' (' + d.key + ')' : d.id ? ' #' + d.id : ''}`
  if (a === 'delete') return `Deleted from ${t}${d.id ? ' #' + d.id : ''}`
  return a.replace(/_/g, ' ') + (t ? ' - ' + t : '')
}

function PermBox({ value, onChange }) {
  const has = (k) => value.includes(k), tog = (k) => onChange(has(k) ? value.filter((x) => x !== k) : [...value, k])
  return <div>
    <div className="bar"><button type="button" className="btn sm" onClick={() => onChange(ALL_PERMS)}>Select all</button><button type="button" className="btn sm" onClick={() => onChange([])}>Clear</button><span className="muted small">{value.length} of {ALL_PERMS.length} pages</span></div>
    {PERM_GROUPS.map(([g, items]) => <div key={g} className="cgroup"><h4>{g}</h4><div className="chk">{items.map(([k, l]) => <label key={k} className="jb"><input type="checkbox" checked={has(k)} onChange={() => tog(k)} />{l}</label>)}</div></div>)}
  </div>
}

export default function Staff() {
  const toast = useToast(), confirm = useConfirm()
  const [rows, setRows] = useState(null), [add, setAdd] = useState(false), [cur, setCur] = useState(null)
  const load = async () => { const { data, error } = await supabase.from('staff_profiles').select('*').order('created_at', { ascending: false }); if (error) toast.err(error.message); setRows(data || []) }
  useEffect(() => { load() }, []) // eslint-disable-line
  return (
    <Page title="Staff" sub="Create logins for your team and choose exactly which pages each person can open. Tap a person to see what they did." actions={<button className="btn pri" onClick={() => setAdd(true)}>Add staff</button>}>
      {!rows ? <Spinner /> : !rows.length ? <Empty>No staff yet. Press Add staff.</Empty> : <div className="tw"><table className="tbl"><thead><tr><th>Name</th><th>Email</th><th>Pages</th><th>Status</th><th>Added</th></tr></thead><tbody>{rows.map((r) => <tr key={r.user_id} tabIndex={0} onClick={() => setCur(r)} onKeyDown={(e) => e.key === 'Enter' && setCur(r)}><td><b>{r.name || '-'}</b></td><td>{r.email}</td><td>{(r.permissions || []).length}</td><td><Badge kind={r.active ? 'green' : 'red'}>{r.active ? 'Active' : 'Disabled'}</Badge></td><td>{fmtDT(r.created_at)}</td></tr>)}</tbody></table></div>}
      {add ? <AddStaff onClose={() => setAdd(false)} onDone={() => { setAdd(false); load() }} /> : null}
      {cur ? <Detail key={cur.user_id} s={cur} confirm={confirm} onClose={() => setCur(null)} onChange={() => { setCur(null); load() }} /> : null}
    </Page>
  )
}

function AddStaff({ onClose, onDone }) {
  const toast = useToast()
  const [f, setF] = useState({ name: '', email: '', password: '' }), [perms, setPerms] = useState([]), [show, setShow] = useState(true), [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }))
  const go = async () => {
    setBusy(true)
    try { await staffApi('create', { ...f, permissions: perms }); toast.ok('Staff created. Share the email and password with them.'); onDone() } catch (e) { toast.err(e.message) }
    setBusy(false)
  }
  return <Modal wide title="Add staff" onClose={onClose} foot={<><span className="grow" /><button className="btn" onClick={onClose}>Cancel</button><button className="btn pri" disabled={busy || !f.email || !f.password || !perms.length} onClick={go}>{busy ? 'Creating…' : 'Create staff'}</button></>}>
    <div className="fgrid">
      <Field label="Name"><input value={f.name} onChange={set('name')} maxLength={80} /></Field>
      <Field label="Login email"><input type="email" value={f.email} onChange={set('email')} autoComplete="off" /></Field>
      <Field label="Password" hint="12+ characters with capital, small letters and numbers. Copy it before you create."><div className="pwrow"><input type={show ? 'text' : 'password'} value={f.password} onChange={set('password')} autoComplete="new-password" /><button type="button" className="btn" onClick={() => setF((s) => ({ ...s, password: genPw() }))}>Generate</button><button type="button" className="btn" disabled={!f.password} onClick={() => navigator.clipboard?.writeText(f.password).then(() => toast.ok('Copied.'))}>Copy</button></div></Field>
      <label className="jb"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} />Show password</label>
    </div>
    <h4>What can this person open?</h4>
    <PermBox value={perms} onChange={setPerms} />
  </Modal>
}

function Detail({ s, confirm, onClose, onChange }) {
  const toast = useToast()
  const [name, setName] = useState(s.name || ''), [perms, setPerms] = useState(s.permissions || []), [pw, setPw] = useState(''), [busy, setBusy] = useState(false), [act, setAct] = useState(null)
  useEffect(() => { supabase.from('admin_audit').select('*').eq('admin_id', s.user_id).order('at', { ascending: false }).limit(200).then(({ data }) => setAct(data || [])) }, [s.user_id])
  const run = async (fn, ok, close = true) => { setBusy(true); try { await fn(); toast.ok(ok); if (close) onChange() } catch (e) { toast.err(e.message) } setBusy(false) }
  const logins = (act || []).filter((r) => r.action === 'login'), changes = (act || []).filter((r) => r.action !== 'login')
  return <Modal wide title={s.name || s.email} onClose={onClose} foot={<>
    <button className="btn danger" disabled={busy} onClick={async () => { if (await confirmTwice(confirm, { title: 'Delete this staff member?', text: `${s.email} will lose access and the login is removed. Their past activity stays in the Activity log.`, ok: 'Delete', danger: true })) run(() => staffApi('remove', { userId: s.user_id }), 'Deleted.') }}>Delete</button>
    <span className="grow" /><button className="btn" onClick={onClose}>Close</button>
    <button className="btn pri" disabled={busy || !perms.length} onClick={() => run(() => staffApi('update', { userId: s.user_id, name, permissions: perms }), 'Saved.')}>Save changes</button></>}>
    <div className="kv"><div><span>Email</span><b>{s.email}</b></div><div><span>Added</span><b>{fmtDT(s.created_at)}</b></div><div><span>Last login</span><b>{logins[0] ? fmtDT(logins[0].at) : 'Never'}</b></div><div><span>Actions done</span><b>{act ? changes.length : '…'}</b></div></div>
    <label className="jb big"><input type="checkbox" checked={!!s.active} disabled={busy} onChange={async (e) => { const on = e.target.checked; if (await confirmTwice(confirm, { title: on ? 'Switch this login ON?' : 'Switch this login OFF?', text: s.email + (on ? ' will be able to log in again.' : ' will be logged out and cannot log in.'), danger: !on })) run(() => staffApi('update', { userId: s.user_id, active: on }), on ? 'Access switched ON.' : 'Access switched OFF. They are logged out.') }} /><span>Login is {s.active ? 'ON' : 'OFF'}</span></label>
    <div className="fgrid"><Field label="Name"><input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} /></Field>
      <Field label="New password" hint="Leave empty to keep the current one."><div className="pwrow"><input type="text" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="off" /><button type="button" className="btn" onClick={() => setPw(genPw())}>Generate</button><button type="button" className="btn" disabled={busy || !pw} onClick={async () => { if (await confirmTwice(confirm, { title: 'Change this password?', text: 'The old password for ' + s.email + ' stops working.' })) run(() => staffApi('password', { userId: s.user_id, password: pw }), 'Password changed. Copy it and share it.', false) }}>Set</button></div></Field></div>
    <h4>Allowed pages</h4>
    <PermBox value={perms} onChange={setPerms} />
    <h4>What this person did</h4>
    {!act ? <Spinner /> : !act.length ? <Empty>No activity yet.</Empty> : <div className="tw"><table className="tbl static"><thead><tr><th>When</th><th>Action</th></tr></thead><tbody>{act.map((r) => <tr key={r.id}><td>{fmtDT(r.at)}</td><td>{sayAction(r)}</td></tr>)}</tbody></table></div>}
    <p className="muted small">Allowed pages: {(perms.length ? perms : []).map((k) => LABEL[k]).join(', ') || 'none'}</p>
  </Modal>
}
