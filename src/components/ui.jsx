import Icon from './Icon'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'

const T = createContext(null), C = createContext(null)
export const useToast = () => useContext(T)
/** Own confirm dialog: const ok = await useConfirm()({ title, text, ok: 'Delete', danger: true }) */
export const useConfirm = () => useContext(C)
export function ToastProvider({ children }) {
  const [list, setList] = useState([]), [ask, setAsk] = useState(null), done = useRef(null)
  const push = useCallback((msg, kind) => { const id = Math.random(); setList((l) => [...l, { id, msg, kind }]); setTimeout(() => setList((l) => l.filter((x) => x.id !== id)), 5000) }, [])
  const api = useMemo(() => ({ ok: (m) => push(m, 'ok'), err: (m) => push(String(m && m.message ? m.message : m), 'err') }), [push])
  const confirm = useCallback((o) => new Promise((res) => { done.current = res; setAsk(o) }), [])
  const close = (v) => { setAsk(null); if (done.current) done.current(v); done.current = null }
  useEffect(() => {
    if (!ask) return
    const k = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(false) } }
    window.addEventListener('keydown', k, true); return () => window.removeEventListener('keydown', k, true)
  }, [ask]) // eslint-disable-line
  return (
    <T.Provider value={api}><C.Provider value={confirm}>{children}
      <div className="toasts" role="status">{list.map((x) => <div key={x.id} className={'toast ' + x.kind}>{x.msg}</div>)}</div>
      {ask ? <div className="sback cf" onMouseDown={(e) => e.target === e.currentTarget && close(false)}><div className="sheet cfm" role="alertdialog" aria-modal="true"><span className="grab" aria-hidden="true" /><h3>{ask.title || 'Are you sure?'}</h3>{ask.text ? <p className="muted">{ask.text}</p> : null}<div className="shf"><span className="grow" /><button type="button" className="btn" onClick={() => close(false)}>{ask.cancel || 'Cancel'}</button><button type="button" autoFocus className={'btn ' + (ask.danger ? 'dangerfill' : 'pri')} onClick={() => close(true)}>{ask.ok || 'Yes, continue'}</button></div></div></div> : null}
    </C.Provider></T.Provider>
  )
}

export function Modal({ title, onClose, children, wide, foot }) {
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', k); document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', k); document.body.style.overflow = '' }
  }, [onClose])
  return (
    <div className="mback" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={'modal' + (wide ? ' wide' : '')} role="dialog" aria-modal="true" aria-label={title}>
        <div className="mh"><h3>{title}</h3><button type="button" className="x" onClick={onClose} aria-label="Close"><Icon n="close" size={18} /></button></div>
        <div className="mb">{children}</div>
        {foot ? <div className="mf">{foot}</div> : null}
      </div>
    </div>
  )
}

export const Page = ({ title, sub, actions, children }) => (
  <section className="page"><header className="ph"><div><h1>{title}</h1>{sub ? <p className="muted">{sub}</p> : null}</div><div className="pa">{actions}</div></header>{children}</section>
)
export const Spinner = () => <p className="loading" role="status">Loading</p>
export const Empty = ({ children = 'Nothing here yet.' }) => <div className="empty">{children}</div>
export const Badge = ({ kind = 'gray', children }) => <span className={'badge ' + kind}><i />{children}</span>
export const Field = ({ label, hint, children }) => <label className="fld"><span className="fl">{label}</span>{children}{hint ? <small className="muted">{hint}</small> : null}</label>

const ST = { payment_pending: 'amber', placed: 'amber', confirmed: 'blue', packed: 'blue', shipped: 'violet', out_for_delivery: 'violet', delivered: 'green', cancelled: 'red', paid: 'green', failed: 'red', submitted: 'amber', pending: 'amber', approved: 'blue', rejected: 'red', processing: 'violet', completed: 'green' }
export const StatusBadge = ({ s }) => <Badge kind={ST[s] || 'gray'}>{String(s || '-').replace(/_/g, ' ')}</Badge>
