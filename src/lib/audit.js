import { supabase } from './supabase'
/** best-effort activity log (who changed what) */
export const audit = async (action, detail = {}) => {
  try {
    const { data } = await supabase.auth.getSession()
    await supabase.from('admin_audit').insert({ admin_id: data.session?.user.id, admin_email: data.session?.user.email, action, detail })
  } catch { /* never block the admin */ }
}
