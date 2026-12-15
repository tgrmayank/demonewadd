import Icon from './Icon'
import { ImageInput } from './ImageInput'
import { IconPicker, SvgValue } from './Pickers'

/* Plain-language names for the short names used inside the website content */
const NAMES = {
  h: 'Heading', h1: 'Heading', h2: 'Sub heading', t: 'Title', q: 'Question', a: 'Answer', p: 'Paragraph', b: 'Text', d: 'Details', s: 'Small text',
  sub: 'Sub heading', cta: 'Button text', btn: 'Button text', href: 'Link', url: 'Link', link: 'Link', to: 'Link', wa: 'WhatsApp number', tel: 'Phone number', ph: 'Phone number',
  img: 'Image', alt: 'Image description', desc: 'Description', msg: 'Message', lbl: 'Label', k: 'Name', n: 'Name', v: 'Value',
}
const human = (k) => {
  const s = String(k)
  if (NAMES[s.toLowerCase()]) return NAMES[s.toLowerCase()]
  return s.replace(/[_\-.]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase())
}
const IMGKEY = /(image|img|logo|favicon|photo|banner|poster|picture)/i, NOTIMG = /(alt|label|text|title|name|caption)$/i
const looksImg = (k, v) => (IMGKEY.test(k || '') && !NOTIMG.test(k || '')) || (typeof v === 'string' && /\.(png|jpe?g|webp|gif|avif)(\?|$)/i.test(v))
const looksIcon = (k, v) => /icon/i.test(k || '') && !/(body|svg|path|label|text|title|alt)$/i.test(k || '') && typeof v === 'string' && v.length <= 40 && !v.includes('<') && !/^[Mm][\d\s.,-]/.test(v)
const looksSvg = (k, v) => typeof v === 'string' && (/^\s*<svg/i.test(v) || (/(svg|body)$/i.test(k || '') && v.includes('<')))
const blankLike = (x) => (Array.isArray(x) ? [] : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, blankLike(v)])) : typeof x === 'number' ? 0 : typeof x === 'boolean' ? false : '')
const titleOf = (it, i) => (it && typeof it === 'object' && (it.name || it.title || it.label || it.h || it.q || it.t)) || `Item ${i + 1}`

function Node({ k, v, onChange }) {
  if (Array.isArray(v)) return <Arr k={k} v={v} onChange={onChange} />
  if (v && typeof v === 'object') return <Obj k={k} v={v} onChange={onChange} />
  if (typeof v === 'boolean') return <label className="jb"><input type="checkbox" checked={v} onChange={(e) => onChange(e.target.checked)} /><span>{human(k)}</span></label>
  if (typeof v === 'number') return <label className="fld"><span className="fl">{human(k)}</span><input type="number" value={v} onChange={(e) => onChange(e.target.value === '' ? 0 : Number(e.target.value))} /></label>
  const s = v == null ? '' : String(v)
  if (looksSvg(k, s)) return <div className="fld"><span className="fl">{human(k)}</span><SvgValue value={s} full={/^\s*<svg/i.test(s)} onChange={onChange} /></div>
  if (looksImg(k, s)) return <div className="fld"><span className="fl">{human(k)}</span><ImageInput value={s} onChange={onChange} /></div>
  if (looksIcon(k, s)) return <div className="fld"><span className="fl">{human(k)}</span><IconPicker value={s} onChange={onChange} /></div>
  const long = s.length > 70 || s.includes('\n') || /(text|body|desc|sub|msg|message|html|content|answer)$/i.test(k || '')
  return <label className="fld"><span className="fl">{human(k)}</span>{long ? <textarea rows={Math.min(8, Math.max(3, Math.ceil(s.length / 70)))} value={s} onChange={(e) => onChange(e.target.value)} /> : <input value={s} onChange={(e) => onChange(e.target.value)} />}</label>
}

function Obj({ k, v, onChange }) {
  const set = (key, val) => onChange({ ...v, [key]: val })
  return <fieldset className="jo">{k && !/^\d+$/.test(k) ? <legend>{human(k)}</legend> : null}{Object.keys(v).map((key) => <Node key={key} k={key} v={v[key]} onChange={(val) => set(key, val)} />)}</fieldset>
}

function Arr({ k, v, onChange }) {
  const prim = v.every((x) => x === null || typeof x !== 'object')
  const setAt = (i, val) => onChange(v.map((x, j) => (j === i ? val : x)))
  const move = (i, d) => { const a = v.slice(), j = i + d; if (j < 0 || j >= a.length) return;[a[i], a[j]] = [a[j], a[i]]; onChange(a) }
  const del = (i) => onChange(v.filter((_, j) => j !== i))
  const add = () => onChange([...v, v.length ? blankLike(v[0]) : ''])
  const tools = (i, stop) => (
    <span className="jb2">
      <button type="button" title="Move up" onClick={(e) => { if (stop) e.preventDefault(); move(i, -1) }}><Icon n="chevd" size={14} /></button>
      <button type="button" title="Move down" onClick={(e) => { if (stop) e.preventDefault(); move(i, 1) }}><Icon n="chevd" size={14} /></button>
      <button type="button" title="Remove" onClick={(e) => { if (stop) e.preventDefault(); del(i) }}><Icon n="close" size={14} /></button>
    </span>
  )
  return (
    <div className="ja"><div className="jah"><span className="fl">{human(k)}</span><span className="muted small">{v.length} item{v.length === 1 ? '' : 's'}</span></div>
      {v.map((x, i) => prim ? (
        <div key={i} className="jrow"><Node k={k} v={x} onChange={(val) => setAt(i, val)} />{tools(i)}</div>
      ) : (
        <details key={i} className="jitem"><summary><span>{String(titleOf(x, i)).slice(0, 60)}</span>{tools(i, true)}</summary>
          <Node k={String(i)} v={x} onChange={(val) => setAt(i, val)} /></details>))}
      <button type="button" className="btn sm" onClick={add}><Icon n="plus" size={14} />Add item</button>
    </div>
  )
}

/** Friendly form for any saved content. `label` names a single value (like a number). */
export function JsonEditor({ value, onChange, label }) {
  const single = value === null || typeof value !== 'object'
  return <div className="je"><Node k={single ? label || '' : ''} v={value} onChange={onChange} /></div>
}
