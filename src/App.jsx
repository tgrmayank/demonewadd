import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './lib/auth'
import { Spinner } from './components/ui'
import Layout from './components/Layout'
import Login from './pages/Login'
import { MfaEnroll, MfaVerify } from './pages/Mfa'
import Dashboard from './pages/Dashboard'
import Orders from './pages/Orders'
import Returns from './pages/Returns'
import Shipping from './pages/Shipping'
import Payments from './pages/Payments'
import Content from './pages/Content'
import Texts from './pages/Texts'
import Admins from './pages/Admins'
import Security from './pages/Security'
import Activity from './pages/Activity'
import Icons from './pages/Icons'
import { Products, Categories, Coupons, PagesCms, Markets, MarketItems, States, Customers, Reviews, PayMethods } from './pages/Tables'

// 2-step (QR) login is OFF. To turn it ON again set VITE_REQUIRE_MFA=true in Vercel and run the "ON" SQL.
const NEED_MFA = import.meta.env.VITE_REQUIRE_MFA === 'true'

export default function App() {
  const { loading, session, isAdmin, level, next, signOut } = useAuth()
  if (loading) return <div className="center"><Spinner /></div>
  if (!session) return <Login />
  if (!isAdmin) return <div className="center"><div className="card narrow"><h2>No access</h2><p className="muted">This account is not an admin.</p><button className="btn" onClick={signOut}>Log out</button></div></div>
  if (NEED_MFA && level !== 'aal2') return next === 'aal2' ? <MfaVerify /> : <MfaEnroll />
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/orders" element={<Orders />} />
        <Route path="/returns" element={<Returns />} />
        <Route path="/shipping" element={<Shipping />} />
        <Route path="/payments" element={<Payments />} />
        <Route path="/products" element={<Products />} />
        <Route path="/categories" element={<Categories />} />
        <Route path="/coupons" element={<Coupons />} />
        <Route path="/content" element={<Content />} />
        <Route path="/texts" element={<Texts />} />
        <Route path="/pages" element={<PagesCms />} />
        <Route path="/icons" element={<Icons />} />
        <Route path="/markets" element={<Markets />} />
        <Route path="/market-items" element={<MarketItems />} />
        <Route path="/states" element={<States />} />
        <Route path="/pay-methods" element={<PayMethods />} />
        <Route path="/customers" element={<Customers />} />
        <Route path="/reviews" element={<Reviews />} />
        <Route path="/admins" element={<Admins />} />
        <Route path="/security" element={<Security />} />
        <Route path="/activity" element={<Activity />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  )
}
