import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { audit } from '../lib/audit'
import { humanName } from '../lib/svg'
import Icon from '../components/Icon'
import { Empty, Page, Spinner, useToast } from '../components/ui'

const PER = 40
/* "nav.shop_now" is shown as "Shop now" under the group "Nav". The technical name is never shown. */
const label = (key) => { const p = String(key).split('.'); return { title: humanName(p.length > 1 ? p.slice(1).join(' ') : p[0]), group: p.length > 1 ? humanName(p[0]) : '' } }

export default function Texts() {
  const toast = useToast()
  const [q, setQ] = useState(''), [page, setPage] = useState(0), [rows, setRows] = useState(null), [total, setTotal] = useState(0), [draft, setDraft] = useState({})
  const load = async () => {
    const k = q.trim().replace(/[%,()]/g, ' ')
    let s = supabase.from('site_texts').select('*', { count: 'exact' }).order('key').range(page * PER, page * PER + PER - 1)
    if (k) s = s.or(`key.ilike.%${k}%,value.ilike.%${k}%`)
    const { data, count, error } = await s
    if (error) toast.err(error.message)
    setRows(data || []); setTotal(count || 0)
  }
  useEffect(() => { const id = setTimeout(load, 250); return () => clearTimeout(id) }, [q, page]) // eslint-disable-line
  useEffect(() => setPage(0), [q])
  const save = async (r) => {
    const v = draft[r.key]; if (v === undefined || v === r.value) return
    const { error } = await supabase.from('site_texts').update({ value: v, updated_at: new Date().toISOString() }).eq('key', r.key)
    if (error) return toast.err(error.message)
    audit('update', { table: 'site_texts', key: r.key }); toast.ok('Saved.'); setDraft((d) => { const n = { ...d }; delete n[r.key]; return n }); load()
  }
  return (
    <Page title="All Texts" sub="Every button, heading and message on the website. Change the text, then press Save on that row.">
      <div className="bar"><div className="searchbox"><Icon n="search" size={16} /><input className="search" placeholder="Search any text…" value={q} onChange={(e) => setQ(e.target.value)} /></div><span className="muted small">{total} texts</span></div>
      {!rows ? <Spinner /> : !rows.length ? <Empty /> : rows.map((r) => {
        const v = draft[r.key] ?? r.value ?? '', dirty = draft[r.key] !== undefined && draft[r.key] !== r.value, l = label(r.key)
        return <div key={r.key} className={'trow' + (dirty ? ' dirty' : '')}><div className="tl"><b>{l.title}</b>{l.group ? <small>{l.group}</small> : null}</div><textarea rows={v.length > 90 ? 3 : 1} value={v} onChange={(e) => setDraft((d) => ({ ...d, [r.key]: e.target.value }))} /><button className="btn sm pri" disabled={!dirty} onClick={() => save(r)}>Save</button></div>
      })}
      <div className="pager"><button className="btn sm" disabled={page === 0} onClick={() => setPage(page - 1)}><Icon n="chevl" size={14} />Prev</button><span>Page {page + 1} of {Math.max(1, Math.ceil(total / PER))}</span><button className="btn sm" disabled={(page + 1) * PER >= total} onClick={() => setPage(page + 1)}>Next<Icon n="chevr" size={14} /></button></div>
    </Page>
  )
}
