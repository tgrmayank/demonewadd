import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { audit } from '../lib/audit'
import { useAuth } from '../lib/auth'
import { fmtDT } from '../lib/format'
import { Empty, Page, Spinner, useConfirm, useToast } from '../components/ui'

export default function Admins() {
  const toast = useToast(), confirm = useConfirm(), { session } = useAuth()
  const [rows, setRows] = useState(null), [email, setEmail] = useState(''), [busy, setBusy] = useState(false)
  const load = async () => { const { data, error } = await supabase.rpc('ve_admin_list_admins'); if (error) toast.err(error.message); setRows(data || []) }
  useEffect(() => { load() }, []) // eslint-disable-line
  const add = async (e) => {
    e.preventDefault(); setBusy(true)
    const { error } = await supabase.rpc('ve_admin_add_admin', { p_email: email }); setBusy(false)
    if (error) return toast.err(error.message)
    audit('admin_add', { email }); toast.ok('Admin added. They must set up 2-step login on first login.'); setEmail(''); load()
  }
  const remove = async (r) => {
    if (!(await confirm({ title: 'Remove this admin?', text: `${r.email} will no longer be able to log in here.`, ok: 'Remove', danger: true }))) return
    const { error } = await supabase.rpc('ve_admin_remove_admin', { p_user: r.user_id })
    if (error) return toast.err(error.message)
    audit('admin_remove', { email: r.email }); toast.ok('Removed.'); load()
  }
  return (
    <Page title="Admins" sub="People who can log in here. Create the login first in Supabase > Authentication > Users (email + password), then add the email below.">
      <form className="bar" onSubmit={add}><input className="search" type="email" required placeholder="admin@email.com" value={email} onChange={(e) => setEmail(e.target.value)} /><button className="btn pri" disabled={busy}>Add admin</button></form>
      {!rows ? <Spinner /> : !rows.length ? <Empty /> : <div className="tw"><table className="tbl static"><thead><tr><th>Email</th><th>Added</th><th /></tr></thead><tbody>{rows.map((r) => <tr key={r.user_id}><td>{r.email}{r.user_id === session.user.id ? ' (you)' : ''}</td><td>{fmtDT(r.created_at)}</td><td>{r.user_id !== session.user.id ? <button className="btn sm danger" onClick={() => remove(r)}>Remove</button> : null}</td></tr>)}</tbody></table></div>}
    </Page>
  )
}
