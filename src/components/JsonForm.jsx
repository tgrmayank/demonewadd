import { useEffect, useState } from 'react'
import { ImageInput } from './ImageInput'

const human = (k) => String(k).replace(/[_\-.]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase())
const IMGKEY = /(image|img|logo|favicon|photo|banner|poster|picture)/i, NOTIMG = /(alt|label|text|title|name|caption)$/i
const looksImg = (k, v) => (IMGKEY.test(k || '') && !NOTIMG.test(k || '')) || (typeof v === 'string' && /\.(png|jpe?g|webp|gif|avif)(\?|$)/i.test(v))
const blankLike = (x) => (Array.isArray(x) ? [] : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, blankLike(v)])) : typeof x === 'number' ? 0 : typeof x === 'boolean' ? false : '')
const titleOf = (it, i) => (it && typeof it === 'object' && (it.name || it.title || it.label || it.h || it.q || it.t)) || `Item ${i + 1}`

function Node({ k, v, onChange }) {
  if (Array.isArray(v)) return <Arr k={k} v={v} onChange={onChange} />
  if (v && typeof v === 'object') return <Obj k={k} v={v} onChange={onChange} />
  if (typeof v === 'boolean') return <label className="jb"><input type="checkbox" checked={v} onChange={(e) => onChange(e.target.checked)} /><span>{human(k)}</span></label>
  if (typeof v === 'number') return <label className="fld"><span className="fl">{human(k)}</span><input type="number" value={v} onChange={(e) => onChange(e.target.value === '' ? 0 : Number(e.target.value))} /></label>
  const s = v == null ? '' : String(v)
  if (looksImg(k, s)) return <div className="fld"><span className="fl">{human(k)}</span><ImageInput value={s} onChange={onChange} /></div>
  const long = s.length > 70 || s.includes('\n') || /(text|body|desc|sub|msg|message|html|svg|content|answer)$/i.test(k || '')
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
  return (
    <div className="ja"><div className="jah"><span className="fl">{human(k)}</span><span className="muted small">{v.length} item(s)</span></div>
      {v.map((x, i) => prim ? (
        <div key={i} className="jrow"><Node k={k} v={x} onChange={(val) => setAt(i, val)} /><div className="jb2"><button type="button" onClick={() => move(i, -1)}>↑</button><button type="button" onClick={() => move(i, 1)}>↓</button><button type="button" onClick={() => del(i)}>×</button></div></div>
      ) : (
        <details key={i} className="jitem"><summary>{String(titleOf(x, i)).slice(0, 60)}<span className="jb2"><button type="button" onClick={(e) => { e.preventDefault(); move(i, -1) }}>↑</button><button type="button" onClick={(e) => { e.preventDefault(); move(i, 1) }}>↓</button><button type="button" onClick={(e) => { e.preventDefault(); del(i) }}>×</button></span></summary>
          <Node k={String(i)} v={x} onChange={(val) => setAt(i, val)} /></details>))}
      <button type="button" className="btn sm" onClick={add}>+ Add</button>
    </div>
  )
}

/** Friendly form for any JSON value, with a Raw JSON tab for full control */
export function JsonEditor({ value, onChange }) {
  const [mode, setMode] = useState('form'), [raw, setRaw] = useState(''), [err, setErr] = useState('')
  useEffect(() => { if (mode === 'raw') setRaw(JSON.stringify(value, null, 2)) }, [mode]) // eslint-disable-line
  const toForm = () => { try { onChange(JSON.parse(raw)); setErr(''); setMode('form') } catch (e) { setErr('JSON error: ' + e.message) } }
  return (
    <div className="je">
      <div className="tabs"><button type="button" className={mode === 'form' ? 'on' : ''} onClick={() => (mode === 'raw' ? toForm() : null)}>Form</button><button type="button" className={mode === 'raw' ? 'on' : ''} onClick={() => setMode('raw')}>Raw JSON</button></div>
      {mode === 'form' ? <Node k="" v={value} onChange={onChange} /> : <textarea className="rawj" spellCheck={false} rows={18} value={raw} onChange={(e) => { setRaw(e.target.value); try { onChange(JSON.parse(e.target.value)); setErr('') } catch (x) { setErr('JSON error: ' + x.message) } }} />}
      {err ? <p className="err">{err}</p> : null}
    </div>
  )
}
