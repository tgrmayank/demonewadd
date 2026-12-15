import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from './supabase'

const Ctx = createContext(null)
export const useAuth = () => useContext(Ctx)
const IDLE_MS = 15 * 60 * 1000 // auto logout after 15 minutes of no activity

export function AuthProvider({ children }) {
  const [st, setSt] = useState({ loading: true, session: null, isAdmin: false, level: null, next: null })
  const last = useRef(Date.now())

  const refresh = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession()
    if (!session) return setSt({ loading: false, session: null, isAdmin: false, level: null, next: null })
    const [adm, aal] = await Promise.all([
      supabase.from('admin_users').select('user_id').eq('user_id', session.user.id).maybeSingle(),
      supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
    ])
    setSt({ loading: false, session, isAdmin: !!adm.data, level: aal.data?.currentLevel || null, next: aal.data?.nextLevel || null })
  }, [])

  useEffect(() => {
    refresh()
    const { data: sub } = supabase.auth.onAuthStateChange(() => setTimeout(refresh, 0))
    return () => sub.subscription.unsubscribe()
  }, [refresh])

  const signOut = useCallback(async () => { await supabase.auth.signOut(); await refresh() }, [refresh])

  useEffect(() => {
    if (!st.session) return
    const bump = () => { last.current = Date.now() }
    const ev = ['mousemove', 'keydown', 'click', 'touchstart', 'scroll']
    ev.forEach((e) => window.addEventListener(e, bump, { passive: true }))
    const id = setInterval(() => { if (Date.now() - last.current > IDLE_MS) signOut() }, 30000)
    return () => { ev.forEach((e) => window.removeEventListener(e, bump)); clearInterval(id) }
  }, [st.session, signOut])

  const login = async (email, password) => {
    const r = await fetch('/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password }) })
    const d = await r.json().catch(() => ({}))
    if (!r.ok) throw new Error(d.error || 'Login failed.')
    const { error } = await supabase.auth.setSession({ access_token: d.access_token, refresh_token: d.refresh_token })
    if (error) throw error
    last.current = Date.now()
    await refresh()
  }
  const value = useMemo(() => ({ ...st, refresh, login, signOut }), [st, refresh, signOut]) // eslint-disable-line
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
