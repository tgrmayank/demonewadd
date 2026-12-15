import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { audit } from '../lib/audit'
import { fmtDT } from '../lib/format'
import { JsonEditor } from '../components/JsonForm'
import { Empty, Modal, Page, Spinner, useToast } from '../components/ui'

const INFO = {
  brand: 'Name and logo', announce: 'Top announcement bar', nav: 'Menu', contact: 'Phone, WhatsApp, address', 'contact.page': 'Contact page', about: 'About page', social: 'Social links',
  'home.hero': 'Home: big banner', 'home.banner': 'Home: offer banner', 'home.sections': 'Home: section titles', 'home.why': 'Home: why choose us', 'home.map': 'Home: India map', 'home.new_arrivals': 'Home: new arrivals', 'home.all_collection': 'Home: all collection',
  'footer.icons': 'Footer icons', 'product.accordions': 'Product page info boxes', seo: 'Search engine title and description', 'cookie.en': 'Cookie text (English)', 'cookie.hi': 'Cookie text (Hindi)',
  'payment.upi': 'Old UPI settings (not used now)', 'pin.prefix2': 'Pincode > state (2 digits)', 'pin.prefix3': 'Pincode > state (3 digits)', 'returns.window_hours': 'Return window in hours',
}

export default function Content() {
  const toast = useToast()
  const [rows, setRows] = useState(null), [cur, setCur] = useState(null), [val, setVal] = useState(null), [busy, setBusy] = useState(false), [q, setQ] = useState('')
  const load = async () => { const { data, error } = await supabase.from('site_content').select('*').order('key'); if (error) toast.err(error.message); setRows(data || []) }
  useEffect(() => { load() }, []) // eslint-disable-line
  const open = (r) => { setCur(r); setVal(r.value) }
  const save = async () => {
    setBusy(true); const { error } = await supabase.from('site_content').update({ value: val, updated_at: new Date().toISOString() }).eq('key', cur.key); setBusy(false)
    if (error) return toast.err(error.message)
    audit('update', { table: 'site_content', key: cur.key }); toast.ok('Saved. The website shows it on next refresh.'); setCur(null); load()
  }
  const list = (rows || []).filter((r) => !q || (r.key + ' ' + (INFO[r.key] || '')).toLowerCase().includes(q.toLowerCase()))
  return (
    <Page title="Home & Settings" sub="Banners, menu, contact, social links, SEO and every section of the website.">
      <div className="bar"><input className="search" placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      {!rows ? <Spinner /> : !list.length ? <Empty /> : <div className="tw"><table className="tbl"><thead><tr><th>Section</th><th>Key</th><th>Last changed</th></tr></thead><tbody>{list.map((r) => <tr key={r.key} onClick={() => open(r)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && open(r)}><td><b>{INFO[r.key] || r.key}</b></td><td><code>{r.key}</code></td><td>{fmtDT(r.updated_at)}</td></tr>)}</tbody></table></div>}
      {cur ? <Modal wide title={INFO[cur.key] || cur.key} onClose={() => setCur(null)} foot={<><span className="grow" /><button className="btn" onClick={() => setCur(null)}>Close</button><button className="btn pri" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save'}</button></>}>
        <JsonEditor value={val} onChange={setVal} /></Modal> : null}
    </Page>
  )
}
