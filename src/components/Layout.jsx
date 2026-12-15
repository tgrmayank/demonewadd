import { useEffect, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { useAuth } from '../lib/auth'

const NAV = [
  ['Overview', [['/', '📊', 'Dashboard'], ['/orders', '📦', 'Orders'], ['/returns', '↩️', 'Returns'], ['/payments', '💳', 'Payments']]],
  ['Catalog', [['/products', '👗', 'Products'], ['/categories', '🗂️', 'Categories'], ['/coupons', '🏷️', 'Coupons']]],
  ['Website', [['/content', '🏠', 'Home & Settings'], ['/texts', '✏️', 'All Texts'], ['/pages', '📄', 'Policy Pages'], ['/icons', '🎨', 'Icons'], ['/markets', '🗺️', 'Map Markets'], ['/market-items', '📍', 'Market Items'], ['/states', '🇮🇳', 'States'], ['/pay-methods', '💰', 'Pay Methods']]],
  ['People', [['/customers', '👥', 'Customers'], ['/reviews', '⭐', 'Reviews']]],
  ['System', [['/admins', '🛡️', 'Admins'], ['/security', '🔐', 'Security'], ['/activity', '🧾', 'Activity Log']]],
]

export default function Layout({ children }) {
  const { session, signOut } = useAuth()
  const [open, setOpen] = useState(false)
  const loc = useLocation()
  useEffect(() => setOpen(false), [loc.pathname])
  return (
    <div className="shell">
      <header className="top"><button className="burger" onClick={() => setOpen(true)} aria-label="Open menu">☰</button><b>Verma Admin</b></header>
      {open ? <div className="scrim" onClick={() => setOpen(false)} /> : null}
      <aside className={'side' + (open ? ' open' : '')}>
        <div className="brand">Verma Emporium<small>Admin panel</small></div>
        <nav>{NAV.map(([g, items]) => (
          <div key={g} className="grp"><span className="gl">{g}</span>
            {items.map(([to, ic, label]) => <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => 'nl' + (isActive ? ' on' : '')}><i>{ic}</i>{label}</NavLink>)}
          </div>))}
        </nav>
        <div className="me"><span title={session.user.email}>{session.user.email}</span><button className="btn sm" onClick={signOut}>Log out</button></div>
      </aside>
      <main className="main">{children}</main>
    </div>
  )
}
