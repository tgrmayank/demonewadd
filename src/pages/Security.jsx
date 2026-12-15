import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { audit } from '../lib/audit'
import { useAuth } from '../lib/auth'
import { Page, useToast } from '../components/ui'

export default function Security() {
  const toast = useToast(), { session, signOut } = useAuth()
  const [pw, setPw] = useState(''), [pw2, setPw2] = useState(''), [busy, setBusy] = useState(false)
  const change = async (e) => {
    e.preventDefault()
    if (pw.length < 12) return toast.err('Use at least 12 characters.')
    if (!/[a-z]/.test(pw) || !/[A-Z]/.test(pw) || !/\d/.test(pw)) return toast.err('Use capital letters, small letters and numbers.')
    if (pw !== pw2) return toast.err('Passwords do not match.')
    setBusy(true); const { error } = await supabase.auth.updateUser({ password: pw }); setBusy(false)
    if (error) return toast.err(error.message)
    audit('password_change'); toast.ok('Password changed.'); setPw(''); setPw2('')
  }
  return (
    <Page title="Security" sub="Your own login protection.">
      <div className="card wide"><h3>Account</h3><p>Logged in as <b>{session.user.email}</b></p><p className="muted">2-step login is OFF, so use a long, unique password. You are logged out automatically after 15 minutes without activity, or when the tab is closed.</p><button className="btn" onClick={signOut}>Log out now</button></div>
      <form className="card wide" onSubmit={change}><h3>Change password</h3>
        <label className="fld"><span className="fl">New password</span><input type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></label>
        <label className="fld"><span className="fl">Repeat new password</span><input type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} /></label>
        <button className="btn pri" disabled={busy}>{busy ? 'Saving…' : 'Change password'}</button></form>
    </Page>
  )
}
