import { useRef, useState } from 'react'
import { useToast } from './ui'
import CropModal from './CropModal'
import { MAX_INPUT, isPicture, uploadBlob } from '../lib/imageTools'

/* Choose picture -> crop window -> shrunk + converted to WebP -> uploaded. All automatic. */
export function useCropUpload({ bucket, folder, aspect, onUrl }) {
  const toast = useToast(), [queue, setQueue] = useState([]), [busy, setBusy] = useState(false)
  const start = (files) => {
    const ok = []
    for (const f of files) {
      if (!isPicture(f)) { toast.err(`${f.name}: please choose a JPG, PNG, WebP or GIF picture.`); continue }
      if (f.size > MAX_INPUT) { toast.err(`${f.name} is too big (over 40 MB).`); continue }
      ok.push(f)
    }
    if (ok.length) setQueue(ok)
  }
  const next = () => setQueue((q) => q.slice(1))
  const done = async (blob) => {
    const f = queue[0]; next(); setBusy(true)
    try { onUrl(await uploadBlob(blob, bucket, folder, f.name)) }
    catch (e) { toast.err('Upload did not finish, please try again. ' + (e.message || '')) }
    finally { setBusy(false) }
  }
  const modal = queue.length ? <CropModal key={queue[0].name + queue.length} file={queue[0]} aspect={aspect} prefKey={folder} label={queue.length > 1 ? `photo 1 of ${queue.length}` : ''} onCancel={next} onDone={done} /> : null
  return { start, modal, busy }
}

export function ImageInput({ value, onChange, bucket = 'site-images', folder = 'admin', aspect = null }) {
  const ref = useRef(null)
  const up = useCropUpload({ bucket, folder, aspect, onUrl: onChange })
  const pick = (e) => { const f = [...e.target.files]; e.target.value = ''; if (f.length) up.start(f.slice(0, 1)) }
  return (
    <div className="img1">
      {value ? <img src={value} alt="" /> : <span className="noimg">No image</span>}
      <input ref={ref} type="file" accept="image/*" hidden onChange={pick} />
      <button type="button" className="btn sm" disabled={up.busy} onClick={() => ref.current.click()}>{up.busy ? 'Uploading…' : value ? 'Change image' : 'Upload image'}</button>
      {value ? <button type="button" className="btn sm" onClick={() => onChange('')}>Remove</button> : null}
      {up.modal}
    </div>
  )
}

export function ImagesInput({ value = [], onChange, bucket = 'product-images', folder = 'products', aspect = null }) {
  const ref = useRef(null), list = Array.isArray(value) ? value : [], cur = useRef(list)
  cur.current = list
  const up = useCropUpload({ bucket, folder, aspect, onUrl: (u) => { const n = [...cur.current, u]; cur.current = n; onChange(n) } })
  const add = (e) => { const f = [...e.target.files]; e.target.value = ''; if (f.length) up.start(f) }
  const move = (i, d) => { const a = list.slice(), j = i + d; if (j < 0 || j >= a.length) return;[a[i], a[j]] = [a[j], a[i]]; onChange(a) }
  return (
    <div>
      <div className="imgs">{list.map((u, i) => (
        <div key={u + i} className="im"><img src={u} alt="" />{i === 0 ? <em>Main</em> : null}
          <div className="ima"><button type="button" onClick={() => move(i, -1)} aria-label="Move left">‹</button><button type="button" onClick={() => move(i, 1)} aria-label="Move right">›</button><button type="button" onClick={() => onChange(list.filter((_, j) => j !== i))} aria-label="Remove">×</button></div></div>))}
      </div>
      <input ref={ref} type="file" accept="image/*" multiple hidden onChange={add} />
      <button type="button" className="btn sm" disabled={up.busy} onClick={() => ref.current.click()}>{up.busy ? 'Uploading…' : '+ Add photos'}</button>
      <small className="muted"> First photo is the main photo. Each photo opens a crop window, then is shrunk and saved as WebP.</small>
      {up.modal}
    </div>
  )
}
