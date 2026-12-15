import { useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { audit } from '../lib/audit'
import { humanName, parseSvg, readFileText } from '../lib/svg'
import Icon from '../components/Icon'
import { Select, Svg, loadIcons, saveIconFile } from '../components/Pickers'
import { Empty, Modal, Page, Spinner, useConfirm, useToast } from '../components/ui'

export default function Icons() {
  const toast = useToast(), confirm = useConfirm(), addRef = useRef(null), repRef = useRef(null)
  const [rows, setRows] = useState(null), [q, setQ] = useState(''), [cur, setCur] = useState(null), [busy, setBusy] = useState(false)
  const load = async () => setRows(await loadIcons(true))
  useEffect(() => { load() }, [])
  const list = (rows || []).filter((r) => !q || (r.key + ' ' + humanName(r.key)).toLowerCase().includes(q.toLowerCase()))

  const add = async (e) => {
    const files = [...e.target.files]; e.target.value = ''; if (!files.length) return
    setBusy(true); let n = 0
    for (const f of files) if (await saveIconFile(f, toast)) n++
    setBusy(false); if (n) toast.ok(n === 1 ? 'Icon added.' : `${n} icons added.`); load()
  }
  const replace = async (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return
    if (!/\.svg$/i.test(f.name) && f.type !== 'image/svg+xml') return toast.err('Please choose an SVG icon file.')
    if (f.size > 200 * 1024) return toast.err('This icon file is too big (maximum 200 KB).')
    try { const p = parseSvg(await readFileText(f)); setCur((c) => ({ ...c, body: p.body, view_box: p.viewBox, mode: p.mode, changed: true })) } catch (x) { toast.err(x.message) }
  }
  const save = async () => {
    setBusy(true)
    const { error } = await supabase.from('site_icons').update({ body: cur.body, view_box: cur.view_box, mode: cur.mode, updated_at: new Date().toISOString() }).eq('key', cur.key)
    setBusy(false)
    if (error) return toast.err(error.message)
    audit('update', { table: 'site_icons', key: cur.key }); toast.ok('Saved.'); setCur(null); load()
  }
  const del = async () => {
    if (!(await confirm({ title: 'Delete this icon?', text: 'If the website uses it somewhere, that place will show no icon.', ok: 'Delete', danger: true }))) return
    setBusy(true); const { error } = await supabase.from('site_icons').delete().eq('key', cur.key); setBusy(false)
    if (error) return toast.err(error.message)
    audit('delete', { table: 'site_icons', key: cur.key }); toast.ok('Deleted.'); setCur(null); load()
  }
  return (
    <Page title="Icons" sub="The small pictures used on the website. Upload your own SVG icons and choose them wherever an icon is needed." actions={<><input ref={addRef} type="file" accept=".svg,image/svg+xml" multiple hidden onChange={add} /><button className="btn pri" disabled={busy} onClick={() => addRef.current.click()}><Icon n="upload" size={16} />{busy ? 'Adding…' : 'Upload icons'}</button></>}>
      <div className="bar"><div className="searchbox"><Icon n="search" size={16} /><input className="search" placeholder="Search icons…" value={q} onChange={(e) => setQ(e.target.value)} /></div><span className="muted small">{list.length} icons</span></div>
      {!rows ? <Spinner /> : !list.length ? <Empty>No icons yet. Press Upload icons to add one.</Empty> : (
        <div className="igrid big">{list.map((r) => <button type="button" key={r.key} className="itile" onClick={() => setCur({ ...r })}><Svg body={r.body} vb={r.view_box || '0 0 24 24'} mode={r.mode} sw={r.stroke_width} size={32} /><span>{humanName(r.key)}</span></button>)}</div>)}
      {cur ? (
        <Modal title={humanName(cur.key)} onClose={() => setCur(null)} foot={<><button className="btn danger" disabled={busy} onClick={del}>Delete</button><span className="grow" /><button className="btn" onClick={() => setCur(null)}>Close</button><button className="btn pri" disabled={busy || !cur.changed} onClick={save}>{busy ? 'Saving…' : 'Save'}</button></>}>
          <div className="iprev"><Svg body={cur.body} vb={cur.view_box || '0 0 24 24'} mode={cur.mode} sw={cur.stroke_width} size={72} /></div>
          <input ref={repRef} type="file" accept=".svg,image/svg+xml" hidden onChange={replace} />
          <div className="bar center"><button className="btn" onClick={() => repRef.current.click()}><Icon n="upload" size={16} />Replace with new file</button></div>
          <label className="fld"><span className="fl">Style</span><Select value={cur.mode || 'stroke'} onChange={(v) => setCur({ ...cur, mode: v, changed: true })} options={[{ v: 'stroke', l: 'Outline (lines)' }, { v: 'fill', l: 'Solid (filled)' }]} /><small className="muted">Change this only if the icon looks wrong on the website.</small></label>
        </Modal>) : null}
    </Page>
  )
}
