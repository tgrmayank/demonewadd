import DOMPurify from 'dompurify'

const BLACK = /(fill|stroke)="(#000000|#000|black|rgb\(0,\s*0,\s*0\))"/gi
const num = (s) => { const n = parseFloat(s); return Number.isFinite(n) ? n : null }

/** Reads an uploaded .svg file's text and returns { body, viewBox, mode } ready to save. */
export function parseSvg(text) {
  const doc = new DOMParser().parseFromString(String(text || ''), 'image/svg+xml')
  const root = doc.documentElement
  if (!root || root.nodeName.toLowerCase() !== 'svg' || doc.querySelector('parsererror')) throw new Error('This is not a valid SVG file.')
  if (doc.querySelector('style')) throw new Error('This icon uses embedded styles. Export it again as a plain SVG (inline attributes) and upload it.')
  root.querySelectorAll('script,title,desc,metadata,foreignObject').forEach((n) => n.remove())
  let vb = (root.getAttribute('viewBox') || '').trim().replace(/,/g, ' ').split(/\s+/).map(Number)
  if (vb.length !== 4 || vb.some((n) => !Number.isFinite(n)) || vb[2] <= 0 || vb[3] <= 0) {
    const w = num(root.getAttribute('width')), h = num(root.getAttribute('height'))
    vb = w && h ? [0, 0, w, h] : [0, 0, 24, 24]
  }
  let inner = Array.from(root.childNodes).map((n) => new XMLSerializer().serializeToString(n)).join('').replace(/ xmlns="http:\/\/www\.w3\.org\/2000\/svg"/g, '').replace(BLACK, '$1="currentColor"')
  inner = DOMPurify.sanitize(inner, { USE_PROFILES: { svg: true } })
  if (!inner.trim()) throw new Error('This SVG file is empty.')
  const rf = root.getAttribute('fill'), rs = root.getAttribute('stroke')
  const strokeMode = (rs && rs !== 'none') || rf === 'none' || (/stroke=/.test(inner) && !/fill=/.test(inner.replace(/fill="none"/g, '')))
  const a = []
  if (strokeMode) {
    a.push('fill="none"', 'stroke="currentColor"')
    const sw = root.getAttribute('stroke-width'); if (sw) a.push(`stroke-width="${sw}"`)
    const lc = root.getAttribute('stroke-linecap'); if (lc) a.push(`stroke-linecap="${lc}"`)
    const lj = root.getAttribute('stroke-linejoin'); if (lj) a.push(`stroke-linejoin="${lj}"`)
  } else a.push('fill="currentColor"', 'stroke="none"')
  return { body: `<g ${a.join(' ')}>${inner}</g>`, viewBox: vb.join(' '), mode: strokeMode ? 'stroke' : 'fill' }
}

/** Fits an icon into the 48 x 48 box used by states and market items. */
export function fit48(parsed) {
  const [mx, my, w, h] = parsed.viewBox.split(' ').map(Number), k = 48 / Math.max(w, h)
  const tx = (48 - w * k) / 2 - mx * k, ty = (48 - h * k) / 2 - my * k, sw = parsed.mode === 'stroke' ? ` stroke-width="${(2 / k).toFixed(3)}"` : ''
  return `<g transform="translate(${tx.toFixed(3)} ${ty.toFixed(3)}) scale(${k.toFixed(4)})"${sw}>${parsed.body}</g>`
}

export const readFileText = (file) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(new Error('Could not read the file.')); r.readAsText(file) })
export const slugify = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60)
export const nameOfFile = (n) => slugify(String(n || '').replace(/\.[^.]+$/, '')) || 'icon-' + Math.random().toString(36).slice(2, 6)
export const humanName = (k) => String(k || '').replace(/[_\-.]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').trim().replace(/^./, (c) => c.toUpperCase())
