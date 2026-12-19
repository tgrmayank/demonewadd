/* Staff permissions: one key per page. Used by the staff screen, the menu and the server. */
export const PERM_GROUPS = [
  ['Overview', [['dashboard', 'Dashboard'], ['orders', 'Orders'], ['returns', 'Returns'], ['payments', 'Payments'], ['shipping', 'Shipping']]],
  ['Catalog', [['products', 'Products'], ['categories', 'Categories'], ['coupons', 'Coupons']]],
  ['Website', [['content', 'Home and settings'], ['texts', 'All texts'], ['pages', 'Policy pages'], ['icons', 'Icons'], ['theme', 'Theme'], ['listings', 'Our Achievements'], ['markets', 'Map markets'], ['market-items', 'Market items'], ['states', 'States'], ['pay-methods', 'Payment labels']]],
  ['People', [['customers', 'Customers'], ['reviews', 'Reviews']]],
  ['System', [['activity', 'Activity log']]],
]
export const ALL_PERMS = PERM_GROUPS.flatMap(([, items]) => items.map(([k]) => k))
/* Pages only the owner admin can open (staff never can). */
export const OWNER_ONLY = ['admins', 'staff', 'mail', 'alerts']
/* Pages every logged-in person can open. */
export const ALWAYS = ['security']
export const permOfPath = (p) => { const s = String(p || '/').split('/')[1] || ''; return s === '' ? 'dashboard' : s }
