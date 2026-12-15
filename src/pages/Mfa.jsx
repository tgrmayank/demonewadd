import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'

const Shell = ({ title, sub, children }) => { const { signOut } = useAuth(); return <div className="center"><div className="card narrow"><div className="wordmark"><span className="mark">V</span>Verma Emporium</div><h2>{title}</h2><p className="muted">{sub}</p>{children}<button className="btn sm link" onClick={signOut}>Log out</button></div></div> }

/** every login: enter the 6-digit code from the authenticator app */
export function MfaVerify() {
  const { refresh } = useAuth()
  const [code, setCode] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  const go = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true)
    const { data: f, error: e1 } = await supabase.auth.mfa.listFactors()
    const factor = f?.totp?.[0]
    if (e1 || !factor) { setBusy(false); return setErr('No authenticator found. Log out and try again.') }
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code: code.trim() })
    setBusy(false); setCode('')
    if (error) return setErr('Wrong code. Try the newest code from your app.')
    await refresh()
  }
  return (
    <Shell title="2-step verification" sub="Enter the 6-digit code from your authenticator app.">
      <form onSubmit={go}><input className="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} placeholder="123456" />
        {err ? <p className="err" role="alert">{err}</p> : null}
        <button className="btn pri block" disabled={busy || code.length !== 6}>{busy ? 'Checking…' : 'Verify'}</button></form>
    </Shell>
  )
}

/** first login: set up the authenticator app (Google Authenticator, Authy, Microsoft Authenticator …) */
export function MfaEnroll() {
  const { refresh } = useAuth()
  const [en, setEn] = useState(null), [code, setCode] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  const start = async () => {
    setErr(''); setBusy(true)
    const { data: f } = await supabase.auth.mfa.listFactors()
    for (const x of f?.all || []) if (x.status !== 'verified') await supabase.auth.mfa.unenroll({ factorId: x.id })
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Verma Admin ' + new Date().toISOString().slice(0, 10) })
    setBusy(false)
    if (error) return setErr(error.message)
    setEn(data)
  }
  const verify = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true)
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: en.id, code: code.trim() })
    setBusy(false); setCode('')
    if (error) return setErr('Wrong code. Try the newest code from your app.')
    await refresh()
  }
  return (
    <Shell title="Set up 2-step login" sub="Admin access needs an authenticator app. This is required once.">
      {!en ? <button className="btn pri block" onClick={start} disabled={busy}>{busy ? 'Please wait…' : 'Start setup'}</button> : (
        <form onSubmit={verify}>
          <ol className="steps"><li>Open Google Authenticator / Authy / Microsoft Authenticator.</li><li>Scan this QR code, or type the key.</li><li>Enter the 6-digit code shown.</li></ol>
          <img className="qr" src={en.totp.qr_code} alt="QR code for authenticator app" />
          <p className="muted small">Key: <code>{en.totp.secret}</code></p>
          <input className="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} placeholder="123456" />
          <button className="btn pri block" disabled={busy || code.length !== 6}>{busy ? 'Checking…' : 'Verify and continue'}</button>
        </form>)}
      {err ? <p className="err" role="alert">{err}</p> : null}
    </Shell>
  )
}
