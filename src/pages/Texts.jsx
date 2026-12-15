import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { audit } from '../lib/audit'
import { Empty, Modal, Page, Spinner, useToast } from '../components/ui'

const PER = 40
export default function Texts() {
  const toast = useToast()
  const [q, setQ] = useState(''), [page, setPage] = useState(0), [rows, setRows] = useState(null), [total, setTotal] = useState(0)
  const [draft, setDraft] = useState({}), [add, setAdd] = useState(null)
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
  const create = async () => {
    const key = (add.key || '').trim(); if (!/^[\w.\-]{2,80}$/.test(key)) return toast.err('Key: letters, numbers, dot, dash, underscore.')
    const { error } = await supabase.from('site_texts').insert({ key, value: add.value || '' })
    if (error) return toast.err(error.message)
    audit('create', { table: 'site_texts', key }); toast.ok('Added.'); setAdd(null); load()
  }
  return (
    <Page title="All Texts" sub="Every button, heading and message on the website. Change the text, then press Save on that row." actions={<button className="btn pri" onClick={() => setAdd({ key: '', value: '' })}>+ Add text</button>}>
      <div className="bar"><input className="search" placeholder="Search key or text…" value={q} onChange={(e) => setQ(e.target.value)} /><span className="muted small">{total} texts</span></div>
      {!rows ? <Spinner /> : !rows.length ? <Empty /> : rows.map((r) => {
        const v = draft[r.key] ?? r.value, dirty = draft[r.key] !== undefined && draft[r.key] !== r.value
        return <div key={r.key} className="trow"><code>{r.key}</code><textarea rows={v.length > 90 ? 3 : 1} value={v} onChange={(e) => setDraft((d) => ({ ...d, [r.key]: e.target.value }))} /><button className="btn sm pri" disabled={!dirty} onClick={() => save(r)}>Save</button></div>
      })}
      <div className="pager"><button className="btn sm" disabled={page === 0} onClick={() => setPage(page - 1)}>‹ Prev</button><span>Page {page + 1} / {Math.max(1, Math.ceil(total / PER))}</span><button className="btn sm" disabled={(page + 1) * PER >= total} onClick={() => setPage(page + 1)}>Next ›</button></div>
      {add ? <Modal title="Add text" onClose={() => setAdd(null)} foot={<><span className="grow" /><button className="btn" onClick={() => setAdd(null)}>Cancel</button><button className="btn pri" onClick={create}>Add</button></>}>
        <label className="fld"><span className="fl">Key</span><input value={add.key} onChange={(e) => setAdd({ ...add, key: e.target.value })} placeholder="section.name" /></label>
        <label className="fld"><span className="fl">Text</span><textarea rows={4} value={add.value} onChange={(e) => setAdd({ ...add, value: e.target.value })} /></label></Modal> : null}
    </Page>
  )
}
