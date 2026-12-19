import { useEffect, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import Icon from './Icon'
import { usePerms } from '../lib/perms.jsx'

const NAV = [
  ['Overview', [['/', 'dashboard', 'Dashboard'], ['/orders', 'orders', 'Orders'], ['/returns', 'returns', 'Returns'], ['/payments', 'payments', 'Payments'], ['/shipping', 'pin', 'Shipping']]],
  ['Catalog', [['/products', 'products', 'Products'], ['/categories', 'categories', 'Categories'], ['/coupons', 'coupons', 'Coupons']]],
  ['Website', [['/content', 'content', 'Home and settings'], ['/texts', 'texts', 'All texts'], ['/pages', 'pages', 'Policy pages'], ['/icons', 'icons', 'Icons'], ['/theme', 'star', 'Theme'], ['/listings', 'pin', 'Our Achievements'], ['/markets', 'markets', 'Map markets'], ['/market-items', 'pin', 'Market items'], ['/states', 'flag', 'States'], ['/pay-methods', 'wallet', 'Payment labels']]],
  ['People', [['/customers', 'user', 'Customers'], ['/reviews', 'star', 'Reviews']]],
  ['System', [['/admins', 'shield', 'Admins'], ['/staff', 'staff', 'Staff'], ['/mail', 'mail', 'Email settings'], ['/alerts', 'mail', 'Owner alerts'], ['/security', 'lock', 'Security'], ['/activity', 'clock', 'Activity log']]],
]

export default function Layout({ children }) {
  const { session, signOut } = useAuth()
  const [open, setOpen] = useState(false)
  const loc = useLocation(), { allowed } = usePerms()
  const nav = NAV.map(([g, items]) => [g, items.filter(([to]) => allowed(to))]).filter(([, items]) => items.length)
  useEffect(() => setOpen(false), [loc.pathname])
  return (
    <div className="shell">
      <header className="top"><button className="burger" onClick={() => setOpen(true)} aria-label="Open menu"><Icon n="menu" size={22} /></button><b>Verma Emporium</b></header>
      {open ? <div className="scrim" onClick={() => setOpen(false)} /> : null}
      <aside className={'side' + (open ? ' open' : '')}>
        <div className="brand"><span className="mark">V</span><span>Verma Emporium<small>Admin</small></span></div>
        <nav>{nav.map(([g, items]) => (
          <div key={g} className="grp"><span className="gl">{g}</span>
            {items.map(([to, ic, label]) => <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => 'nl' + (isActive ? ' on' : '')}><Icon n={ic} />{label}</NavLink>)}
          </div>))}
        </nav>
        <div className="me"><span title={session.user.email}>{session.user.email}</span><button className="iconbtn" onClick={signOut} title="Log out" aria-label="Log out"><Icon n="logout" /></button></div>
      </aside>
      <main className="main">{children}</main>
    </div>
  )
}
