import { useState } from 'react'
import { useAuth } from '../lib/auth'

export default function Login() {
  const { login } = useAuth()
  const [email, setEmail] = useState(''), [pw, setPw] = useState(''), [show, setShow] = useState(false)
  const [err, setErr] = useState(''), [busy, setBusy] = useState(false), [hp, setHp] = useState('')
  const submit = async (e) => {
    e.preventDefault(); if (busy || hp) return
    setErr(''); setBusy(true)
    try { await login(email, pw) } catch (x) { setErr(x.message); setPw('') }
    setBusy(false)
  }
  return (
    <div className="center"><form className="card narrow" onSubmit={submit} autoComplete="on">
      <div className="wordmark"><span className="mark">V</span>Verma Emporium</div><h2>Sign in</h2><p className="muted">Staff only. Login attempts are recorded.</p>
      <label className="fld"><span className="fl">Email</span><input type="email" name="email" autoComplete="username" required maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <label className="fld"><span className="fl">Password</span><div className="pwrow"><input type={show ? 'text' : 'password'} name="password" autoComplete="current-password" required maxLength={200} value={pw} onChange={(e) => setPw(e.target.value)} /><button type="button" className="btn sm" onClick={() => setShow((s) => !s)}>{show ? 'Hide' : 'Show'}</button></div></label>
      <input className="hp" tabIndex={-1} autoComplete="off" aria-hidden="true" value={hp} onChange={(e) => setHp(e.target.value)} />
      {err ? <p className="err" role="alert">{err}</p> : null}
      <button className="btn pri block" disabled={busy}>{busy ? 'Checking…' : 'Log in'}</button>
    </form></div>
  )
}
