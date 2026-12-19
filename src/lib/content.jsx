import { createContext, useContext, useEffect, useMemo, useRef, useState, useCallback } from 'react'
import { supabase } from './supabase'
import DEF from '../data/defaults.json'
import ICONS from '../data/icons.json'
import { fill } from './format'

const Ctx = createContext(null)
export const useSite = () => useContext(Ctx)

const byKey = (rows, f = (r) => r.value) => Object.fromEntries((rows || []).map((r) => [r.key, f(r)]))
const ok = (r) => (r && !r.error && Array.isArray(r.data) ? r.data : null)

/* ---------- API cache ----------
   Public catalogue data (products, categories, texts, icons...) is kept in the visitor's browser.
   - Cache younger than TTL  -> no API call at all, the page paints instantly from the cache.
   - Cache older than TTL    -> page paints instantly from the cache, fresh data is fetched quietly in the background
                                and the screen only re-renders if something really changed.
   - No cache (first visit)  -> the products/categories load first (phase 1), the rest (phase 2) follows. */
const CACHE_KEY = 've-api-v1', TTL = 5 * 60 * 1000
const readCache = () => {
  try {
    const s = localStorage.getItem(CACHE_KEY) || sessionStorage.getItem(CACHE_KEY)
    const o = s && JSON.parse(s)
    return o && o.d && typeof o.d === 'object' ? o : null
  } catch { return null }
}
const writeCache = (o) => {
  let s; try { s = JSON.stringify(o) } catch { return }
  try { localStorage.setItem(CACHE_KEY, s) } catch { try { sessionStorage.setItem(CACHE_KEY, s) } catch { /* storage full or blocked – site still works */ } }
}

const ORD = (x) => x.order('sort_order')
const TABLES = {
  content: ['site_content'], texts: ['site_texts'], icons: ['site_icons'], cats: ['categories', ORD], pages: ['pages', ORD],
  coupons: ['coupons'], pay: ['payment_methods', ORD], states: ['states', ORD], markets: ['markets', ORD], mitems: ['market_items', ORD],
  prods: ['products', (x) => x.order('sort_order').order('created_at', { ascending: false })], rat: ['product_ratings'],
}
const PHASES = [
  ['prods', 'cats', 'content', 'texts', 'icons', 'rat'], // what the first screen needs
  ['pages', 'coupons', 'pay', 'states', 'markets', 'mitems'],
]
const fetchKeys = async (keys) => {
  const res = await Promise.all(keys.map((k) => {
    const [t, f = (x) => x] = TABLES[k]
    return f(supabase.from(t).select('*')).then((r) => ok(r), () => null)
  }))
  return Object.fromEntries(keys.map((k, i) => [k, res[i]]))
}

/* raw rows -> the shapes the site uses (same rules as before) */
function build(r) {
  const d = {}
  if (r.content) d.content = byKey(r.content)
  if (r.texts) d.texts = byKey(r.texts)
  if (r.icons) d.icons = byKey(r.icons, (x) => ({ mode: x.mode, vb: x.view_box, sw: x.stroke_width, body: x.body }))
  if (r.cats?.length) d.categories = r.cats
  if (r.pages?.length) d.pages = r.pages
  if (r.coupons) d.coupons = r.coupons
  if (r.pay?.length) d.pay = r.pay
  if (r.states?.length) d.states = r.states
  if (r.markets?.length) d.markets = r.markets.map((m) => ({ ...m, items: (r.mitems || []).filter((i) => i.market_id === m.id) }))
  return {
    d, products: r.prods || [],
    ratings: Object.fromEntries((r.rat || []).map((x) => [x.product_id, { avg: +x.avg_rating, cnt: x.review_count }])),
  }
}

export function SiteProvider({ children }) {
  const [boot] = useState(() => { if (!supabase) return null; const c = readCache(); return c ? { raw: c.d, t: c.t || 0, ...build(c.d) } : null })
  const [db, setDb] = useState(boot ? boot.d : {})
  const [products, setProducts] = useState(boot ? boot.products : [])
  const [ratings, setRatings] = useState(boot ? boot.ratings : {})
  const [ready, setReady] = useState(!supabase || !!boot)
  const [settled, setSettled] = useState(!supabase || !!boot) // every table has been loaded (or came from the cache)
  const raw = useRef(boot ? boot.raw : {})
  const busy = useRef(null)

  const apply = (r) => { const b = build(r); setDb(b.d); setProducts(b.products); setRatings(b.ratings) }

  const load = useCallback((force) => {
    if (!supabase) return Promise.resolve()
    if (busy.current) return busy.current
    const c = readCache()
    if (!force && c && c.t && Date.now() - c.t < TTL) { setReady(true); setSettled(true); return Promise.resolve() } // fresh cache: no API call
    const run = (async () => {
      try {
        for (const keys of PHASES) {
          const got = await fetchKeys(keys)
          const next = { ...raw.current }
          keys.forEach((k) => { if (got[k]) next[k] = got[k] }) // a table that failed keeps its previous (cached) rows
          const changed = JSON.stringify(next) !== JSON.stringify(raw.current)
          raw.current = next
          if (changed) apply(next)
          setReady(true)
          if (keys !== PHASES[PHASES.length - 1]) writeCache({ t: 0, d: next }) // t:0 = show instantly next time, but still refresh
        }
        writeCache({ t: Date.now(), d: raw.current })
      } finally { setReady(true); setSettled(true); busy.current = null }
    })()
    busy.current = run
    return run
  }, [])
  useEffect(() => { load() }, [load])
  const reload = useCallback(() => load(true), [load])

  /* Live switches (Coming soon page, India map). They never come from the 5-minute cache: they are read straight from the database
     on every visit, again every 4 seconds, whenever the tab comes back, and instantly through realtime when it is enabled. */
  const [live, setLive] = useState({}), [flagsReady, setFlagsReady] = useState(!supabase)
  useEffect(() => {
    if (!supabase) return
    let dead = false
    const KEYS = ['site.coming_soon', 'home.map_visible']
    const pull = async () => {
      try {
        const { data, error } = await supabase.from('site_content').select('key,value').in('key', KEYS)
        if (dead || error || !data) return
        const next = Object.fromEntries(data.map((r) => [r.key, r.value]))
        setLive((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next))
      } catch { /* offline: keep the last value */ } finally { if (!dead) setFlagsReady(true) }
    }
    pull()
    const first = setTimeout(() => !dead && setFlagsReady(true), 1500) // never keep the visitor waiting if the database is slow
    const iv = setInterval(() => { if (!document.hidden) pull() }, 4000)
    const vis = () => { if (!document.hidden) pull() }
    document.addEventListener('visibilitychange', vis); window.addEventListener('focus', vis)
    let ch
    try { ch = supabase.channel('ve-flags').on('postgres_changes', { event: '*', schema: 'public', table: 'site_content' }, (m) => { if (KEYS.includes(m.new && m.new.key)) pull() }).subscribe() } catch { /* realtime not enabled: polling still works */ }
    return () => { dead = true; clearTimeout(first); clearInterval(iv); document.removeEventListener('visibilitychange', vis); window.removeEventListener('focus', vis); try { ch && supabase.removeChannel(ch) } catch { /* */ } }
  }, [])
  /* tiny query (stock + manual sold-out only) so product / cart / payment pages always show the latest stock without a full reload */
  const refreshStock = useCallback(async () => {
    if (!supabase) return
    try {
      const { data, error } = await supabase.from('products').select('id,stock,out_of_stock')
      if (error || !data) return
      const m = Object.fromEntries(data.map((r) => [r.id, r]))
      setProducts((ps) => (ps.some((p) => m[p.id] && (m[p.id].stock !== p.stock || m[p.id].out_of_stock !== p.out_of_stock)) ? ps.map((p) => (m[p.id] ? { ...p, stock: m[p.id].stock, out_of_stock: m[p.id].out_of_stock } : p)) : ps))
    } catch { /* offline: keep what we have */ }
  }, [])

  const value = useMemo(() => {
    const content = { ...DEF.content, ...(db.content || {}), ...live }
    const texts = db.texts || {}
    const icons = { ...ICONS, ...(db.icons || {}) }
    const categories = (db.categories || DEF.categories).filter((c) => c.active !== false).map((c) => ({ ...c, sizes: c.sizes || [] }))
    const pages = db.pages || DEF.pages
    const coupons = (db.coupons || []).filter((c) => c.active !== false)
    const pay = db.pay || DEF.paymentMethods
    const states = db.states || DEF.states
    const markets = db.markets || DEF.markets
    const c = (k, d) => (content[k] !== undefined ? content[k] : d)
    const t = (k, fb, vars) => fill(texts[k] != null ? texts[k] : fb, vars)
    const catBySlug = Object.fromEntries(categories.map((x) => [x.slug, x]))
    const catById = Object.fromEntries(categories.map((x) => [x.id, x]))
    // normalised products (same shape the original site used)
    const P = products.filter((p) => p.active !== false).map((p) => {
      const cat = catById[p.category_id] || null
      const sizes = p.sizes != null ? p.sizes : cat?.sizes || []
      const left = p.stock == null ? null : Math.max(0, Number(p.stock) || 0) // null = stock is not counted (unlimited)
      return {
        ...p, left, soldOut: !!p.out_of_stock || left === 0, cat, sizes, sizeLabel: cat?.size_label || 'Size', imgs: p.images || [],
        priceLabel: p.price_label || (p.price != null ? '₹' + Number(p.price).toLocaleString('en-IN') : cat?.price_label || ''),
        catSlugs: [cat?.slug, ...(p.extra_category_ids || []).map((i) => catById[i]?.slug)].filter(Boolean),
      }
    })
    const byId = Object.fromEntries(P.map((p) => [p.id, p]))
    const bySlug = Object.fromEntries(P.map((p) => [p.slug, p]))
    return { content, c, t, icons, categories, pages, coupons, pay, states, markets, P, byId, bySlug, catBySlug, catById, ratings, ready, settled, reload, refreshStock, flagsReady }
  }, [db, products, ratings, ready, settled, reload, refreshStock, live, flagsReady])

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
