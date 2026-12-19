import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { audit } from '../lib/audit'
import Icon from '../components/Icon'
import { Page, Spinner, useToast, useConfirm } from '../components/ui'

/* Website themes. Christmas home = a separate festive home page that lives in its own folder on the website (src/themes/christmas).
   One switch (stored in site_content -> "theme.christmas"):  ON = visitors see the Christmas home,  OFF = the normal home page. */
const SITE = 'https://vermasemporium.com'
const KEY = 'theme.christmas'
const DEF = { enabled: false, sound: true, snow: true, decor3d: true }
const on = (v) => v === true || v === 'true'
const yes = (v) => ![false, 'false', 0, '0'].includes(v)

const CSS = `
.thm{display:grid;gap:12px;margin-bottom:22px}
.thc{display:flex;align-items:center;gap:14px;padding:16px;background:#fff;border:1px solid var(--ln2);border-radius:14px;box-shadow:var(--sh)}
.thc .thi{flex:none;display:grid;place-items:center;width:44px;height:44px;border-radius:12px;background:var(--soft);color:var(--acc);font-size:22px}
.thc.live{border-color:#1c8a5a;box-shadow:0 0 0 3px rgba(28,138,90,.14),var(--sh)}.thc.live .thi{background:#e1efe6}
.thc .tht{flex:1;min-width:0}.thc .tht b{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-weight:600}
.thc .tht small{display:block;color:var(--mu);font-size:13px;margin-top:2px}
.thc .tha{display:flex;align-items:center;gap:10px;flex:none}
.thp{display:inline-flex;align-items:center;gap:6px;padding:2px 9px;border-radius:999px;font-size:11.5px;font-weight:600;background:#e8e6df;color:var(--mu)}
.thp i{width:6px;height:6px;border-radius:50%;background:currentColor}.thp.ok{background:#e1efe6;color:var(--ok)}
.thh{display:flex;align-items:center;gap:8px;margin:0 0 6px;font-size:13px;font-weight:600;color:var(--mu)}
.thc.sub{padding:12px 16px;margin-left:22px}
@media(max-width:600px){.thc{flex-wrap:wrap}.thc .tha{width:100%;justify-content:space-between}.thc.sub{margin-left:0}}
`

export default function Theme() {
  const toast = useToast(), confirm = useConfirm()
  const [cfg, setCfg] = useState(null), [busy, setBusy] = useState('')

  useEffect(() => {
    let live = true
    supabase.from('site_content').select('key, value').eq('key', KEY).maybeSingle().then(({ data, error }) => {
      if (!live) return
      if (error) toast.err(error.message)
      setCfg({ ...DEF, ...(data && data.value && typeof data.value === 'object' ? data.value : {}) })
    })
    return () => { live = false }
  }, []) // eslint-disable-line

  /* update the row, or create it the first time */
  const store = async (value) => {
    const at = new Date().toISOString()
    const up = await supabase.from('site_content').update({ value, updated_at: at }).eq('key', KEY).select('key')
    if (up.error) throw up.error
    if (!up.data || !up.data.length) { const ins = await supabase.from('site_content').insert({ key: KEY, value, updated_at: at }); if (ins.error) throw ins.error }
    audit('update', { table: 'site_content', key: KEY })
  }
  const set = async (patch, msg, name) => {
    setBusy(name)
    try { const n = { ...cfg, ...patch }; await store(n); setCfg(n); toast.ok(msg) } catch (e) { toast.err(e) }
    setBusy('')
  }
  const toggleMain = async (v) => {
    if (v && !(await confirm({ title: 'Turn on the Christmas home?', text: 'Every visitor will see the Christmas home page (decorations, snow and sound). Your normal home page comes back the moment you turn this off.', ok: 'Turn on' }))) return
    set({ enabled: v }, v ? 'Christmas home is LIVE for visitors.' : 'Christmas home is OFF. The normal home page is back.', 'main')
  }

  if (!cfg) return <Page title="Theme" sub="Festive home pages."><Spinner /></Page>
  const live = on(cfg.enabled)
  return (
    <Page title="Theme" sub="Switch a festive home page on or off. Only the home page changes, nothing else on the website.">
      <style>{CSS}</style>
      <div className="thm">
        <h4 className="thh">Christmas home</h4>
        <div className={'thc' + (live ? ' live' : '')}>
          <span className="thi" aria-hidden="true">🎄</span>
          <div className="tht"><b>Christmas home page<span className={'thp ' + (live ? 'ok' : '')}><i />{live ? 'ON - visitors see it' : 'OFF - normal home page'}</span></b><small>3D baubles and gifts, snow, blinking lights, Santa's flying sleigh in the top bar, a different Santa scene after every section, Christmas colours and Christmas music. Same sections and products as your normal home.</small></div>
          <div className="tha">
            <a className="btn sm" target="_blank" rel="noopener noreferrer" href={SITE + '/?xmas_preview=1'}>Preview</a>
            <label className="jb" style={{ margin: 0 }} title={live ? 'Go back to the normal home' : 'Show the Christmas home'}><input type="checkbox" role="switch" aria-label="Christmas home page" checked={live} disabled={busy === 'main'} onChange={(e) => toggleMain(e.target.checked)} /></label>
          </div>
        </div>

        <div className="thc sub"><div className="tht"><b>Christmas music</b><small>Soft Christmas music plays on the home page. A small bell button lets visitors mute it. Phones and browsers start sound only after the first tap.</small></div>
          <div className="tha"><label className="jb" style={{ margin: 0 }}><input type="checkbox" role="switch" aria-label="Christmas sound" checked={yes(cfg.sound)} disabled={busy === 'sound'} onChange={(e) => set({ sound: e.target.checked }, e.target.checked ? 'Sound is on.' : 'Sound is off.', 'sound')} /></label></div></div>
        <div className="thc sub"><div className="tht"><b>Falling snow</b><small>Light snow over the home page.</small></div>
          <div className="tha"><label className="jb" style={{ margin: 0 }}><input type="checkbox" role="switch" aria-label="Falling snow" checked={yes(cfg.snow)} disabled={busy === 'snow'} onChange={(e) => set({ snow: e.target.checked }, e.target.checked ? 'Snow is on.' : 'Snow is off.', 'snow')} /></label></div></div>
        <div className="thc sub"><div className="tht"><b>3D baubles and gifts</b><small>The swinging baubles and spinning gift boxes around the big banner.</small></div>
          <div className="tha"><label className="jb" style={{ margin: 0 }}><input type="checkbox" role="switch" aria-label="3D decorations" checked={yes(cfg.decor3d)} disabled={busy === 'd3'} onChange={(e) => set({ decor3d: e.target.checked }, e.target.checked ? '3D decorations are on.' : '3D decorations are off.', 'd3')} /></label></div></div>

        <p className="muted small" style={{ margin: '2px 2px 0' }}>Changes reach visitors within a few seconds. To look at the Christmas home while it is OFF, use Preview (or open <code>{SITE}/?xmas_preview=1</code>).</p>
        <p className="muted small" style={{ margin: '0 2px' }}><Icon n="check" size={14} /> To remove the theme for good: turn it OFF, then delete the folder <code>src/themes/christmas</code> from the website. The normal home keeps working.</p>
      </div>
    </Page>
  )
}
