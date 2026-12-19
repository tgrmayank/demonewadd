import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { audit } from '../lib/audit'
import { fmtDT, toLocalInput } from '../lib/format'
import { Badge, Empty, Modal, Page, Spinner, useConfirm, useToast } from './ui'
import { ImageInput, ImagesInput } from './ImageInput'
import { VideoInput } from './VideoInput'
import { JsonEditor } from './JsonForm'
import { Chips, DateTimePicker, IconPicker, Select, SizePicker, Svg, SvgInput } from './Pickers'
import { slugify } from '../lib/svg'

export { Svg }

const arr = (t) => ['list', 'images', 'multi', 'sizes'].includes(t)
const initial = (f, v) => {
  if (v === undefined || v === null) return f.type === 'bool' ? !!f.def : f.type === 'json' ? (f.def ?? {}) : arr(f.type) ? (f.type === 'list' ? '' : []) : (f.def ?? '')
  if (f.type === 'list') return (v || []).join(', ')
  if (f.type === 'sizes') return Array.isArray(v) ? v : []
  if (f.type === 'datetime') return toLocalInput(v)
  if (f.type === 'number') return String(v)
  return v
}
const toDb = (f, v) => {
  switch (f.type) {
    case 'bool': return !!v
    case 'number': { if (v === '' || v == null) return null; const n = Number(v); return Number.isFinite(n) ? n : null }
    case 'list': { const a = String(v || '').split(/[,\n]/).map((x) => x.trim()).filter(Boolean); return !a.length && f.nullEmpty ? null : a }
    case 'images': case 'multi': return v || []
    case 'sizes': { const a = Array.isArray(v) ? v : []; return !a.length && f.nullEmpty ? null : a }
    case 'json': return v
    case 'datetime': return v ? new Date(v).toISOString() : null
    default: { const s = String(v ?? '').trim(); return s === '' ? (f.nullable ? null : '') : s }
  }
}

/** One generic editor for a database table: list, search, add, edit, delete. */
export default function Crud({ table, pk, title, sub, fields, order = [], thumb, canCreate = true, canEdit = true, canDelete = true, stamp, bucket, searchKeys, wide = true }) {
  const toast = useToast(), confirm = useConfirm()
  const [rows, setRows] = useState(null), [q, setQ] = useState(''), [opts, setOpts] = useState({})
  const [edit, setEdit] = useState(null), [form, setForm] = useState({}), [busy, setBusy] = useState(false), [catMap, setCatMap] = useState({})

  const load = useCallback(async () => {
    let s = supabase.from(table).select('*')
    for (const [c, asc] of order) s = s.order(c, { ascending: asc !== false })
    const { data, error } = await s.limit(1500)
    if (error) { toast.err(error.message); return setRows([]) }
    setRows(data || [])
  }, [table]) // eslint-disable-line
  useEffect(() => { load() }, [load])
  useEffect(() => {
    fields.filter((f) => f.optionsFrom).forEach(async (f) => {
      const { table: t, value, label } = f.optionsFrom
      const { data } = await supabase.from(t).select(`${value}, ${label}`).order(label)
      setOpts((o) => ({ ...o, [f.key]: (data || []).map((r) => ({ v: r[value], l: r[label] })) }))
    })
  }, []) // eslint-disable-line

  useEffect(() => {
    if (!fields.some((f) => f.type === 'sizes')) return
    supabase.from('categories').select('id,sizes').then(({ data }) => setCatMap(Object.fromEntries((data || []).map((c) => [c.id, c.sizes || []]))))
  }, []) // eslint-disable-line
  const optList = (f) => f.options ? f.options.map((o) => (typeof o === 'string' ? { v: o, l: o } : { v: o[0], l: o[1] })) : opts[f.key] || []
  const open = (row) => { setEdit(row || 'new'); setForm(Object.fromEntries(fields.map((f) => [f.key, initial(f, row ? row[f.key] : undefined)]))) }
  const set = (k, v) => setForm((s) => ({ ...s, [k]: v }))

  const save = async () => {
    const isNew = edit === 'new', payload = {}
    for (const f of fields) {
      if (f.hidden) { if (isNew && f.slugFrom) { const b = slugify(form[f.slugFrom]); payload[f.key] = b || 'item-' + Math.random().toString(36).slice(2, 7) } continue }
      if (f.ro || (!isNew && f.lockOnEdit)) continue
      // stock goes down by itself when customers order: only write it if you really changed it in this form
      if (f.changedOnly && !isNew && String(form[f.key] ?? '') === String(initial(f, edit[f.key]) ?? '')) continue
      let v = toDb(f, form[f.key])
      if (f.upper && typeof v === 'string') v = v.toUpperCase().replace(/[^A-Z0-9]/g, '')
      if (f.req && (v === null || v === '' || (Array.isArray(v) && !v.length))) return toast.err(`${f.label} is required.`)
      if (isNew && (v === null || v === '')) continue
      payload[f.key] = v
    }
    if (stamp) payload[stamp] = new Date().toISOString()
    setBusy(true)
    let r = isNew ? await supabase.from(table).insert(payload) : await supabase.from(table).update(payload).eq(pk, edit[pk])
    if (isNew && r.error && r.error.code === '23505') { const sf = fields.find((f) => f.hidden && f.slugFrom); if (sf) { payload[sf.key] += '-' + Math.random().toString(36).slice(2, 5); r = await supabase.from(table).insert(payload) } }
    setBusy(false)
    if (r.error) return toast.err(r.error.message)
    audit(isNew ? 'create' : 'update', { table, key: isNew ? payload[pk] : edit[pk] })
    toast.ok('Saved.'); setEdit(null); load()
  }
  const del = async () => {
    if (!(await confirm({ title: 'Delete this?', text: 'This cannot be undone.', ok: 'Delete', danger: true }))) return
    setBusy(true); const { error } = await supabase.from(table).delete().eq(pk, edit[pk]); setBusy(false)
    if (error) return toast.err(error.message)
    audit('delete', { table, key: edit[pk] }); toast.ok('Deleted.'); setEdit(null); load()
  }

  const cols = fields.filter((f) => f.list)
  const shown = useMemo(() => {
    const k = q.trim().toLowerCase(); if (!k || !rows) return rows
    const keys = searchKeys || cols.map((c) => c.key)
    return rows.filter((r) => keys.some((c) => String(r[c] ?? '').toLowerCase().includes(k)))
  }, [rows, q]) // eslint-disable-line
  const cell = (f, r) => {
    const v = r[f.key]
    if (f.render) return f.render(r)
    if (f.type === 'bool') return v ? <Badge kind="green">Yes</Badge> : <Badge>No</Badge>
    if (f.type === 'select' || f.type === 'multi') { const o = optList(f); return Array.isArray(v) ? v.map((x) => (o.find((y) => y.v === x) || {}).l || x).join(', ') : (o.find((y) => y.v === v) || {}).l ?? v ?? '' }
    if (f.type === 'image') return v ? <img className="th" src={v} alt="" /> : ''
    if (f.type === 'images') return v && v[0] ? <img className="th" src={v[0]} alt="" /> : ''
    if (f.type === 'video') return v ? <Badge kind="green">Has video</Badge> : ''
    if (f.type === 'datetime') return fmtDT(v)
    if (f.type === 'list' || f.type === 'sizes') return (v || []).join(', ') || (f.type === 'sizes' ? 'All sizes' : '')
    if (f.type === 'json') return ''
    return String(v ?? '').slice(0, 70)
  }
  const field = (f) => {
    if (f.hidden) return null
    const dis = f.ro || (edit !== 'new' && f.lockOnEdit) || !canEdit && edit !== 'new', val = form[f.key]
    let el
    switch (f.type) {
      case 'bool': return <label key={f.key} className="jb"><input type="checkbox" disabled={dis} checked={!!val} onChange={(e) => set(f.key, e.target.checked)} /><span>{f.label}</span></label>
      case 'textarea': el = <textarea rows={f.rows || 4} disabled={dis} value={val} onChange={(e) => set(f.key, e.target.value)} />; break
      case 'number': el = <input type="number" step="any" disabled={dis} value={val} onChange={(e) => set(f.key, e.target.value)} />; break
      case 'datetime': el = <DateTimePicker disabled={dis} value={val} onChange={(v) => set(f.key, v)} />; break
      case 'select': el = <Select disabled={dis} value={val ?? ''} onChange={(v) => set(f.key, v)} title={f.label} placeholder={f.req ? 'Choose…' : 'None'} options={[...(f.req ? [] : [{ v: '', l: 'None' }]), ...optList(f)]} />; break
      case 'multi': el = <Chips disabled={dis} options={optList(f)} value={val || []} onChange={(v) => set(f.key, v)} />; break
      case 'sizes': el = <SizePicker disabled={dis} value={val} allowAll={f.allowAll} onChange={(v) => set(f.key, v)} catSizes={f.allowAll ? catMap[form.category_id] : null} extra={Object.values(catMap).flat()} />; break
      case 'icon': el = <IconPicker disabled={dis} value={val} onChange={(v) => set(f.key, v)} />; break
      case 'image': el = <ImageInput value={val} onChange={(v) => set(f.key, v)} bucket={bucket || 'site-images'} folder={table} aspect={f.aspect ?? null} />; break
      case 'images': el = <ImagesInput value={val} onChange={(v) => set(f.key, v)} bucket={bucket || 'product-images'} folder={table} aspect={f.aspect ?? null} />; break
      case 'video': el = <VideoInput disabled={dis} value={val} onChange={(v) => set(f.key, v)} bucket={bucket || 'product-images'} folder={table + '-video'} />; break
      case 'json': el = <JsonEditor value={val} onChange={(v) => set(f.key, v)} />; break
      case 'svg': el = <SvgInput disabled={dis} value={val} onChange={(v) => set(f.key, v)} />; break
      default: el = <input disabled={dis} value={val ?? ''} maxLength={f.max || 500} onChange={(e) => set(f.key, e.target.value)} />
    }
    const custom = ['select', 'datetime', 'multi', 'sizes', 'icon', 'image', 'images', 'video', 'svg', 'json'].includes(f.type), Wrap = custom ? 'div' : 'label'
    return <Wrap key={f.key} className={'fld' + (f.full || ['textarea', 'images', 'video', 'json', 'multi', 'image', 'svg', 'sizes'].includes(f.type) ? ' full' : '')}><span className="fl">{f.label}{f.req ? ' *' : ''}</span>{el}{f.hint ? <small className="muted">{f.hint}</small> : null}</Wrap>
  }

  return (
    <Page title={title} sub={sub} actions={<>{canCreate ? <button className="btn pri" onClick={() => open()}>+ Add new</button> : null}</>}>
      <div className="bar"><input className="search" placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} /><span className="muted small">{shown ? shown.length : 0} item(s)</span></div>
      {!rows ? <Spinner /> : !shown.length ? <Empty /> : (
        <div className="tw"><table className="tbl"><thead><tr>{thumb ? <th /> : null}{cols.map((c) => <th key={c.key}>{c.label}</th>)}</tr></thead>
          <tbody>{shown.map((r) => <tr key={r[pk]} onClick={() => open(r)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && open(r)}>{thumb ? <td>{thumb(r)}</td> : null}{cols.map((c) => <td key={c.key}>{cell(c, r)}</td>)}</tr>)}</tbody></table></div>)}
      {edit ? (
        <Modal wide={wide} title={edit === 'new' ? `Add: ${title}` : `Edit: ${title}`} onClose={() => setEdit(null)}
          foot={<>{edit !== 'new' && canDelete ? <button className="btn danger" disabled={busy} onClick={del}>Delete</button> : <span />}<span className="grow" /><button className="btn" onClick={() => setEdit(null)}>Close</button>{canEdit || edit === 'new' ? <button className="btn pri" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save'}</button> : null}</>}>
          <div className="fgrid">{fields.map(field)}</div>
        </Modal>) : null}
    </Page>
  )
}
