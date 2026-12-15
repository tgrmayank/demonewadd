import { useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useToast } from './ui'

const OK = /^image\/(jpeg|png|webp|gif)$/
export async function uploadImage(file, bucket, folder, toast) {
  if (!OK.test(file.type)) { toast.err('Only JPG, PNG, WebP or GIF images.'); return null }
  if (file.size > 5 * 1024 * 1024) { toast.err('Image is larger than 5 MB.'); return null }
  const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${file.name.replace(/[^\w.\-]+/g, '_')}`
  const { error } = await supabase.storage.from(bucket).upload(path, file, { contentType: file.type, cacheControl: '31536000' })
  if (error) { toast.err(error.message); return null }
  return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl
}

export function ImageInput({ value, onChange, bucket = 'site-images', folder = 'admin' }) {
  const toast = useToast(), ref = useRef(null), [busy, setBusy] = useState(false)
  const pick = async (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return
    setBusy(true); const u = await uploadImage(f, bucket, folder, toast); setBusy(false); if (u) onChange(u)
  }
  return (
    <div className="img1">
      {value ? <img src={value} alt="" /> : <span className="noimg">No image</span>}
      <input ref={ref} type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden onChange={pick} />
      <button type="button" className="btn sm" disabled={busy} onClick={() => ref.current.click()}>{busy ? 'Uploading…' : value ? 'Change image' : 'Upload image'}</button>
      {value ? <button type="button" className="btn sm" onClick={() => onChange('')}>Remove</button> : null}
    </div>
  )
}

export function ImagesInput({ value = [], onChange, bucket = 'product-images', folder = 'products' }) {
  const toast = useToast(), ref = useRef(null), [busy, setBusy] = useState(false)
  const list = Array.isArray(value) ? value : []
  const add = async (e) => {
    const files = [...e.target.files]; e.target.value = ''; if (!files.length) return
    setBusy(true); const out = []
    for (const f of files) { const u = await uploadImage(f, bucket, folder, toast); if (u) out.push(u) }
    setBusy(false); if (out.length) onChange([...list, ...out])
  }
  const move = (i, d) => { const a = list.slice(), j = i + d; if (j < 0 || j >= a.length) return;[a[i], a[j]] = [a[j], a[i]]; onChange(a) }
  return (
    <div>
      <div className="imgs">{list.map((u, i) => (
        <div key={u + i} className="im"><img src={u} alt="" />{i === 0 ? <em>Main</em> : null}
          <div className="ima"><button type="button" onClick={() => move(i, -1)} aria-label="Move left">‹</button><button type="button" onClick={() => move(i, 1)} aria-label="Move right">›</button><button type="button" onClick={() => onChange(list.filter((_, j) => j !== i))} aria-label="Remove">×</button></div></div>))}
      </div>
      <input ref={ref} type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple hidden onChange={add} />
      <button type="button" className="btn sm" disabled={busy} onClick={() => ref.current.click()}>{busy ? 'Uploading…' : '+ Add photos'}</button>
      <small className="muted"> First photo is the main photo. Max 5 MB each.</small>
    </div>
  )
}
