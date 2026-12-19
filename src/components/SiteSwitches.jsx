import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { audit } from '../lib/audit'
import Icon from './Icon'
import { Field, Modal, useConfirm, useToast } from './ui'

/* Two quick switches for the customer website (stored in site_content):
   - "home.map_visible"   true / false          -> India map block on the home page
   - "site.coming_soon"   { enabled, texts... } -> coming-soon page instead of the whole website */
const SITE = 'https://vermasemporium.com'
const MAP_KEY = 'home.map_visible', CS_KEY = 'site.coming_soon'
const CS_DEFAULT = {
  enabled: false,
  badge: 'Coming soon',
  title: 'Our website is coming soon',
  text: 'We are putting the finishing touches on something special. Please visit us again shortly.',
  note: 'Thank you for your patience.',
  show_whatsapp: true, whatsapp_label: 'Chat on WhatsApp',
  show_call: true, call_label: 'Call us',
}
const on = (v) => v === true || v === 'true'

const CSS = `
.sws{display:grid;gap:12px;margin-bottom:26px}
.swc{display:flex;align-items:center;gap:14px;padding:16px;background:#fff;border:1px solid var(--ln2);border-radius:14px;box-shadow:var(--sh)}
.swc .swi{flex:none;display:grid;place-items:center;width:40px;height:40px;border-radius:11px;background:var(--soft);color:var(--acc)}
.swc.live .swi{background:#fdecd2;color:var(--wa)}
.swc .swt{flex:1;min-width:0}.swc .swt b{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-weight:600}
.swc .swt small{display:block;color:var(--mu);font-size:13px;margin-top:2px}
.swc .swa{display:flex;align-items:center;gap:10px;flex:none}
.swp{display:inline-flex;align-items:center;gap:6px;padding:2px 9px;border-radius:999px;font-size:11.5px;font-weight:600;background:#e8e6df;color:var(--mu)}
.swp i{width:6px;height:6px;border-radius:50%;background:currentColor}
.swp.ok{background:#e1efe6;color:var(--ok)}.swp.warn{background:#fdecd2;color:var(--wa)}
.swh{display:flex;align-items:center;gap:8px;margin:0 0 6px;font-size:13px;font-weight:600;color:var(--mu)}
@media(max-width:600px){.swc{flex-wrap:wrap}.swc .swa{width:100%;justify-content:space-between}}
`

export default function SiteSwitches() {
  const toast = useToast(), confirm = useConfirm()
  const [map, setMap] = useState(null), [cs, setCs] = useState(null), [busy, setBusy] = useState(''), [edit, setEdit] = useState(null)

  useEffect(() => {
    let live = true
    supabase.from('site_content').select('key, value').in('key', [MAP_KEY, CS_KEY]).then(({ data, error }) => {
      if (!live) return
      if (error) { toast.err(error.message); setMap(true); setCs(CS_DEFAULT); return }
      const m = (data || []).find((r) => r.key === MAP_KEY), c = (data || []).find((r) => r.key === CS_KEY)
      setMap(m ? ![false, 'false', 0].includes(m.value) : true)
      setCs({ ...CS_DEFAULT, ...(c && c.value && typeof c.value === 'object' ? c.value : {}) })
    })
    return () => { live = false }
  }, []) // eslint-disable-line

  /* update the row, or create it the first time */
  const store = async (key, value) => {
    const at = new Date().toISOString()
    const up = await supabase.from('site_content').update({ value, updated_at: at }).eq('key', key).select('key')
    if (up.error) throw up.error
    if (!up.data || !up.data.length) { const ins = await supabase.from('site_content').insert({ key, value, updated_at: at }); if (ins.error) throw ins.error }
    audit('update', { table: 'site_content', key })
  }

  const toggleMap = async (v) => {
    setBusy('map')
    try { await store(MAP_KEY, v); setMap(v); toast.ok(v ? 'India map is now shown on the home page.' : 'India map is now hidden on the home page.') } catch (e) { toast.err(e) }
    setBusy('')
  }
  const toggleCs = async (v) => {
    if (v && !(await confirm({ title: 'Turn on Coming soon?', text: 'Every visitor will see only the Coming soon page. Nobody can browse, order or pay until you turn it off.', ok: 'Turn on' }))) return
    setBusy('cs')
    try { const n = { ...cs, enabled: v }; await store(CS_KEY, n); setCs(n); toast.ok(v ? 'Coming soon page is ON for visitors.' : 'Coming soon page is OFF. The website is open again.') } catch (e) { toast.err(e) }
    setBusy('')
  }
  const saveText = async () => {
    setBusy('cs')
    try { const n = { ...edit, enabled: cs.enabled }; await store(CS_KEY, n); setCs(n); setEdit(null); toast.ok('Coming soon page saved.') } catch (e) { toast.err(e) }
    setBusy('')
  }
  const f = (k) => (e) => setEdit((s) => ({ ...s, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))

  if (map === null || cs === null) return null
  const live = on(cs.enabled)
  return (
    <div className="sws">
      <style>{CSS}</style>
      <h4 className="swh">Website switches</h4>

      <div className="swc">
        <span className="swi"><Icon n="markets" size={20} /></span>
        <div className="swt"><b>India map on home page<span className={'swp ' + (map ? 'ok' : '')}><i />{map ? 'Showing' : 'Hidden'}</span></b><small>The map "Our collection comes from these markets" on the customer home page.</small></div>
        <div className="swa"><label className="jb" style={{ margin: 0 }} title={map ? 'Hide the map' : 'Show the map'}><input type="checkbox" role="switch" aria-label="Show India map on home page" checked={map} disabled={busy === 'map'} onChange={(e) => toggleMap(e.target.checked)} /></label></div>
      </div>

      <div className={'swc' + (live ? ' live' : '')}>
        <span className="swi"><Icon n="clock" size={20} /></span>
        <div className="swt"><b>Coming soon page<span className={'swp ' + (live ? 'warn' : '')}><i />{live ? 'ON - website closed' : 'OFF - website open'}</span></b><small>When ON, visitors see an animated "Coming soon" page instead of the website. You can edit its texts.</small></div>
        <div className="swa">
          <button type="button" className="btn sm" onClick={() => setEdit({ ...cs })}>Edit page</button>
          <a className="btn sm" target="_blank" rel="noopener noreferrer" href={SITE + '/?cs_preview=1'}>Preview</a>
          <label className="jb" style={{ margin: 0 }} title={live ? 'Open the website' : 'Close the website'}><input type="checkbox" role="switch" aria-label="Coming soon page" checked={live} disabled={busy === 'cs'} onChange={(e) => toggleCs(e.target.checked)} /></label>
        </div>
      </div>
      <p className="muted small" style={{ margin: '0 2px' }}>Changes reach visitors within a few minutes. To check the real website while Coming soon is ON, open <code>{SITE}/?preview=1</code> in your own browser.</p>

      {edit ? (
        <Modal wide title="Coming soon page" onClose={() => setEdit(null)} foot={<><span className="grow" /><button className="btn" onClick={() => setEdit(null)}>Close</button><button className="btn pri" disabled={busy === 'cs'} onClick={saveText}>{busy === 'cs' ? 'Saving…' : 'Save'}</button></>}>
          <Field label="Small label above the heading" hint="Leave empty to hide it."><input maxLength={40} value={edit.badge || ''} onChange={f('badge')} /></Field>
          <Field label="Heading"><input maxLength={90} value={edit.title || ''} onChange={f('title')} /></Field>
          <Field label="Message" hint="Press Enter for a new paragraph. You can write anything here."><textarea rows={5} maxLength={600} value={edit.text || ''} onChange={f('text')} /></Field>
          <Field label="Small line below the message" hint="Leave empty to hide it."><input maxLength={90} value={edit.note || ''} onChange={f('note')} /></Field>
          <div className="fgrid">
            <div><label className="jb"><input type="checkbox" checked={edit.show_whatsapp !== false} onChange={f('show_whatsapp')} />Show WhatsApp button</label><Field label="WhatsApp button text"><input maxLength={30} value={edit.whatsapp_label || ''} onChange={f('whatsapp_label')} /></Field></div>
            <div><label className="jb"><input type="checkbox" checked={edit.show_call !== false} onChange={f('show_call')} />Show Call button</label><Field label="Call button text"><input maxLength={30} value={edit.call_label || ''} onChange={f('call_label')} /></Field></div>
          </div>
          <p className="muted small">Saving here does not turn the page on or off. Use the switch for that.</p>
        </Modal>
      ) : null}
    </div>
  )
}
