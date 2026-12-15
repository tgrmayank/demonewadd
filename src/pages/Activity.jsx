import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { fmtDT } from '../lib/format'
import { Empty, Page, Spinner } from '../components/ui'

export default function Activity() {
  const [rows, setRows] = useState(null)
  useEffect(() => { supabase.from('admin_audit').select('*').order('at', { ascending: false }).limit(300).then(({ data }) => setRows(data || [])) }, [])
  return (
    <Page title="Activity log" sub="Who logged in and what was changed (last 300).">
      {!rows ? <Spinner /> : !rows.length ? <Empty /> : <div className="tw"><table className="tbl static"><thead><tr><th>When</th><th>Admin</th><th>Action</th><th>Details</th></tr></thead><tbody>{rows.map((r) => <tr key={r.id}><td>{fmtDT(r.at)}</td><td>{r.admin_email}</td><td><b>{r.action}</b></td><td><code>{r.detail ? JSON.stringify(r.detail) : ''}</code></td></tr>)}</tbody></table></div>}
    </Page>
  )
}
