import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { fmtDT, money, waLink } from '../lib/format'
import { Empty, Modal, Page, Spinner, StatusBadge, useToast } from '../components/ui'
import { DatePicker, Select } from '../components/Pickers'

/* ---------- dates (India time) ---------- */
const ist = (d = new Date()) => new Date(d.getTime() + 330 * 60000).toISOString().slice(0, 10)
const addDays = (s, n) => { const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
const monthStart = (s) => s.slice(0, 8) + '01'
const PRESETS = [
  ['today', 'Today', () => [ist(), ist()]], ['yesterday', 'Yesterday', () => [addDays(ist(), -1), addDays(ist(), -1)]],
  ['7d', 'Last 7 days', () => [addDays(ist(), -6), ist()]], ['30d', 'Last 30 days', () => [addDays(ist(), -29), ist()]],
  ['month', 'This month', () => [monthStart(ist()), ist()]], ['lastmonth', 'Last month', () => { const e = addDays(monthStart(ist()), -1); return [monthStart(e), e] }],
  ['year', 'This year', () => [ist().slice(0, 4) + '-01-01', ist()]], ['all', 'All time', () => ['2024-01-01', ist()]],
]
const dayOf = (iso) => ist(new Date(iso))
const nice = (s) => new Date(s + 'T00:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const pct = (a, b) => (b > 0 ? ((a / b) * 100).toFixed(1) + '%' : '-')
const nameOf = (o) => (o.address && typeof o.address === 'object' && o.address.name) || ''

const TABS = [['overview', 'Overview'], ['orders', 'Orders'], ['products', 'Products'], ['categories', 'Categories'], ['customers', 'Customers'], ['profit', 'Profit'], ['payments', 'Payments']]

/* ---------- small pieces ---------- */
function Kpis({ items }) {
  return <div className="kpis">{items.map(([l, v, sub, fn]) => <button key={l} type="button" className="kpi" disabled={!fn} onClick={fn}><span>{l}</span><b>{v}</b>{sub ? <small>{sub}</small> : null}</button>)}</div>
}
function OrderList({ list, onPick }) {
  if (!list.length) return <Empty>No orders.</Empty>
  return (
    <div className="tw"><table className="tbl"><thead><tr><th>Order</th><th>Date</th><th>Customer</th><th className="num">Total</th><th>Status</th><th>Payment</th></tr></thead>
      <tbody>{list.slice(0, 300).map((o) => <tr key={o.id} onClick={() => onPick(o)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onPick(o)}><td><b>{o.id}</b></td><td>{fmtDT(o.created_at)}</td><td>{nameOf(o) || o.who}</td><td className="num">{o.total != null ? money(o.total) : '-'}</td><td><StatusBadge s={o.status} /></td><td><StatusBadge s={o.payment_status} /></td></tr>)}</tbody></table>
      {list.length > 300 ? <p className="muted small pad">Showing 300 of {list.length}. Use Orders page with dates to see all.</p> : null}</div>
  )
}
function Quick({ o, onClose }) {
  return (
    <Modal title={`Order ${o.id}`} onClose={onClose} foot={<>{waLink(o.phone) ? <a className="btn" target="_blank" rel="noopener noreferrer" href={waLink(o.phone, `Hello, about your Verma Emporium order ${o.id}.`)}>WhatsApp customer</a> : null}<span className="grow" /><Link className="btn pri" to={'/orders?q=' + encodeURIComponent(o.id)}>Open in Orders</Link></>}>
      <div className="kv"><div><span>Placed</span><b>{fmtDT(o.created_at)}</b></div><div><span>Total</span><b>{o.total != null ? money(o.total) : '-'}</b></div><div><span>Status</span><b><StatusBadge s={o.status} /></b></div><div><span>Payment</span><b><StatusBadge s={o.payment_status} /></b></div>{o.coupon_code ? <div><span>Coupon</span><b>{o.coupon_code}</b></div> : null}<div><span>Phone</span><b>{o.phone}</b></div></div>
      <h4>Items</h4><ul className="plain">{o.lines.map((i, k) => <li key={k}>{i.name}{i.size ? ` (${i.size})` : ''} x {i.qty}, {money(i.unit_price)}{o.ok ? <span className="muted"> | cost {i.cost != null ? money(i.cost * i.qty) : 'not set'}</span> : null}</li>)}</ul>
      {o.ok ? <p className="note">Revenue {money(o.rev)} | item cost {money(o.cogs)} | gateway fee {money(Math.round(o.fee))} | <b>profit {money(Math.round(o.profit))}</b></p> : null}
    </Modal>
  )
}
function Chart({ bars, onPick }) {
  const max = Math.max(1, ...bars.map((b) => b.rev)), W = 640, H = 170, bw = W / Math.max(bars.length, 1)
  if (!bars.length) return <Empty>No data.</Empty>
  return (
    <div className="chart"><svg viewBox={`0 0 ${W} ${H + 24}`} role="img" aria-label="Revenue chart" preserveAspectRatio="none">
      {[0.25, 0.5, 0.75, 1].map((f) => <line key={f} x1="0" x2={W} y1={H - H * f} y2={H - H * f} className="gl2" />)}
      {bars.map((b, i) => { const h = (b.rev / max) * H; return <g key={b.key} onClick={() => onPick(b)} className="bar1"><rect x={i * bw} y="0" width={bw} height={H} fill="transparent" /><rect x={i * bw + bw * 0.14} y={H - h} width={Math.max(2, bw * 0.72)} height={h}><title>{b.label}: {money(b.rev)} ({b.n} orders)</title></rect></g> })}
      <text x="0" y={H + 17} className="ax">{bars[0].label}</text><text x={W} y={H + 17} textAnchor="end" className="ax">{bars[bars.length - 1].label}</text>
    </svg><p className="muted small">Tap a bar to see its orders. Highest: {money(max)}</p></div>
  )
}
function Table({ head, rows, onRow, empty = 'No data.' }) {
  if (!rows.length) return <Empty>{empty}</Empty>
  return <div className="tw"><table className="tbl"><thead><tr>{head.map(([h, num]) => <th key={h} className={num ? 'num' : ''}>{h}</th>)}</tr></thead><tbody>{rows.map((r) => <tr key={r.key} onClick={() => onRow(r)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onRow(r)}>{r.cells.map((c, i) => <td key={i} className={head[i][1] ? 'num' : ''}>{c}</td>)}</tr>)}</tbody></table></div>
}

/* ---------- page ---------- */
export default function Dashboard() {
  const toast = useToast()
  const [preset, setPreset] = useState('30d'), [from, setFrom] = useState(addDays(ist(), -29)), [to, setTo] = useState(ist())
  const [tab, setTab] = useState('overview'), [raw, setRaw] = useState(null), [meta, setMeta] = useState({ products: [], cats: [], hasCost: true })
  const [feePct, setFeePct] = useState(2), [att, setAtt] = useState(null), [drill, setDrill] = useState(null), [quick, setQuick] = useState(null)
  const [fSt, setFSt] = useState(''), [fq, setFq] = useState('')

  useEffect(() => {
    supabase.rpc('ve_admin_stats').then(({ data }) => setAtt(data || null))
    ;(async () => {
      let p = await supabase.from('products').select('id,name,category_id,cost_price'), hasCost = true
      if (p.error) { hasCost = false; p = await supabase.from('products').select('id,name,category_id') }
      const c = await supabase.from('categories').select('id,name')
      setMeta({ products: p.data || [], cats: c.data || [], hasCost })
    })()
  }, [])

  useEffect(() => {
    let dead = false
    ;(async () => {
      setRaw(null)
      const a = new Date(from + 'T00:00:00+05:30').toISOString(), b = new Date(new Date(to + 'T00:00:00+05:30').getTime() + 864e5).toISOString()
      const all = []
      for (let pg = 0; pg < 10; pg++) {
        const { data, error } = await supabase.from('orders').select('id,created_at,total,subtotal,discount,status,payment_status,phone,acct_phone,coupon_code,address,order_items(product_id,name,size,qty,unit_price)').gte('created_at', a).lt('created_at', b).order('created_at', { ascending: false }).range(pg * 1000, pg * 1000 + 999)
        if (error) { toast.err(error.message); break }
        all.push(...data); if (data.length < 1000) break
      }
      if (!dead) setRaw(all)
    })()
    return () => { dead = true }
  }, [from, to]) // eslint-disable-line

  const pick = (key) => { const f = PRESETS.find((x) => x[0] === key); const [a, b] = f[2](); setPreset(key); setFrom(a); setTo(b) }

  const D = useMemo(() => {
    if (!raw) return null
    const pm = new Map(meta.products.map((p) => [p.id, p])), cm = new Map(meta.cats.map((c) => [c.id, c.name]))
    const orders = raw.map((o) => {
      const ok = o.payment_status === 'paid' && o.status !== 'cancelled'
      const factor = Number(o.subtotal) > 0 ? Number(o.total) / Number(o.subtotal) : 1
      let cogs = 0, missing = 0
      const lines = (o.order_items || []).map((i) => {
        const p = pm.get(i.product_id), cost = p && p.cost_price != null ? Number(p.cost_price) : null
        if (cost == null) missing += i.qty; else cogs += cost * i.qty
        return { ...i, cost, rev: Number(i.unit_price) * i.qty * factor, cat: (p && cm.get(p.category_id)) || 'Other' }
      })
      const rev = ok ? Number(o.total || 0) : 0, fee = (rev * feePct) / 100
      return { ...o, ok, lines, rev, cogs: ok ? cogs : 0, missing: ok ? missing : 0, fee, profit: ok ? rev - cogs - fee : 0, who: o.acct_phone || o.phone || 'unknown', day: dayOf(o.created_at) }
    })
    const good = orders.filter((o) => o.ok)
    const sum = (k) => good.reduce((a, o) => a + o[k], 0)
    const days = Math.round((new Date(to) - new Date(from)) / 864e5) + 1, monthly = days > 92
    const g = new Map()
    for (let i = 0; i < days && !monthly; i++) { const d = addDays(from, i); g.set(d, { key: d, label: nice(d), rev: 0, n: 0, list: [] }) }
    for (const o of good) { const k = monthly ? o.day.slice(0, 7) : o.day; if (!g.has(k)) g.set(k, { key: k, label: monthly ? k : nice(k), rev: 0, n: 0, list: [] }); const b = g.get(k); b.rev += o.rev; b.n++; b.list.push(o) }
    const bars = [...g.values()].sort((a, b) => (a.key < b.key ? -1 : 1))
    const prod = new Map(), cat = new Map(), cust = new Map(), stat = new Map()
    for (const o of good) for (const l of o.lines) {
      const k = l.product_id || l.name, r = prod.get(k) || { key: k, name: l.name, qty: 0, rev: 0, cost: 0, unknown: 0, list: new Set() }
      r.qty += l.qty; r.rev += l.rev; r.list.add(o); if (l.cost == null) r.unknown += l.qty; else r.cost += l.cost * l.qty; prod.set(k, r)
      const c = cat.get(l.cat) || { key: l.cat, name: l.cat, qty: 0, rev: 0, cost: 0, list: new Set() }
      c.qty += l.qty; c.rev += l.rev; c.cost += l.cost || 0; c.list.add(o); cat.set(l.cat, c)
    }
    for (const o of orders) {
      const c = cust.get(o.who) || { key: o.who, name: nameOf(o), n: 0, paid: 0, spent: 0, last: o.created_at, list: [] }
      c.n++; c.list.push(o); if (!c.name) c.name = nameOf(o); if (o.ok) { c.paid++; c.spent += o.rev } cust.set(o.who, c)
      const s = stat.get(o.status) || { key: o.status, n: 0, amt: 0, list: [] }; s.n++; s.amt += Number(o.total || 0); s.list.push(o); stat.set(o.status, s)
    }
    const unpaid = orders.filter((o) => o.status === 'payment_pending' && o.payment_status !== 'paid')
    return {
      orders, good, bars, rev: sum('rev'), cogs: sum('cogs'), fee: sum('fee'), profit: sum('profit'), missing: sum('missing'), items: good.reduce((a, o) => a + o.lines.reduce((x, l) => x + l.qty, 0), 0),
      prods: [...prod.values()].sort((a, b) => b.rev - a.rev), cats: [...cat.values()].sort((a, b) => b.rev - a.rev), custs: [...cust.values()].sort((a, b) => b.spent - a.spent || b.n - a.n), stats: [...stat.values()].sort((a, b) => b.n - a.n),
      unpaid, failed: orders.filter((o) => o.payment_status === 'failed' && o.status !== 'cancelled'), refund: orders.filter((o) => o.payment_status === 'paid' && o.status === 'cancelled'), cancelled: orders.filter((o) => o.status === 'cancelled'),
    }
  }, [raw, meta, feePct, from, to])

  const show = (title, list) => setDrill({ title, list: [...list] })
  const att4 = att ? [['Orders to pack or ship', att.to_ship, '/orders'], ['Return requests waiting', att.returns_pending, '/returns'], ['Payments needing attention', att.pay_attention, '/payments'], ['Unpaid orders (last 30 min)', att.unpaid, '/orders']] : []

  const body = () => {
    if (!D) return <Spinner />
    const aov = D.good.length ? D.rev / D.good.length : 0
    if (tab === 'overview') return (
      <>
        <Kpis items={[
          ['Revenue', money(Math.round(D.rev)), `${D.good.length} paid orders`, () => show('Paid orders', D.good)],
          ['Profit (estimate)', meta.hasCost ? money(Math.round(D.profit)) : 'Set up cost', meta.hasCost ? `${pct(D.profit, D.rev)} margin` : 'Run admin_fixes.sql', () => setTab('profit')],
          ['Orders placed', D.orders.length, `${D.unpaid.length} waiting for payment`, () => show('All orders', D.orders)],
          ['Average order', money(Math.round(aov)), `${D.items} pieces sold`],
        ]} />
        <h3 className="sec">Revenue by {D.bars.length && D.bars[0].key.length === 7 ? 'month' : 'day'}</h3>
        <Chart bars={D.bars} onPick={(b) => show(`Orders on ${b.label}`, b.list)} />
        <h3 className="sec">Orders by status</h3>
        <Table head={[['Status'], ['Orders', 1], ['Amount', 1]]} rows={D.stats.map((s) => ({ key: s.key, cells: [<StatusBadge s={s.key} />, s.n, money(Math.round(s.amt))], list: s.list, title: s.key }))} onRow={(r) => show(`Status: ${r.title.replace(/_/g, ' ')}`, r.list)} />
      </>
    )
    if (tab === 'orders') {
      const k = fq.trim().toLowerCase()
      const list = D.orders.filter((o) => (!fSt || o.status === fSt) && (!k || [o.id, o.who, nameOf(o)].some((x) => String(x).toLowerCase().includes(k))))
      return (<><div className="bar"><input className="search" placeholder="Search order or customer" value={fq} onChange={(e) => setFq(e.target.value)} /><Select value={fSt} onChange={setFSt} title="Status" options={[{ v: '', l: 'All status' }, ...D.stats.map((x) => ({ v: x.key, l: `${x.key.replace(/_/g, ' ')} (${x.n})` }))]} /><span className="muted small">{list.length} orders</span></div><OrderList list={list} onPick={setQuick} /></>)
    }
    if (tab === 'products') return (<><p className="muted">Paid orders only. Tap a product to see its orders.</p><Table head={[['Product'], ['Sold', 1], ['Revenue', 1], ['Profit', 1], ['Margin', 1]]} empty="No sales in this period." rows={D.prods.map((p) => ({ key: p.key, cells: [p.name, p.qty, money(Math.round(p.rev)), p.unknown ? 'cost not set' : money(Math.round(p.rev - p.cost)), p.unknown ? '-' : pct(p.rev - p.cost, p.rev)], list: p.list, title: p.name }))} onRow={(r) => show(r.title, r.list)} /></>)
    if (tab === 'categories') return (<><p className="muted">Paid orders only. Tap a category to see its orders.</p><Table head={[['Category'], ['Sold', 1], ['Revenue', 1], ['Share', 1]]} empty="No sales in this period." rows={D.cats.map((c) => ({ key: c.key, cells: [c.name, c.qty, money(Math.round(c.rev)), pct(c.rev, D.rev)], list: c.list, title: c.name }))} onRow={(r) => show(`Category: ${r.title}`, r.list)} /></>)
    if (tab === 'customers') return (<><p className="muted">{D.custs.length} customers in this period. Tap one to see all their orders.</p><Table head={[['Customer'], ['Phone'], ['Orders', 1], ['Paid', 1], ['Spent', 1]]} empty="No customers." rows={D.custs.map((c) => ({ key: c.key, cells: [c.name || '-', c.key, c.n, c.paid, money(Math.round(c.spent))], list: c.list, title: c.name || c.key }))} onRow={(r) => show(r.title, r.list)} /></>)
    if (tab === 'profit') {
      const dayRows = D.bars.filter((b) => b.n).map((b) => { const p = b.list.reduce((a, o) => a + o.profit, 0); return { key: b.key, cells: [b.label, b.n, money(Math.round(b.rev)), money(Math.round(p)), pct(p, b.rev)], list: b.list, title: b.label } })
      return (
        <>
          {!meta.hasCost ? <p className="notice">Cost price column is missing. Run <code>supabase/admin_fixes.sql</code> in Supabase, then enter the cost price in each product.</p> : null}
          {meta.hasCost && D.missing > 0 ? <p className="notice">{D.missing} sold pieces have no cost price, so they are counted as zero cost and profit is shown higher than real. Add cost price in Products.</p> : null}
          <Kpis items={[['Revenue', money(Math.round(D.rev))], ['Item cost', money(Math.round(D.cogs))], ['Gateway fee', money(Math.round(D.fee)), `${feePct}% of revenue`], ['Profit', money(Math.round(D.profit)), `${pct(D.profit, D.rev)} margin`]]} />
          <div className="bar"><label className="dt">Gateway fee %<input type="number" step="0.01" min="0" max="10" value={feePct} onChange={(e) => setFeePct(Math.max(0, Number(e.target.value) || 0))} /></label><span className="muted small">Razorpay usually charges about 2% plus GST. Delivery is free for customers, so courier cost is not included.</span></div>
          <Table head={[['Period'], ['Orders', 1], ['Revenue', 1], ['Profit', 1], ['Margin', 1]]} rows={dayRows} empty="No paid orders." onRow={(r) => show(r.title, r.list)} />
        </>
      )
    }
    if (tab === 'payments') return (
      <>
        <Kpis items={[['Collected', money(Math.round(D.rev)), `${D.good.length} orders`, () => show('Paid orders', D.good)], ['Waiting for payment', D.unpaid.length, money(D.unpaid.reduce((a, o) => a + Number(o.total || 0), 0)), () => show('Waiting for payment', D.unpaid)], ['Failed attempts', D.failed.length, 'not cancelled yet', () => show('Failed payments', D.failed)], ['Paid then cancelled', D.refund.length, 'check refund', () => show('Paid but cancelled', D.refund)]]} />
        <p className="muted pad0">Orders that are not paid within 30 minutes are cancelled automatically. For paid and cancelled orders, refund the customer from the Razorpay dashboard. <Link to="/payments">Open payment details</Link></p>
      </>
    )
  }

  return (
    <Page title="Dashboard" sub={`${nice(from)} to ${nice(to)}. Tap any figure, bar or row to see the orders behind it.`}>
      {att && att4.some((x) => x[1] > 0) ? <div className="todo"><b>Needs attention</b>{att4.filter((x) => x[1] > 0).map(([l, n, to2]) => <Link key={l} to={to2}>{l}: <b>{n}</b></Link>)}</div> : null}
      <div className="range">
        <div className="chips">{PRESETS.map(([k, l]) => <button key={k} type="button" className={preset === k ? 'on' : ''} onClick={() => pick(k)}>{l}</button>)}</div>
        <div className="dates"><div className="dt"><span>From</span><DatePicker value={from} max={to} onChange={(v) => { if (v) { setPreset(''); setFrom(v) } }} /></div><div className="dt"><span>To</span><DatePicker value={to} min={from} onChange={(v) => { if (v) { setPreset(''); setTo(v) } }} /></div></div>
      </div>
      <div className="tabsbar" role="tablist">{TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}</div>
      <div className="tabbody">{body()}</div>
      {drill ? <Modal wide title={drill.title} onClose={() => setDrill(null)}><OrderList list={drill.list} onPick={setQuick} /></Modal> : null}
      {quick ? <Quick o={quick} onClose={() => setQuick(null)} /> : null}
    </Page>
  )
}
