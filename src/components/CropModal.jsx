import { useEffect, useMemo, useRef, useState } from 'react'
import { Modal, useToast } from './ui'
import { cropToWebp, loadPref, savePref } from '../lib/imageTools'

const SHAPES = [['Free', null], ['1:1', 1], ['4:3', 4 / 3], ['3:4', 3 / 4], ['16:9', 16 / 9], ['9:16', 9 / 16], ['3:2', 3 / 2], ['Full', 'full']]
const WIDTHS = [['Small 600', 600], ['Medium 1000', 1000], ['Large 1600', 1600], ['Max 2400', 2400]]
const clamp = (v, a, b) => Math.min(Math.max(v, a), b)

/* Crop window. file = chosen picture. aspect = suggested shape for this place (number, or null for free).
   onDone(blob) gets the finished small WebP. Nothing here can throw to the page. */
export default function CropModal({ file, aspect = null, prefKey = 'default', label = '', onCancel, onDone }) {
  const toast = useToast()
  const pref = useMemo(() => loadPref(prefKey), [prefKey])
  const [url, setUrl] = useState('')
  const [dim, setDim] = useState(null)                          // natural size of the picture
  const [asp, setAsp] = useState(aspect != null ? aspect : (pref.asp === undefined ? null : pref.asp))
  const [crop, setCrop] = useState(null)
  const [outW, setOutW] = useState(pref.outW || 1000)
  const [busy, setBusy] = useState(false), [bad, setBad] = useState('')
  const [boxW, setBoxW] = useState(320)
  const imgRef = useRef(null), stage = useRef(null), drag = useRef(null)

  useEffect(() => { const u = URL.createObjectURL(file); setUrl(u); return () => URL.revokeObjectURL(u) }, [file])   // made inside the effect so React dev double-run cannot kill the link
  useEffect(() => {
    const m = () => setBoxW(Math.max(200, Math.min(760, (stage.current?.parentElement?.clientWidth || 320) - 4)))
    m(); window.addEventListener('resize', m); return () => window.removeEventListener('resize', m)
  }, [])

  const fit = (W, H, a) => {                                  // biggest centred box of shape a
    if (!a) return { x: 0, y: 0, w: W, h: H }
    const w = W / H > a ? H * a : W, h = W / H > a ? H : W / a
    return { x: (W - w) / 2, y: (H - h) / 2, w, h }
  }
  const loaded = () => {
    const im = imgRef.current, W = im.naturalWidth, H = im.naturalHeight
    if (!W || !H) return setBad('This picture could not be opened. Try a JPG, PNG or WebP photo.')
    setDim({ W, H }); setCrop(fit(W, H, asp === 'full' ? W / H : asp))
  }
  const pickShape = (a) => {
    setAsp(a); if (!dim) return
    setCrop(fit(dim.W, dim.H, a === 'full' ? dim.W / dim.H : a))
  }

  const scale = dim ? Math.min(boxW / dim.W, (window.innerHeight * 0.5) / dim.H) : 1
  const A = asp === 'full' ? (dim ? dim.W / dim.H : null) : asp
  const MIN = dim ? Math.min(24, dim.W / 2, dim.H / 2) : 24

  const bind = (mode) => ({
    onPointerDown: (e) => { e.preventDefault(); e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); drag.current = { mode, sx: e.clientX, sy: e.clientY, c: { ...crop } } },
    onPointerUp: () => { drag.current = null }, onPointerCancel: () => { drag.current = null },
    onPointerMove: (e) => {
      const d = drag.current; if (!d || !dim) return
      const dx = (e.clientX - d.sx) / scale, dy = (e.clientY - d.sy) / scale, c = d.c
      if (d.mode === 'move') return setCrop({ ...c, x: clamp(c.x + dx, 0, dim.W - c.w), y: clamp(c.y + dy, 0, dim.H - c.h) })
      const dirX = d.mode.includes('e') ? 1 : -1, dirY = d.mode.includes('s') ? 1 : -1
      const ox = dirX > 0 ? c.x : c.x + c.w, oy = dirY > 0 ? c.y : c.y + c.h              // the corner that stays still
      const px = (dirX > 0 ? c.x + c.w : c.x) + dx, py = (dirY > 0 ? c.y + c.h : c.y) + dy
      const maxW = dirX > 0 ? dim.W - ox : ox, maxH = dirY > 0 ? dim.H - oy : oy
      let w = Math.max(MIN, (px - ox) * dirX), h = Math.max(MIN, (py - oy) * dirY)
      if (A) { w = Math.max(MIN, Math.min(w, maxW, maxH * A)); h = w / A } else { w = Math.min(w, maxW); h = Math.min(h, maxH) }
      setCrop({ x: dirX > 0 ? ox : ox - w, y: dirY > 0 ? oy : oy - h, w, h })
    },
  })

  const outPx = crop ? Math.min(outW, Math.round(crop.w)) : 0
  const go = async () => {
    if (!crop || busy) return
    setBusy(true)
    try {
      const blob = await cropToWebp(imgRef.current, crop, outPx)
      savePref(prefKey, { asp, outW })
      onDone(blob)
    } catch (e) { toast.err(e.message || 'Could not prepare this image.'); setBusy(false) }
  }

  const hs = 26, dot = { position: 'absolute', width: hs, height: hs, touchAction: 'none' }
  const corner = (m, st) => <div key={m} {...bind(m)} style={{ ...dot, ...st, cursor: m === 'nw' || m === 'se' ? 'nwse-resize' : 'nesw-resize' }}><i style={{ position: 'absolute', inset: 6, background: '#fff', border: '2px solid #1f4e8c', borderRadius: 3 }} /></div>

  return (
    <Modal wide title={'Crop image' + (label ? ' - ' + label : '')} onClose={() => !busy && onCancel()}
      foot={<><span className="grow" /><button className="btn" disabled={busy} onClick={onCancel}>Cancel</button><button className="btn pri" disabled={busy || !crop} onClick={go}>{busy ? 'Please wait…' : 'Crop and upload'}</button></>}>
      {bad ? <p className="err">{bad}</p> : <>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
          {SHAPES.map(([l, a]) => <button key={l} type="button" className={'btn sm' + (asp === a ? ' pri' : '')} onClick={() => pickShape(a)}>{l}</button>)}
        </div>
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <div ref={stage} style={{ position: 'relative', width: dim ? dim.W * scale : boxW, height: dim ? dim.H * scale : 120, overflow: 'hidden', background: '#111', touchAction: 'none', userSelect: 'none', borderRadius: 6 }}>
            {url ? <img ref={imgRef} src={url} alt="" onLoad={loaded} onError={() => setBad('This picture could not be opened. Try a JPG, PNG or WebP photo.')} draggable={false}
              style={{ width: dim ? dim.W * scale : 'auto', height: dim ? dim.H * scale : 'auto', maxWidth: 'none', display: 'block', pointerEvents: 'none' }} /> : null}
            {crop ? (
              <div {...bind('move')} style={{ position: 'absolute', left: crop.x * scale, top: crop.y * scale, width: crop.w * scale, height: crop.h * scale, border: '2px solid #fff', boxShadow: '0 0 0 9999px rgba(0,0,0,.55)', cursor: 'move', touchAction: 'none', boxSizing: 'border-box' }}>
                {corner('nw', { left: -hs / 2, top: -hs / 2 })}{corner('ne', { right: -hs / 2, top: -hs / 2 })}{corner('sw', { left: -hs / 2, bottom: -hs / 2 })}{corner('se', { right: -hs / 2, bottom: -hs / 2 })}
              </div>) : null}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginTop: 12 }}>
          <span className="muted small">Size:</span>
          {WIDTHS.map(([l, w]) => <button key={w} type="button" className={'btn sm' + (outW === w ? ' pri' : '')} onClick={() => setOutW(w)}>{l}</button>)}
        </div>
        <p className="muted small">{crop ? `Final picture: ${outPx} × ${Math.round(outPx * crop.h / crop.w)} px, saved as a small WebP.` : 'Opening…'} Drag the box to move it, drag a corner to resize.</p>
      </>}
    </Modal>
  )
}
