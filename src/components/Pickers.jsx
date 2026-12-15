import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import DOMPurify from 'dompurify'
import Icon from './Icon'
import { useToast } from './ui'
import { supabase } from '../lib/supabase'
import { audit } from '../lib/audit'
import { fit48, humanName, nameOfFile, parseSvg, readFileText } from '../lib/svg'

/* ---------------------------------------------------------------- sheet (popup used by every picker) */
export function Sheet({ title, onClose, children, wide }) {
  useEffect(() => {
    const k = (e) => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); onClose() } }
    window.addEventListener('keydown', k, true)
    return () => window.removeEventListener('keydown', k, true)
  }, [onClose])
  return createPortal(
    <div className="sback" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={'sheet' + (wide ? ' wide' : '')} role="dialog" aria-modal="true" aria-label={title}>
        <span className="grab" aria-hidden="true" />
        {title ? <div className="sht"><b>{title}</b><button type="button" className="x" onClick={onClose} aria-label="Close"><Icon n="close" size={18} /></button></div> : null}
        {children}
      </div>
    </div>, document.body)
}

/* ---------------------------------------------------------------- dates */
const pad = (n) => String(n).padStart(2, '0')
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const todayIST = () => new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10)
const parseD = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ''); return m ? { y: +m[1], m: +m[2] - 1, d: +m[3] } : null }
const isoD = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`
const fmtD = (s) => { const p = parseD(s); return p ? `${p.d} ${MONTHS[p.m].slice(0, 3)} ${p.y}` : '' }
const fmtT = (h24, mi) => `${h24 % 12 || 12}:${pad(mi)} ${h24 < 12 ? 'am' : 'pm'}`

function Cal({ value, onPick, min, max }) {
  const sel = parseD(value), now = parseD(todayIST())
  const [view, setView] = useState({ y: (sel || now).y, m: (sel || now).m }), [years, setYears] = useState(false)
  const first = new Date(Date.UTC(view.y, view.m, 1)).getUTCDay(), count = new Date(Date.UTC(view.y, view.m + 1, 0)).getUTCDate()
  const go = (d) => setView((v) => { const t = v.m + d; return { y: v.y + Math.floor(t / 12), m: ((t % 12) + 12) % 12 } })
  const off = (s) => (min && s < min) || (max && s > max)
  const cells = []
  for (let i = 0; i < first; i++) cells.push(null)
  for (let d = 1; d <= count; d++) cells.push(d)
  const yrs = []; for (let y = now.y - 6; y <= now.y + 6; y++) yrs.push(y)
  return (
    <div className="cal">
      <div className="calh">
        <button type="button" className="calt" onClick={() => setYears(!years)}>{MONTHS[view.m]} {view.y}<Icon n="chevd" size={16} /></button>
        {years ? null : <div className="caln"><button type="button" onClick={() => go(-1)} aria-label="Previous month"><Icon n="chevl" size={18} /></button><button type="button" onClick={() => go(1)} aria-label="Next month"><Icon n="chevr" size={18} /></button></div>}
      </div>
      {years ? (
        <div className="calyears">
          <div className="yrs">{yrs.map((y) => <button type="button" key={y} className={y === view.y ? 'on' : ''} onClick={() => setView((v) => ({ ...v, y }))}>{y}</button>)}</div>
          <div className="mons">{MONTHS.map((n, i) => <button type="button" key={n} className={i === view.m ? 'on' : ''} onClick={() => { setView((v) => ({ ...v, m: i })); setYears(false) }}>{n.slice(0, 3)}</button>)}</div>
        </div>
      ) : (
        <>
          <div className="calw">{['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <span key={i}>{d}</span>)}</div>
          <div className="calg">{cells.map((d, i) => {
            if (!d) return <span key={i} />
            const s = isoD(view.y, view.m, d)
            return <button type="button" key={i} disabled={off(s)} className={(s === value ? 'on ' : '') + (s === todayIST() ? 'now' : '')} onClick={() => onPick(s)}>{d}</button>
          })}</div>
        </>
      )}
    </div>
  )
}

export function DatePicker({ value, onChange, min, max, placeholder = 'Select date', clearable, disabled, className = '' }) {
  const [open, setOpen] = useState(false)
  const today = todayIST(), canToday = !((min && today < min) || (max && today > max))
  const pick = (s) => { onChange(s); setOpen(false) }
  return (
    <>
      <button type="button" className={'pk ' + className} disabled={disabled} onClick={() => setOpen(true)}><Icon n="calendar" size={16} /><span className={value ? '' : 'ph'}>{value ? fmtD(value) : placeholder}</span></button>
      {open ? (
        <Sheet title="Select date" onClose={() => setOpen(false)}>
          <div className="big-date">{value ? fmtD(value) : 'No date chosen'}</div>
          <Cal value={value} onPick={pick} min={min} max={max} />
          <div className="shf">
            {canToday ? <button type="button" className="btn sm" onClick={() => pick(today)}>Today</button> : null}
            {clearable && value ? <button type="button" className="btn sm" onClick={() => pick('')}>Clear</button> : null}
            <span className="grow" /><button type="button" className="btn sm" onClick={() => setOpen(false)}>Close</button>
          </div>
        </Sheet>) : null}
    </>
  )
}

export function DateTimePicker({ value, onChange, placeholder = 'No date set', clearable = true, disabled }) {
  const [open, setOpen] = useState(false), [date, setDate] = useState(''), [h, setH] = useState(10), [mi, setMi] = useState(0), [pm, setPm] = useState(false)
  const show = () => {
    const d = parseD(value), t = /T(\d{2}):(\d{2})/.exec(value || '')
    setDate(d ? isoD(d.y, d.m, d.d) : todayIST())
    const h24 = t ? +t[1] : 10; setH(h24 % 12 || 12); setMi(t ? Math.round(+t[2] / 5) * 5 % 60 : 0); setPm(h24 >= 12); setOpen(true)
  }
  const h24 = (h % 12) + (pm ? 12 : 0)
  const done = () => { onChange(`${date}T${pad(h24)}:${pad(mi)}`); setOpen(false) }
  const label = value ? `${fmtD(value)}, ${fmtT(+value.slice(11, 13), +value.slice(14, 16))}` : ''
  return (
    <>
      <button type="button" className="pk" disabled={disabled} onClick={show}><Icon n="calendar" size={16} /><span className={value ? '' : 'ph'}>{label || placeholder}</span></button>
      {open ? (
        <Sheet title="Select date and time" onClose={() => setOpen(false)}>
          <div className="big-date">{fmtD(date)}, {fmtT(h24, mi)}</div>
          <Cal value={date} onPick={setDate} />
          <div className="timeh">Time</div>
          <div className="timeg">
            <div className="chipset">{Array.from({ length: 12 }, (_, i) => i + 1).map((x) => <button type="button" key={x} className={'chip' + (x === h ? ' on' : '')} onClick={() => setH(x)}>{x}</button>)}</div>
            <div className="chipset">{[0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55].map((x) => <button type="button" key={x} className={'chip' + (x === mi ? ' on' : '')} onClick={() => setMi(x)}>{pad(x)}</button>)}</div>
            <div className="chipset"><button type="button" className={'chip' + (!pm ? ' on' : '')} onClick={() => setPm(false)}>AM</button><button type="button" className={'chip' + (pm ? ' on' : '')} onClick={() => setPm(true)}>PM</button></div>
          </div>
          <div className="shf">
            {clearable && value ? <button type="button" className="btn sm" onClick={() => { onChange(''); setOpen(false) }}>Clear</button> : null}
            <span className="grow" /><button type="button" className="btn sm" onClick={() => setOpen(false)}>Cancel</button><button type="button" className="btn sm pri" onClick={done}>Done</button>
          </div>
        </Sheet>) : null}
    </>
  )
}

/* ---------------------------------------------------------------- dropdown */
export function Select({ value, onChange, options, placeholder = 'Select', disabled, className = '', title }) {
  const [open, setOpen] = useState(false), [q, setQ] = useState('')
  const cur = options.find((o) => String(o.v) === String(value ?? ''))
  const list = q ? options.filter((o) => String(o.l).toLowerCase().includes(q.toLowerCase())) : options
  const pick = (v) => { onChange(v); setOpen(false); setQ('') }
  return (
    <>
      <button type="button" className={'pk sel ' + className} disabled={disabled} onClick={() => setOpen(true)}><span className={cur && cur.v !== '' ? '' : 'ph'}>{cur ? cur.l : placeholder}</span><Icon n="chevd" size={16} /></button>
      {open ? (
        <Sheet title={title || placeholder} onClose={() => { setOpen(false); setQ('') }}>
          {options.length > 9 ? <div className="sq"><Icon n="search" size={16} /><input autoFocus placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} /></div> : null}
          <div className="olist" role="listbox">{list.length ? list.map((o) => <button type="button" role="option" aria-selected={String(o.v) === String(value ?? '')} key={String(o.v)} className={String(o.v) === String(value ?? '') ? 'on' : ''} onClick={() => pick(o.v)}><span>{o.l}</span>{String(o.v) === String(value ?? '') ? <Icon n="check" size={18} /> : null}</button>) : <p className="muted pad">Nothing found.</p>}</div>
        </Sheet>) : null}
    </>
  )
}

/* ---------------------------------------------------------------- tick-pills (several choices) */
export function Chips({ options, value = [], onChange, disabled }) {
  return <div className="chipset">{options.map((o) => { const on = value.includes(o.v); return <button type="button" key={o.v} disabled={disabled} className={'chip' + (on ? ' on' : '')} aria-pressed={on} onClick={() => onChange(on ? value.filter((x) => x !== o.v) : [...value, o.v])}>{on ? <Icon n="check" size={14} /> : null}{o.l}</button> })}</div>
}

/* ---------------------------------------------------------------- sizes */
const GROUPS = [
  ['Clothing', ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', '4XL', '5XL']],
  ['Free size', ['Free Size']],
  ['Kids', ['0-1Y', '1-2Y', '2-3Y', '3-4Y', '4-5Y', '5-6Y', '6-7Y', '7-8Y', '8-9Y', '9-10Y', '10-12Y', '12-14Y']],
  ['Waist / bottoms', ['26', '28', '30', '32', '34', '36', '38', '40', '42', '44']],
  ['Footwear (UK)', ['5', '6', '7', '8', '9', '10', '11', '12', '13']],
]
export function SizePicker({ value, onChange, catSizes, extra = [], allowAll, disabled }) {
  const val = Array.isArray(value) ? value : []
  const cat = Array.isArray(catSizes) ? catSizes : []
  const known = new Set(GROUPS.flatMap((g) => g[1]))
  const groups = [...(cat.length ? [['In this category', cat]] : []), ...GROUPS]
  const others = [...new Set([...extra, ...val])].filter((x) => !known.has(x) && !cat.includes(x))
  if (others.length) groups.push(['Other sizes', others])
  const order = [...new Set(groups.flatMap((g) => g[1]).concat(cat))]
  const sorted = (a) => [...new Set(a)].sort((x, y) => order.indexOf(x) - order.indexOf(y))
  const all = allowAll && !val.length
  return (
    <div className={'sizes' + (disabled ? ' dis' : '')}>
      {allowAll ? (
        <div className="allrow">
          <button type="button" disabled={disabled} className={'chip big' + (all ? ' on' : '')} aria-pressed={all} onClick={() => onChange([])}>{all ? <Icon n="check" size={14} /> : null}All sizes</button>
          <small className="muted">{all ? (cat.length ? `Customers can choose: ${cat.join(', ')}` : 'Customers can choose every size of the category.') : 'Or tap the exact sizes you sell below.'}</small>
        </div>) : null}
      {groups.map(([label, list]) => (
        <div className="sgrp" key={label}>
          <div className="sgh"><span>{label}</span><span><button type="button" disabled={disabled} onClick={() => onChange(sorted([...val, ...list]))}>Select all</button><button type="button" disabled={disabled} onClick={() => onChange(val.filter((x) => !list.includes(x)))}>Clear</button></span></div>
          <div className="chipset">{list.map((s) => { const on = val.includes(s); return <button type="button" key={s} disabled={disabled} className={'chip' + (on ? ' on' : '')} aria-pressed={on} onClick={() => onChange(sorted(on ? val.filter((x) => x !== s) : [...val, s]))}>{on ? <Icon n="check" size={14} /> : null}{s}</button> })}</div>
        </div>))}
      {val.length ? <p className="muted small">Selected: {val.join(', ')}</p> : null}
    </div>
  )
}

/* ---------------------------------------------------------------- svg preview + icon upload */
export const Svg = ({ body, vb = '0 0 48 48', size = 30, mode, sw }) => (
  <svg width={size} height={size} viewBox={vb} fill={mode === 'fill' ? 'currentColor' : 'none'} stroke={mode === 'fill' ? 'none' : 'currentColor'} strokeWidth={sw || 2} dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(body || '', { USE_PROFILES: { svg: true } }) }} />
)

let cache = null, pending = null
export const loadIcons = (force) => {
  if (cache && !force) return Promise.resolve(cache)
  if (!pending || force) pending = supabase.from('site_icons').select('key,body,view_box,mode,stroke_width').order('key').then(({ data }) => { cache = data || []; pending = null; return cache })
  return pending
}

export async function saveIconFile(file, toast, wantedName) {
  if (!/\.svg$/i.test(file.name) && file.type !== 'image/svg+xml') { toast.err('Please choose an SVG icon file.'); return null }
  if (file.size > 200 * 1024) { toast.err('This icon file is too big (maximum 200 KB).'); return null }
  let p; try { p = parseSvg(await readFileText(file)) } catch (e) { toast.err(e.message); return null }
  const used = new Set((await loadIcons()).map((i) => i.key))
  const base = wantedName || nameOfFile(file.name); let key = base, n = 2
  while (used.has(key)) key = base + '-' + n++
  const { error } = await supabase.from('site_icons').insert({ key, body: p.body, view_box: p.viewBox, mode: p.mode, updated_at: new Date().toISOString() })
  if (error) { toast.err(error.message); return null }
  audit('create', { table: 'site_icons', key }); await loadIcons(true); return key
}

export function IconPicker({ value, onChange, disabled }) {
  const toast = useToast(), ref = useRef(null)
  const [open, setOpen] = useState(false), [icons, setIcons] = useState(cache || []), [q, setQ] = useState(''), [busy, setBusy] = useState(false)
  useEffect(() => { loadIcons().then(setIcons) }, [])
  const cur = icons.find((i) => i.key === value)
  const list = useMemo(() => icons.filter((i) => !q || (i.key + ' ' + humanName(i.key)).toLowerCase().includes(q.toLowerCase())), [icons, q])
  const upload = async (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return
    setBusy(true); const key = await saveIconFile(f, toast); setBusy(false)
    if (key) { setIcons(await loadIcons()); onChange(key); setOpen(false); toast.ok('Icon added.') }
  }
  return (
    <>
      <button type="button" className="pk" disabled={disabled} onClick={() => setOpen(true)}>
        {cur ? <Svg body={cur.body} vb={cur.view_box || '0 0 24 24'} mode={cur.mode} sw={cur.stroke_width} size={20} /> : <Icon n="icons" size={16} />}
        <span className={value ? '' : 'ph'}>{value ? humanName(value) : 'Choose icon'}</span>
      </button>
      {open ? (
        <Sheet wide title="Choose icon" onClose={() => setOpen(false)}>
          <div className="sq"><Icon n="search" size={16} /><input placeholder="Search icons…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <input ref={ref} type="file" accept=".svg,image/svg+xml" hidden onChange={upload} />
          <div className="igrid">
            <button type="button" className="itile add" disabled={busy} onClick={() => ref.current.click()}><Icon n="upload" size={22} /><span>{busy ? 'Adding…' : 'Upload new icon'}</span></button>
            <button type="button" className={'itile' + (!value ? ' on' : '')} onClick={() => { onChange(''); setOpen(false) }}><Icon n="close" size={22} /><span>No icon</span></button>
            {list.map((i) => <button type="button" key={i.key} className={'itile' + (i.key === value ? ' on' : '')} onClick={() => { onChange(i.key); setOpen(false) }}><Svg body={i.body} vb={i.view_box || '0 0 24 24'} mode={i.mode} sw={i.stroke_width} size={26} /><span>{humanName(i.key)}</span></button>)}
          </div>
          <p className="muted small pad">Upload an SVG file to add your own icon. It is saved in Icons and can be used everywhere.</p>
        </Sheet>) : null}
    </>
  )
}

/** SVG upload for states and market items (icon fitted to the 48 x 48 map box). */
export function SvgInput({ value, onChange, disabled }) {
  const toast = useToast(), ref = useRef(null)
  const pick = async (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return
    if (!/\.svg$/i.test(f.name) && f.type !== 'image/svg+xml') return toast.err('Please choose an SVG icon file.')
    if (f.size > 200 * 1024) return toast.err('This icon file is too big (maximum 200 KB).')
    try { onChange(fit48(parseSvg(await readFileText(f)))) } catch (x) { toast.err(x.message) }
  }
  return (
    <div className="img1">
      <span className="noimg">{value ? <Svg body={value} size={44} /> : 'No icon'}</span>
      <input ref={ref} type="file" accept=".svg,image/svg+xml" hidden onChange={pick} />
      <button type="button" className="btn sm" disabled={disabled} onClick={() => ref.current.click()}><Icon n="upload" size={15} />{value ? 'Change icon' : 'Upload icon (SVG)'}</button>
      {value ? <button type="button" className="btn sm" disabled={disabled} onClick={() => onChange('')}>Remove</button> : null}
    </div>
  )
}

/** SVG upload for a value stored inside a page's content (keeps the same shape it already has). */
export function SvgValue({ value, onChange, full }) {
  const toast = useToast(), ref = useRef(null)
  const pick = async (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return
    if (!/\.svg$/i.test(f.name) && f.type !== 'image/svg+xml') return toast.err('Please choose an SVG icon file.')
    try { const p = parseSvg(await readFileText(f)); onChange(full ? `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${p.viewBox}">${p.body}</svg>` : p.body) } catch (x) { toast.err(x.message) }
  }
  const html = DOMPurify.sanitize(value || '', { USE_PROFILES: { svg: true } })
  return (
    <div className="img1">
      <span className="noimg svgfull">{value ? (full ? <span dangerouslySetInnerHTML={{ __html: html }} /> : <Svg body={value} vb="0 0 24 24" size={36} />) : 'No icon'}</span>
      <input ref={ref} type="file" accept=".svg,image/svg+xml" hidden onChange={pick} />
      <button type="button" className="btn sm" onClick={() => ref.current.click()}><Icon n="upload" size={15} />{value ? 'Change icon' : 'Upload icon (SVG)'}</button>
    </div>
  )
}
