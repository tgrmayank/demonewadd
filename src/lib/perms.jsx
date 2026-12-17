import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { supabase } from './supabase'
import { useAuth } from './auth'
import { ALWAYS, OWNER_ONLY, permOfPath } from './perms'

const Ctx = createContext({ loading: true, isStaff: false, staff: null, allowed: () => true })
export const usePerms = () => useContext(Ctx)

/* No staff row = the owner admin (full access). A staff row = only the pages ticked for that person. */
export function PermsProvider({ children }) {
  const { session, isAdmin } = useAuth()
  const [st, setSt] = useState({ loading: true, staff: null })
  useEffect(() => {
    if (!session || !isAdmin) return setSt({ loading: false, staff: null })
    let live = true
    supabase.from('staff_profiles').select('*').eq('user_id', session.user.id).maybeSingle().then(({ data }) => { if (live) setSt({ loading: false, staff: data || null }) })
    return () => { live = false }
  }, [session, isAdmin])
  const value = useMemo(() => {
    const staff = st.staff
    const allowed = (path) => {
      const k = permOfPath(path)
      if (!staff) return true
      if (ALWAYS.includes(k)) return true
      if (OWNER_ONLY.includes(k)) return false
      return (staff.permissions || []).includes(k)
    }
    return { loading: st.loading, isStaff: !!staff, staff, allowed }
  }, [st])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
