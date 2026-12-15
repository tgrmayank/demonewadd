import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { fmtDT, money } from '../lib/format'
import { Page, Spinner, StatusBadge, useToast } from '../components/ui'

const Card = ({ label, value, to, warn }) => { const b = <div className={'stat' + (warn ? ' warn' : '')}><span>{label}</span><b>{value}</b></div>; return to ? <Link to={to}>{b}</Link> : b }
export default function Dashboard() {
  const toast = useToast()
  const [s, setS] = useState(null), [recent, setRecent] = useState([])
  useEffect(() => {
    supabase.rpc('ve_admin_stats').then(({ data, error }) => { if (error) toast.err(error.message); else setS(data) })
    supabase.from('orders').select('id,created_at,total,status,payment_status,phone').order('created_at', { ascending: false }).limit(8).then(({ data }) => setRecent(data || []))
  }, []) // eslint-disable-line
  if (!s) return <Page title="Dashboard"><Spinner /></Page>
  return (
    <Page title="Dashboard" sub="Paid orders only are counted in revenue.">
      <div className="stats">
        <Card label="Revenue today" value={money(s.rev_today)} /><Card label="Last 7 days" value={money(s.rev_7d)} /><Card label="Last 30 days" value={money(s.rev_30d)} /><Card label="All time" value={money(s.rev_all)} />
      </div>
      <h3 className="sec">Needs your attention</h3>
      <div className="stats">
        <Card label="Orders to pack / ship" value={s.to_ship} to="/orders" warn={s.to_ship > 0} /><Card label="Return requests waiting" value={s.returns_pending} to="/returns" warn={s.returns_pending > 0} />
        <Card label="Payments needing attention" value={s.pay_attention} to="/payments" warn={s.pay_attention > 0} /><Card label="Unpaid orders (30 min)" value={s.unpaid} to="/orders" />
      </div>
      <h3 className="sec">Shop</h3>
      <div className="stats"><Card label="Total orders" value={s.orders} /><Card label="Paid orders" value={s.paid} /><Card label="Products" value={s.products} to="/products" /><Card label="Customers" value={s.customers} to="/customers" /></div>
      <h3 className="sec">Latest orders</h3>
      <div className="tw"><table className="tbl static"><tbody>{recent.map((o) => <tr key={o.id}><td><b>{o.id}</b></td><td>{fmtDT(o.created_at)}</td><td>{o.total != null ? money(o.total) : '–'}</td><td><StatusBadge s={o.status} /></td><td><StatusBadge s={o.payment_status} /></td></tr>)}</tbody></table></div>
    </Page>
  )
}
