/* Picture helpers used by the crop window and the image upload boxes. */
import { supabase } from './supabase'

export const MAX_INPUT = 40 * 1024 * 1024   // biggest picture we accept (40 MB)

const EXT = /\.(jpe?g|png|webp|gif|avif|bmp)$/i
export const isPicture = (f) => !!f && ((f.type && /^image\/(jpe?g|png|webp|gif|avif|bmp)$/i.test(f.type)) || (!f.type && EXT.test(f.name || '')))

/* remembers the last shape / size chosen for each place (never throws) */
export const loadPref = (key) => {
  try { return JSON.parse(localStorage.getItem('crop:' + key) || '{}') || {} } catch { return {} }
}
export const savePref = (key, v) => {
  try { localStorage.setItem('crop:' + key, JSON.stringify(v)) } catch { /* private mode: ignore */ }
}

const toBlob = (canvas, type, q) => new Promise((res) => canvas.toBlob(res, type, q))

/* cut `crop` ({x,y,w,h} in picture pixels) out of the <img>, scale to outW wide, return a small WebP */
export async function cropToWebp(img, crop, outW) {
  const w = Math.max(1, Math.round(outW || crop.w)), h = Math.max(1, Math.round(w * crop.h / crop.w))
  const c = document.createElement('canvas'); c.width = w; c.height = h
  const ctx = c.getContext('2d')
  if (!ctx) throw new Error('This browser cannot prepare images.')
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img, crop.x, crop.y, crop.w, crop.h, 0, 0, w, h)
  let b = await toBlob(c, 'image/webp', 0.82)
  if (!b || b.type !== 'image/webp') b = await toBlob(c, 'image/jpeg', 0.85)   // very old browsers
  if (!b) throw new Error('Could not prepare this image. Try another photo.')
  return b
}

/* upload to Supabase storage, return the public link */
export async function uploadBlob(blob, bucket, folder, name = 'photo') {
  const ext = blob.type === 'image/jpeg' ? 'jpg' : 'webp'
  const base = String(name).replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'photo'
  const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${base}.${ext}`
  const { error } = await supabase.storage.from(bucket).upload(path, blob, { contentType: blob.type, cacheControl: '31536000', upsert: false })
  if (error) throw new Error(error.message)
  return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl
}
