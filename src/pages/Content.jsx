import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { audit } from '../lib/audit'
import { fmtDT } from '../lib/format'
import { humanName } from '../lib/svg'
import Icon from '../components/Icon'
import { JsonEditor } from '../components/JsonForm'
import { Empty, Modal, Page, Spinner, useToast } from '../components/ui'
import SiteSwitches from '../components/SiteSwitches'
import HeroEditor from '../components/HeroEditor'

/* What each section is called and what it changes. Technical names are never shown. */
const INFO = {
  brand: ['Shop name and logo', 'Name and logo shown at the top and in the footer', 'Shop details'],
  announce: ['Top announcement bar', 'The thin message strip at the very top of every page', 'Shop details'],
  contact: ['Phone, WhatsApp and address', 'Contact details used across the website', 'Shop details'],
  'contact.page': ['Contact page', 'Text and details on the Contact page', 'Shop details'],
  about: ['About page', 'Your story on the About page', 'Shop details'],
  social: ['Social media links', 'Instagram, Facebook, YouTube and other links', 'Shop details'],
  nav: ['Menu', 'Links in the main menu', 'Menu and footer'],
  'footer.icons': ['Footer icons', 'Small icons and badges in the footer', 'Menu and footer'],
  'home.hero': ['Big banner', 'Pictures and one video at the top of the home page, with slide animations', 'Home page'],
  'home.listings': ['Our Achievements', 'Section name, text and on/off for the "Our Achievements" block (add the places in Website > Our Achievements)', 'Home page'],
  'home.banner': ['Offer banner', 'The offer strip on the home page', 'Home page'],
  'home.sections': ['Section headings', 'Headings of each block on the home page', 'Home page'],
  'home.why': ['Why choose us', 'The reasons to buy from you', 'Home page'],
  'home.map': ['India map', 'The map of markets and states', 'Home page'],
  'home.new_arrivals': ['New arrivals', 'Heading and text of the new arrivals block', 'Home page'],
  'home.all_collection': ['All collection', 'Heading and text of the all collection block', 'Home page'],
  'product.accordions': ['Product page info boxes', 'Fabric, care, delivery and other boxes on every product', 'Product page'],
  seo: ['Google title and description', 'What people see for your website on Google', 'Other'],
  'cookie.en': ['Cookie message (English)', 'The cookie notice for English visitors', 'Other'],
  'cookie.hi': ['Cookie message (Hindi)', 'The cookie notice for Hindi visitors', 'Other'],
  'returns.window_hours': ['Return time limit', 'How many hours a customer has to request a return', 'Other'],
}
/* Technical settings that only a developer should touch: never listed here. */
const HIDDEN = new Set(['payment.upi', 'pin.prefix2', 'pin.prefix3', 'home.map_visible', 'site.coming_soon', 'theme.christmas']) // the last two have their own switches
const ORDER = ['Shop details', 'Home page', 'Menu and footer', 'Product page', 'Other']
const info = (k) => INFO[k] || [humanName(k), '', 'Other']

export default function Content() {
  const toast = useToast()
  const [rows, setRows] = useState(null), [cur, setCur] = useState(null), [val, setVal] = useState(null), [busy, setBusy] = useState(false), [q, setQ] = useState('')
  const load = async () => { const { data, error } = await supabase.from('site_content').select('*').order('key'); if (error) toast.err(error.message); setRows((data || []).filter((r) => !HIDDEN.has(r.key))) }
  useEffect(() => { load() }, []) // eslint-disable-line
  const open = (r) => { setCur(r); setVal(r.value) }
  const save = async () => {
    setBusy(true); const { error } = await supabase.from('site_content').update({ value: val, updated_at: new Date().toISOString() }).eq('key', cur.key); setBusy(false)
    if (error) return toast.err(error.message)
    audit('update', { table: 'site_content', key: cur.key }); toast.ok('Saved. The website shows it on next refresh.'); setCur(null); load()
  }
  const list = (rows || []).filter((r) => { const [t, d] = info(r.key); return !q || (t + ' ' + d).toLowerCase().includes(q.toLowerCase()) })
  const groups = ORDER.map((g) => [g, list.filter((r) => info(r.key)[2] === g)]).filter((x) => x[1].length)
  return (
    <Page title="Home & Settings" sub="Banners, menu, contact details and every section of the website. Tap a section to change it.">
      <SiteSwitches />
      <div className="bar"><div className="searchbox"><Icon n="search" size={16} /><input className="search" placeholder="Search a section…" value={q} onChange={(e) => setQ(e.target.value)} /></div></div>
      {!rows ? <Spinner /> : !list.length ? <Empty /> : groups.map(([g, items]) => (
        <div key={g} className="cgroup"><h4>{g}</h4>
          <div className="clist">{items.map((r) => { const [t, d] = info(r.key); return (
            <button type="button" key={r.key} className="crow" onClick={() => open(r)}><span className="ct"><b>{t}</b>{d ? <small>{d}</small> : null}</span><span className="cm">{r.updated_at ? <small>Changed {fmtDT(r.updated_at)}</small> : null}<Icon n="chevr" size={16} /></span></button>) })}</div>
        </div>))}
      {cur ? <Modal wide title={info(cur.key)[0]} onClose={() => setCur(null)} foot={<><span className="grow" /><button className="btn" onClick={() => setCur(null)}>Close</button><button className="btn pri" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save'}</button></>}>
        {cur.key === 'home.hero' ? <HeroEditor value={val} onChange={setVal} /> : <JsonEditor value={val} onChange={setVal} label={info(cur.key)[0]} />}</Modal> : null}
    </Page>
  )
}
