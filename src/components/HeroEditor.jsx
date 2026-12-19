import { useRef, useState } from 'react'
import Icon from './Icon'
import { ImageInput, useCropUpload } from './ImageInput'
import { VideoInput, uploadVideo } from './VideoInput'
import { useToast } from './ui'

const EFFECTS = [
  ['fade', 'Fade', 'Pictures melt into each other. Calm and classic.'],
  ['slide', 'Slide', 'Pictures glide in from the side.'],
  ['zoom', 'Slow zoom', 'Soft fade with a slow zoom on each picture.'],
  ['reveal', 'Wipe', 'The next picture is revealed with a sweeping wipe.'],
]
const RATIO = 1672 / 941

/* Home page big banner: any number of pictures, ONE video, animation style, speed. Used for site_content -> home.hero. */
export default function HeroEditor({ value, onChange }) {
  const toast = useToast(), fileRef = useRef(null), vidRef = useRef(null), [busyV, setBusyV] = useState(false)
  const v = value && typeof value === 'object' ? value : {}
  const slides = Array.isArray(v.slides) && v.slides.length ? v.slides : v.image ? [{ type: 'image', image: v.image, alt: v.alt || '', link: v.link || '' }] : []
  const cur = useRef(slides); cur.current = slides
  const hasVideo = slides.some((s) => s.type === 'video')

  const emit = (next, extra = {}) => {
    cur.current = next
    const firstImg = next.find((s) => s.type !== 'video' && s.image)
    onChange({ ...v, ...extra, slides: next, image: firstImg ? firstImg.image : '', alt: v.alt || (firstImg && firstImg.alt) || '', link: v.link || (firstImg && firstImg.link) || '' })
  }
  const patch = (i, o) => emit(cur.current.map((s, j) => (j === i ? { ...s, ...o } : s)))
  const move = (i, d) => { const a = cur.current.slice(), j = i + d; if (j < 0 || j >= a.length) return;[a[i], a[j]] = [a[j], a[i]]; emit(a) }
  const del = (i) => emit(cur.current.filter((_, j) => j !== i))
  const up = useCropUpload({ bucket: 'site-images', folder: 'hero', aspect: RATIO, onUrl: (u) => emit([...cur.current, { type: 'image', image: u, alt: '', link: '' }]) })
  const addPics = (e) => { const f = [...e.target.files]; e.target.value = ''; if (f.length) up.start(f) }
  const addVideo = async (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return
    if (cur.current.some((s) => s.type === 'video')) return toast.err('Only one video can be added to the banner.')
    setBusyV(true)
    try { const u = await uploadVideo(f, 'site-images', 'hero'); emit([...cur.current, { type: 'video', video: u, poster: '', alt: '', link: '' }]) } catch (err) { toast.err(err.message || 'Upload did not finish, please try again.') } finally { setBusyV(false) }
  }
  const eff = EFFECTS.some((x) => x[0] === v.effect) ? v.effect : 'fade'
  const set = (o) => onChange({ ...v, slides, ...o })

  return (
    <div className="he">
      <div className="fld"><span className="fl">Slides ({slides.length})</span>
        <small className="muted">Add as many pictures as you like and one video. They show in this order. Tap a picture on the website to open its link.</small></div>
      {!slides.length ? <div className="he-empty">No slides yet. Add pictures or a video below.</div> : null}
      <div className="he-list">
        {slides.map((s, i) => (
          <div key={i} className={'he-s' + (s.enabled === false ? ' off' : '')}>
            <div className="he-m">
              {s.type === 'video' ? <video src={s.video} muted playsInline preload="metadata" poster={s.poster || undefined} /> : <img src={s.image} alt="" />}
              <em>{s.type === 'video' ? 'Video' : `Picture ${slides.slice(0, i + 1).filter((x) => x.type !== 'video').length}`}</em>
            </div>
            <div className="he-f">
              <label className="fld"><span className="fl">Link when tapped (optional)</span><input value={s.link || ''} placeholder="/shop/sarees  or  https://…" onChange={(e) => patch(i, { link: e.target.value })} /></label>
              <label className="fld"><span className="fl">Short description (for Google and screen readers)</span><input value={s.alt || ''} onChange={(e) => patch(i, { alt: e.target.value })} /></label>
              {s.type === 'video' ? <div className="fld"><span className="fl">Cover picture while the video loads (optional)</span><ImageInput value={s.poster || ''} onChange={(u) => patch(i, { poster: u })} bucket="site-images" folder="hero" aspect={RATIO} /></div> : null}
              <label className="jb"><input type="checkbox" checked={s.enabled !== false} onChange={(e) => patch(i, { enabled: e.target.checked })} /><span>Show this slide</span></label>
            </div>
            <div className="he-t">
              <button type="button" title="Move up" onClick={() => move(i, -1)} disabled={i === 0}><Icon n="chevd" size={14} /></button>
              <button type="button" title="Move down" onClick={() => move(i, 1)} disabled={i === slides.length - 1}><Icon n="chevd" size={14} /></button>
              <button type="button" title="Remove" onClick={() => del(i)}><Icon n="close" size={14} /></button>
            </div>
          </div>
        ))}
      </div>
      <div className="he-add">
        <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={addPics} />
        <input ref={vidRef} type="file" accept="video/mp4,video/webm,video/quicktime" hidden onChange={addVideo} />
        <button type="button" className="btn sm" disabled={up.busy} onClick={() => fileRef.current.click()}><Icon n="plus" size={14} />{up.busy ? 'Uploading…' : 'Add pictures'}</button>
        <button type="button" className="btn sm" disabled={busyV || hasVideo} onClick={() => vidRef.current.click()}><Icon n="plus" size={14} />{busyV ? 'Uploading video…' : hasVideo ? 'Video added (1 allowed)' : 'Add video'}</button>
        <small className="muted">Best picture shape: wide (16:9). Video: MP4 up to 50 MB, plays without sound, then the next slide shows.</small>
      </div>
      {up.modal}

      <div className="fld"><span className="fl">Animation</span>
        <div className="he-fx" role="radiogroup">{EFFECTS.map(([k, name, d]) => (
          <button type="button" key={k} role="radio" aria-checked={eff === k} className={eff === k ? 'on' : ''} onClick={() => set({ effect: k })}>
            <i className={'fxp fx-' + k} aria-hidden="true"><b /><b /></i><span>{name}</span><small>{d}</small></button>))}</div></div>
      <div className="fgrid">
        <label className="fld"><span className="fl">Seconds each picture stays</span><input type="number" min="2" max="20" step="1" value={v.interval ?? 5} onChange={(e) => set({ interval: Math.min(20, Math.max(2, Number(e.target.value) || 5)) })} /><small className="muted">Between 2 and 20. The video plays fully before moving on.</small></label>
        <div className="fld"><label className="jb"><input type="checkbox" checked={v.autoplay !== false} onChange={(e) => set({ autoplay: e.target.checked })} /><span>Change slides automatically</span></label>
          <label className="jb"><input type="checkbox" checked={v.arrows !== false} onChange={(e) => set({ arrows: e.target.checked })} /><span>Show arrows (computer)</span></label>
          <label className="jb"><input type="checkbox" checked={v.dots !== false} onChange={(e) => set({ dots: e.target.checked })} /><span>Show dots</span></label></div>
      </div>
    </div>
  )
}
