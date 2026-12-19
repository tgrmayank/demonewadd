import { useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useToast } from './ui'

export const MAX_VIDEO = 50 * 1024 * 1024 // 50 MB (the storage limit)
const OK = /^video\/(mp4|webm|quicktime)$/i, EXT = /\.(mp4|webm|mov|m4v)$/i

/* Upload one video file to storage and return its public link. Throws a plain-language error. */
export async function uploadVideo(file, bucket, folder) {
  if (!(OK.test(file.type) || (!file.type && EXT.test(file.name)))) throw new Error('Please choose an MP4, WebM or MOV video.')
  if (file.size > MAX_VIDEO) throw new Error(`This video is ${(file.size / 1048576).toFixed(0)} MB. Please keep it under 50 MB (shorten it or compress it, MP4 works best).`)
  const ext = (file.name.match(/\.([a-z0-9]+)$/i) || [, 'mp4'])[1].toLowerCase()
  const base = String(file.name).replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'video'
  const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${base}.${ext}`
  const { error } = await supabase.storage.from(bucket).upload(path, file, { contentType: file.type || 'video/mp4', cacheControl: '31536000', upsert: false })
  if (error) throw new Error(error.message)
  return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl
}

/* One video: choose -> upload -> preview with play controls. */
export function VideoInput({ value, onChange, bucket = 'product-images', folder = 'videos', disabled }) {
  const ref = useRef(null), toast = useToast(), [busy, setBusy] = useState(false)
  const pick = async (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return
    setBusy(true)
    try { onChange(await uploadVideo(f, bucket, folder)) } catch (err) { toast.err(err.message || 'Upload did not finish, please try again.') } finally { setBusy(false) }
  }
  return (
    <div className="vid1">
      {value ? <video src={value} controls muted playsInline preload="metadata" /> : <span className="noimg vnone">No video</span>}
      <div className="vact">
        <input ref={ref} type="file" accept="video/mp4,video/webm,video/quicktime" hidden onChange={pick} />
        <button type="button" className="btn sm" disabled={busy || disabled} onClick={() => ref.current.click()}>{busy ? 'Uploading… please wait' : value ? 'Change video' : 'Upload video'}</button>
        {value ? <button type="button" className="btn sm" disabled={busy || disabled} onClick={() => onChange('')}>Remove</button> : null}
        <small className="muted">MP4 / WebM / MOV, up to 50 MB. It plays muted inside the product photos.</small>
      </div>
    </div>
  )
}
