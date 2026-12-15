/* Own icon set: 20px grid, 1.5 stroke, square caps, sharp corners. Drawn for this panel. */
const P = {
  dashboard: <><rect x="3" y="3" width="6" height="8" /><rect x="11" y="3" width="6" height="4" /><rect x="11" y="9" width="6" height="8" /><rect x="3" y="13" width="6" height="4" /></>,
  orders: <><path d="M3 6.5 10 3l7 3.5v7L10 17l-7-3.5z" /><path d="M3 6.5 10 10l7-3.5M10 10v7" /></>,
  returns: <><path d="M4 8h9a3 3 0 0 1 0 6H8" /><path d="M7 5 4 8l3 3" /></>,
  payments: <><rect x="2.5" y="4.5" width="15" height="11" /><path d="M2.5 8.5h15M5.5 12.5h3" /></>,
  products: <><path d="M3 3h6.5l7.5 7.5-6.5 6.5L3 9.5z" /><circle cx="6.5" cy="6.5" r="1" /></>,
  categories: <><path d="M10 3 17 7l-7 4-7-4z" /><path d="m3 11 7 4 7-4" /></>,
  coupons: <><path d="M3 5.5h14v3a1.5 1.5 0 0 0 0 3v3H3v-3a1.5 1.5 0 0 0 0-3z" /><path d="M12 5.5v9" strokeDasharray="1.5 1.5" /></>,
  content: <><path d="M3 9.5 10 3l7 6.5" /><path d="M5 8.5V17h10V8.5M8.5 17v-5h3v5" /></>,
  texts: <path d="M4 5V3.5h12V5M10 3.5v13M7.5 16.5h5" />,
  pages: <><path d="M5 2.5h7l3 3v12H5z" /><path d="M12 2.5v3h3M7.5 9h5M7.5 12h5" /></>,
  icons: <><circle cx="6.5" cy="13.5" r="3" /><rect x="11" y="3" width="6" height="6" /><path d="M13.5 11.5 16.5 17h-6z" /></>,
  markets: <><path d="M3 5l4-1.5 6 2 4-1.5v11l-4 1.5-6-2-4 1.5z" /><path d="M7 3.5v11M13 5.5v11" /></>,
  pin: <><path d="M10 17.5s5-4.7 5-8.5a5 5 0 0 0-10 0c0 3.8 5 8.5 5 8.5z" /><circle cx="10" cy="9" r="1.8" /></>,
  flag: <path d="M5 17V3.5M5 4h10l-2 3.5L15 11H5" />,
  wallet: <><path d="M3 6.5h13v10H3z" /><path d="M3 6.5 13 3.5v3M12.5 11.5h3" /></>,
  user: <><circle cx="10" cy="6.5" r="3" /><path d="M3.5 17c.5-3.5 3-5 6.5-5s6 1.5 6.5 5" /></>,
  star: <path d="m10 3 2.1 4.6 5 .6-3.7 3.4 1 5L10 14.2 5.6 16.6l1-5L2.9 8.2l5-.6z" />,
  shield: <><path d="M10 2.5 16.5 5v5c0 3.8-2.8 6.2-6.5 7.5C6.3 16.2 3.5 13.8 3.5 10V5z" /><path d="m7.5 10 2 2 3.5-4" /></>,
  lock: <><rect x="4.5" y="9" width="11" height="8" /><path d="M7 9V6.5a3 3 0 0 1 6 0V9" /></>,
  clock: <><circle cx="10" cy="10" r="7" /><path d="M10 5.5V10l3 2" /></>,
  logout: <path d="M8 3.5H4.5v13H8M8 10h9M14 7l3 3-3 3" />,
  menu: <path d="M3 5.5h14M3 10h14M3 14.5h14" />,
  close: <path d="M5 5l10 10M15 5 5 15" />,
}
export default function Icon({ n, size = 18 }) {
  return <svg className="ico" width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" strokeLinejoin="miter" aria-hidden="true">{P[n]}</svg>
}
