import Crud, { Svg } from '../components/Crud'
import { Badge } from '../components/ui'

const T = (key, label, o = {}) => ({ key, label, type: 'text', ...o })
const N = (key, label, o = {}) => ({ key, label, type: 'number', ...o })
const B = (key, label, o = {}) => ({ key, label, type: 'bool', ...o })
const CAT = { table: 'categories', value: 'id', label: 'name' }

/* stock column in the products list */
const stockBadge = (r) => {
  if (r.out_of_stock) return <Badge kind="red">Sold out (manual)</Badge>
  if (r.stock == null) return <Badge>Not counted</Badge>
  if (r.stock <= 0) return <Badge kind="red">Sold out</Badge>
  return <Badge kind={r.stock <= 5 ? 'amber' : 'green'}>{r.stock} left</Badge>
}

export const Products = () => <Crud table="products" pk="id" title="Products" sub="Photos, price, stock, sizes, featured and new arrival." bucket="product-images" order={[['sort_order'], ['created_at', false]]} searchKeys={['name', 'slug', 'tag', 'badge']} fields={[
  T('name', 'Name', { req: true, list: true }),
  { key: 'images', label: 'Photos', type: 'images', list: true },
  { key: 'video_url', label: 'Video (optional)', type: 'video', nullable: true, list: true, hint: 'Shown after the photos on the product page only. It does not appear on the home page or in the product lists.' },
  N('price', 'Price (₹)', { list: true, hint: 'Customer pays this. Used for the Razorpay amount.' }),
  N('cost_price', 'Cost price (₹)', { hint: 'What you pay for one piece. Only you see it. Used for profit.' }),
  { key: 'category_id', label: 'Category', type: 'select', optionsFrom: CAT, req: true, list: true },
  { key: 'extra_category_ids', label: 'Also show in', type: 'multi', optionsFrom: CAT },
  T('price_label', 'Price text', { nullable: true, hint: 'Optional, e.g. "₹499 onwards". Empty = automatic.' }),
  T('tag', 'Tag', { nullable: true }), T('badge', 'Badge', { nullable: true }),
  { key: 'description', label: 'Description', type: 'textarea', nullable: true },
  { key: 'sizes', label: 'Sizes', type: 'sizes', allowAll: true, nullEmpty: true, hint: 'Tap the sizes you sell, or choose All sizes.' },
  N('stock', 'Stock (pieces in hand)', { list: true, changedOnly: true, render: stockBadge, hint: 'Type how many pieces you have. It goes down by itself when a customer orders, and the product shows "Sold out" at 0. Leave EMPTY if you do not want to count stock.' }),
  B('out_of_stock', 'Mark as sold out (manual)', { hint: 'Tick to show "Sold out" on the website even if stock is left. Untick to sell again.' }),
  N('weight_kg', 'Parcel weight (kg)', { hint: 'One piece. Used for shipping. Empty = default from Shipping settings.' }),
  N('length_cm', 'Parcel length (cm)'), N('breadth_cm', 'Parcel breadth (cm)'),
  N('height_cm', 'Parcel height (cm)', { hint: 'Height of one packed piece.' }),
  B('active', 'Visible on website', { def: true, list: true }), B('is_featured', 'Featured'), N('featured_order', 'Featured order'),
  B('is_new_arrival', 'New arrival'), N('new_arrival_order', 'New arrival order'), N('sort_order', 'Sort order'),
]} />

export const Categories = () => <Crud table="categories" pk="id" title="Categories" order={[['sort_order']]} searchKeys={['name', 'slug']} fields={[
  T('name', 'Name', { req: true, list: true }), { key: 'slug', type: 'text', hidden: true, slugFrom: 'name' },
  { key: 'image_url', label: 'Image', type: 'image', list: true },
  T('tagline', 'Tagline', { nullable: true }), { key: 'description', label: 'Description', type: 'textarea', nullable: true },
  { key: 'sizes', label: 'Sizes available', type: 'sizes', hint: 'Products in this category can use these sizes.' }, T('size_label', 'Size label', { nullable: true }), T('price_label', 'Price label', { nullable: true }),
  T('filter_label', 'Filter label', { nullable: true }), T('footer_label', 'Footer label', { nullable: true }), { key: 'menu_icon', label: 'Menu icon', type: 'icon', nullable: true }, T('link_url', 'Custom link', { nullable: true }),
  N('sort_order', 'Sort order', { list: true }), B('active', 'Active', { def: true, list: true }), B('show_in_home', 'Show on home'), B('show_in_menu', 'Show in menu'), B('show_in_footer', 'Show in footer'),
  B('return_allowed', 'Return / exchange allowed', { def: true }),
]} />

export const Coupons = () => <Crud table="coupons" pk="code" title="Coupons" sub="Rules are checked again on the server when the order is placed." order={[['created_at', false]]} fields={[
  T('code', 'Code', { req: true, list: true, upper: true, lockOnEdit: true, hint: 'Capital letters and numbers only.' }), T('title', 'Title (shown to customer)', { req: true, list: true }),
  T('description', 'Description', { nullable: true }), { key: 'kind', label: 'Type', type: 'select', req: true, list: true, options: [['pct', 'Percent off'], ['flat', 'Flat ₹ off']] },
  N('value', 'Value', { req: true, list: true }), N('min_pieces', 'Minimum pieces', { def: 0, list: true }), N('max_uses', 'Max total uses', { hint: 'Empty = unlimited.' }),
  B('first_order_only', 'First order only'), { key: 'expires_at', label: 'Expires at', type: 'datetime' }, B('active', 'Active', { list: true }),
]} />

export const PagesCms = () => <Crud table="pages" pk="slug" title="Policy pages" sub="Shipping, Payment, Returns, Privacy, Terms, Cookies and any new page." order={[['sort_order']]} stamp="updated_at" fields={[
  { key: 'slug', type: 'text', hidden: true, slugFrom: 'title' }, T('title', 'Title', { req: true, list: true }), T('footer_label', 'Footer label', { nullable: true }), { key: 'icon', label: 'Icon', type: 'icon', nullable: true },
  B('show_in_footer', 'Show in footer', { def: true, list: true }), N('sort_order', 'Sort order', { list: true }), { key: 'sections', label: 'Content', type: 'json', def: [] },
]} />

export const PayMethods = () => <Crud table="payment_methods" pk="id" title="Payment method labels" sub="Texts only. Online payment ON/OFF is in Payments > Gateway." canCreate={false} canDelete={false} order={[['sort_order']]} fields={[
  T('title', 'Title', { req: true, list: true }), T('description', 'Description', { nullable: true }), T('hint', 'Hint', { nullable: true }),
  { key: 'icon', label: 'Icon', type: 'icon', nullable: true }, T('tag', 'Tag', { nullable: true }), N('sort_order', 'Sort order', { list: true }), B('active', 'Active', { def: true, list: true }),
]} />

export const Markets = () => <Crud table="markets" pk="id" title="Map markets" order={[['sort_order']]} fields={[
  T('name', 'Name', { req: true, list: true }), N('x', 'X', { list: true }), N('y', 'Y', { list: true }), N('dx', 'dx'), N('dy', 'dy'), T('anchor', 'Anchor', { nullable: true }), N('sort_order', 'Sort order', { list: true }),
]} />

export const MarketItems = () => <Crud table="market_items" pk="id" title="Market items" order={[['sort_order']]} thumb={(r) => <Svg body={r.icon_body} />} fields={[
  { key: 'market_id', label: 'Market', type: 'select', optionsFrom: { table: 'markets', value: 'id', label: 'name' }, req: true, list: true },
  T('label', 'Label', { req: true, list: true }), { key: 'icon_body', label: 'Icon', type: 'svg' }, N('sort_order', 'Sort order', { list: true }),
]} />

export const States = () => <Crud table="states" pk="name" title="States" order={[['sort_order']]} thumb={(r) => <Svg body={r.icon_body} />} fields={[
  T('name', 'State', { req: true, list: true, lockOnEdit: true }), T('landmark', 'Landmark', { list: true, nullable: true }), { key: 'icon_body', label: 'Icon', type: 'svg' }, N('sort_order', 'Sort order', { list: true }),
]} />

export const Customers = () => <Crud table="profiles" pk="id" title="Customers" canCreate={false} canEdit={false} canDelete={false} order={[['created_at', false]]} searchKeys={['name', 'email', 'phone']} fields={[
  T('name', 'Name', { list: true, ro: true }), T('email', 'Email', { list: true, ro: true }), T('phone', 'Phone', { list: true, ro: true }),
  { key: 'created_at', label: 'Joined', type: 'datetime', list: true, ro: true }, { key: 'consent_at', label: 'Consent given', type: 'datetime', ro: true },
]} />

export const Reviews = () => <Crud table="reviews" pk="id" title="Reviews" sub="Open a review to delete it." canCreate={false} canEdit={false} order={[['created_at', false]]} searchKeys={['display_name', 'title', 'body']} fields={[
  T('display_name', 'Name', { list: true, ro: true }), N('rating', 'Rating', { list: true, ro: true }), T('title', 'Title', { list: true, ro: true }),
  { key: 'body', label: 'Review', type: 'textarea', ro: true }, { key: 'created_at', label: 'Date', type: 'datetime', list: true, ro: true },
]} />

/* "Our Achievements" on the home page: the places your brand is listed. Section name / text: Home and settings -> Our Achievements. */
export const BrandListings = () => <Crud table="brand_listings" pk="id" title="Our Achievements" sub="Add the places your brand is listed (Instagram, marketplaces, news, directories). Customers can slide through them on the home page; tapping one opens its link. The section name and text are in Home and settings." bucket="site-images" order={[['sort_order'], ['created_at', false]]} searchKeys={['name', 'link_url', 'caption']} fields={[
  T('name', 'Name', { req: true, list: true, hint: 'For example: Instagram, Meesho, Google Maps, Times of India.' }),
  { key: 'image_url', label: 'Logo or image', type: 'image', req: true, list: true, aspect: 1, hint: 'A square logo or picture works best.' },
  T('link_url', 'Link', { req: true, list: true, hint: 'Full link starting with https:// . It opens in a new tab.' }),
  T('caption', 'Small text under the name', { nullable: true, hint: 'Optional, for example: Follow us.' }),
  N('sort_order', 'Order', { list: true, def: 0, hint: 'Smaller number shows first.' }), B('active', 'Show on website', { def: true, list: true }),
]} />
