export const fmtDT = (d) => (d ? new Date(d).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' }) : '')
export const money = (n) => '₹' + Number(n || 0).toLocaleString('en-IN')
export const toLocalInput = (d) => { if (!d) return ''; const x = new Date(d); if (isNaN(x)) return ''; x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 16) }
export const waLink = (phone, text = '') => { const p = String(phone || '').replace(/\D/g, ''); return p ? `https://wa.me/${p.length === 10 ? '91' + p : p}${text ? '?text=' + encodeURIComponent(text) : ''}` : '' }
