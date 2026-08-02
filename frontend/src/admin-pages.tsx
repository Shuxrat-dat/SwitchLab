import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Box,
  Check,
  Edit3,
  PackageCheck,
  Plus,
  RefreshCw,
  Save,
  ShoppingBag,
  Trash2,
  Users,
  X,
} from 'lucide-react'
import { Link } from 'react-router'
import { api, getErrorMessage } from './api'
import {
  formatCurrency,
  PageIntro,
  StatePanel,
  StatusBadge,
} from './components'
import { useToast } from './contexts'
import type {
  Category,
  CategoryInput,
  Order,
  Product,
  ProductInput,
  ProductVariant,
} from './types'

function getOrderLabel(order: Order) {
  return order.order_number || `SY-${String(order.id).padStart(6, '0')}`
}

export function AdminDashboardPage() {
  const dashboard = useQuery({
    queryKey: ['admin', 'dashboard'],
    queryFn: api.admin.dashboard,
  })

  if (dashboard.isError) {
    return (
      <StatePanel
        kind="error"
        title="Control bay is unreachable."
        message={getErrorMessage(dashboard.error)}
        action={
          <button className="button button--secondary" type="button" onClick={() => dashboard.refetch()}>
            Reconnect
          </button>
        }
      />
    )
  }

  const data = dashboard.data
  const revenue = data?.total_revenue_cents ?? 0
  const orders = data?.total_orders ?? 0
  const products = data?.total_products ?? 0
  const customers = data?.total_customers ?? 0

  return (
    <>
      <PageIntro
        eyebrow="CONTROL BAY / LIVE"
        title="Workshop overview"
        copy="Sales, inventory, and dispatch signals in one readout."
        aside={
          <span className="live-indicator">
            <i /> API CONNECTED
          </span>
        }
      />
      <div className="metric-grid" aria-busy={dashboard.isPending}>
        <article>
          <span>Gross revenue</span>
          <strong>{dashboard.isPending ? '—' : formatCurrency(revenue)}</strong>
          <small><ArrowUpRight /> Captured orders</small>
        </article>
        <article>
          <span>Orders</span>
          <strong>{dashboard.isPending ? '—' : orders}</strong>
          <small><ShoppingBag /> All-time queue</small>
        </article>
        <article>
          <span>Products</span>
          <strong>{dashboard.isPending ? '—' : products}</strong>
          <small><Box /> Active catalog units</small>
        </article>
        <article>
          <span>Operators</span>
          <strong>{dashboard.isPending ? '—' : customers}</strong>
          <small><Users /> Customer accounts</small>
        </article>
      </div>
      <div className="admin-dashboard-grid">
        <section className="admin-panel">
          <div className="admin-panel__head">
            <div><span className="eyebrow">RECENT SIGNAL</span><h2>Latest orders</h2></div>
            <Link to="/admin/orders">Open queue →</Link>
          </div>
          {data?.recent_orders?.length ? (
            <div className="admin-order-list">
              {data.recent_orders.slice(0, 6).map((order) => (
                <Link to="/admin/orders" key={order.id}>
                  <span className="keycap-mini">{String(order.id).slice(-2)}</span>
                  <div><strong>{getOrderLabel(order)}</strong><small>{order.user?.name ?? order.shipping_name}</small></div>
                  <StatusBadge status={order.status} />
                  <b>{formatCurrency(order.total_cents)}</b>
                </Link>
              ))}
            </div>
          ) : (
            <p className="admin-panel__empty">No recent orders in the queue.</p>
          )}
        </section>
        <aside className="admin-panel inventory-alert">
          <AlertTriangle />
          <span className="eyebrow">INVENTORY WATCH</span>
          <strong>{data?.low_stock_count ?? 0}</strong>
          <p>variants are at or below the reorder threshold.</p>
          <Link className="button button--secondary" to="/admin/products">
            Review inventory
          </Link>
        </aside>
      </div>
    </>
  )
}

type ProductFormState = {
  slug: string
  name: string
  subtitle: string
  description: string
  accent_color: string
  is_featured: boolean
  category_id: string
  price_cents: number
  image_url: string
  gallery: string
  specs: string
  variants: string
}

const blankProduct: ProductFormState = {
  slug: '',
  name: '',
  subtitle: '',
  description: '',
  accent_color: '#2957FF',
  is_featured: false,
  category_id: '',
  price_cents: 19900,
  image_url: 'local://switchyard-artwork',
  gallery: '[]',
  specs: '{\n  "connection": "USB-C",\n  "firmware": "QMK / VIA"\n}',
  variants:
    '[\n  {\n    "sku": "SY-001",\n    "name": "Standard",\n    "layout": "ANSI",\n    "switch_type": "Linear",\n    "color": "Graphite",\n    "price_cents": 19900,\n    "stock": 10\n  }\n]',
}

function productToForm(product: Product): ProductFormState {
  return {
    slug: product.slug,
    name: product.name,
    subtitle: product.subtitle,
    description: product.description,
    accent_color: product.accent_color,
    is_featured: product.is_featured,
    category_id: String(product.category.id),
    price_cents: product.price_cents,
    image_url: product.image_url,
    gallery: JSON.stringify(product.gallery, null, 2),
    specs: JSON.stringify(product.specs, null, 2),
    variants: JSON.stringify(product.variants, null, 2),
  }
}

function ProductEditor({
  product,
  categories,
  onClose,
}: {
  product: Product | null
  categories: Category[]
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const { showToast } = useToast()
  const [form, setForm] = useState<ProductFormState>(
    product ? productToForm(product) : blankProduct,
  )
  const [error, setError] = useState('')
  const save = useMutation({
    mutationFn: (input: ProductInput) =>
      product ? api.admin.updateProduct(product.id, input) : api.admin.createProduct(input),
  })

  function update<Key extends keyof ProductFormState>(key: Key, value: ProductFormState[Key]) {
    setForm((current) => ({ ...current, [key]: value }))
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError('')
    try {
      if (!form.name.trim() || !form.slug.trim() || !form.category_id) {
        throw new Error('Name, slug, and category are required.')
      }
      const specs = JSON.parse(form.specs) as ProductInput['specs']
      const gallery = JSON.parse(form.gallery) as ProductInput['gallery']
      const variants = JSON.parse(form.variants) as ProductInput['variants']
      if (!Array.isArray(variants) || !variants.length) {
        throw new Error('Add at least one variant in the JSON array.')
      }
      if (!Array.isArray(gallery)) {
        throw new Error('Gallery must be a JSON array.')
      }
      await save.mutateAsync({
        slug: form.slug.trim(),
        name: form.name.trim(),
        subtitle: form.subtitle.trim(),
        description: form.description.trim(),
        accent_color: form.accent_color,
        is_featured: form.is_featured,
        category_id: form.category_id,
        price_cents: form.price_cents,
        image_url: form.image_url,
        gallery,
        specs,
        variants,
      })
      await queryClient.invalidateQueries({ queryKey: ['admin', 'products'] })
      await queryClient.invalidateQueries({ queryKey: ['products'] })
      showToast(product ? 'Product record updated.' : 'Product added to catalog.')
      onClose()
    } catch (caught) {
      setError(getErrorMessage(caught))
    }
  }

  return (
    <div className="editor-layer">
      <button className="editor-backdrop" type="button" onClick={onClose} aria-label="Close editor" />
      <section className="entity-editor" role="dialog" aria-modal="true" aria-labelledby="editor-title">
        <header>
          <div>
            <span className="eyebrow">CATALOG RECORD</span>
            <h2 id="editor-title">{product ? `Edit ${product.name}` : 'Add product'}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close editor"><X /></button>
        </header>
        <form onSubmit={submit}>
          <div className="admin-form-grid">
            <label>
              <span>Product name</span>
              <input value={form.name} onChange={(event) => update('name', event.target.value)} />
            </label>
            <label>
              <span>URL slug</span>
              <input value={form.slug} onChange={(event) => update('slug', event.target.value)} />
            </label>
            <label className="span-2">
              <span>Subtitle</span>
              <input value={form.subtitle} onChange={(event) => update('subtitle', event.target.value)} />
            </label>
            <label className="span-2">
              <span>Description</span>
              <textarea rows={4} value={form.description} onChange={(event) => update('description', event.target.value)} />
            </label>
            <label>
              <span>Category</span>
              <select value={form.category_id} onChange={(event) => update('category_id', event.target.value)}>
                <option value="">Select category</option>
                {categories.map((category) => (
                  <option value={String(category.id)} key={category.id}>{category.name}</option>
                ))}
              </select>
            </label>
            <label>
              <span>Base price (cents)</span>
              <input
                type="number"
                min="0"
                value={form.price_cents}
                onChange={(event) => update('price_cents', Math.max(0, Number(event.target.value)))}
              />
            </label>
            <label>
              <span>Accent color</span>
              <div className="color-input">
                <input type="color" value={form.accent_color} onChange={(event) => update('accent_color', event.target.value)} />
                <input value={form.accent_color} onChange={(event) => update('accent_color', event.target.value)} />
              </div>
            </label>
            <label className="span-2">
              <span>Image URL / local marker</span>
              <input value={form.image_url} onChange={(event) => update('image_url', event.target.value)} />
            </label>
            <label className="span-2 code-field">
              <span>Gallery (JSON array)</span>
              <textarea rows={4} value={form.gallery} onChange={(event) => update('gallery', event.target.value)} spellCheck={false} />
            </label>
            <label className="span-2 code-field">
              <span>Specs (JSON object)</span>
              <textarea rows={7} value={form.specs} onChange={(event) => update('specs', event.target.value)} spellCheck={false} />
            </label>
            <label className="span-2 code-field">
              <span>Variants (JSON array)</span>
              <textarea rows={13} value={form.variants} onChange={(event) => update('variants', event.target.value)} spellCheck={false} />
            </label>
            <label className="check-field span-2">
              <input type="checkbox" checked={form.is_featured} onChange={(event) => update('is_featured', event.target.checked)} />
              <span><strong>Featured product</strong><small>Show this build on the home bench.</small></span>
            </label>
          </div>
          {error && <div className="form-alert" role="alert">{error}</div>}
          <footer>
            <button className="button button--ghost" type="button" onClick={onClose}>Cancel</button>
            <button className="button button--primary" type="submit" disabled={save.isPending}>
              <Save size={17} /> {save.isPending ? 'Saving…' : 'Save product'}
            </button>
          </footer>
        </form>
      </section>
    </div>
  )
}

function StockControl({ variant }: { variant: ProductVariant }) {
  const queryClient = useQueryClient()
  const { showToast } = useToast()
  const [stock, setStock] = useState(variant.stock)
  const update = useMutation({
    mutationFn: () => api.admin.updateStock(variant.id, stock),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin', 'products'] })
      showToast(`${variant.sku} inventory updated.`)
    },
    onError: (error) => showToast(getErrorMessage(error), 'error'),
  })

  useEffect(() => setStock(variant.stock), [variant.stock])

  return (
    <div className="stock-control">
      <input
        type="number"
        min="0"
        value={stock}
        onChange={(event) => setStock(Math.max(0, Number(event.target.value)))}
        aria-label={`Stock for ${variant.sku}`}
      />
      <button
        type="button"
        disabled={update.isPending || stock === variant.stock}
        onClick={() => update.mutate()}
        aria-label={`Save stock for ${variant.sku}`}
      >
        {update.isPending ? <RefreshCw className="spin" /> : <Check />}
      </button>
    </div>
  )
}

export function AdminProductsPage() {
  const queryClient = useQueryClient()
  const { showToast } = useToast()
  const [editor, setEditor] = useState<{ open: boolean; product: Product | null }>({
    open: false,
    product: null,
  })
  const productsQuery = useQuery({
    queryKey: ['admin', 'products'],
    queryFn: api.admin.products,
  })
  const categories = useQuery({
    queryKey: ['admin', 'categories'],
    queryFn: api.admin.categories,
  })
  const products: Product[] = useMemo(
    () => productsQuery.data?.items ?? [],
    [productsQuery.data],
  )
  const remove = useMutation({
    mutationFn: api.admin.deleteProduct,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin', 'products'] })
      showToast('Product removed from catalog.')
    },
    onError: (error) => showToast(getErrorMessage(error), 'error'),
  })

  function deleteProduct(product: Product) {
    if (window.confirm(`Remove ${product.name} from the catalog? This cannot be undone.`)) {
      remove.mutate(product.id)
    }
  }

  return (
    <>
      <PageIntro
        eyebrow="CONTROL BAY / CATALOG"
        title="Products & inventory"
        copy="Edit catalog records and keep every variant count accurate."
        aside={
          <button className="button button--primary" type="button" onClick={() => setEditor({ open: true, product: null })}>
            <Plus size={18} /> Add product
          </button>
        }
      />
      {productsQuery.isError ? (
        <StatePanel kind="error" title="Product records unavailable." message={getErrorMessage(productsQuery.error)} />
      ) : (
        <div className="admin-product-list" aria-busy={productsQuery.isPending}>
          {products.map((product) => (
            <article className="admin-product" key={product.id}>
              <div className="admin-product__identity">
                <span style={{ background: product.accent_color }} />
                <div>
                  <small>{product.category.name} / {product.slug}</small>
                  <h2>{product.name}</h2>
                  <p>{product.subtitle}</p>
                </div>
              </div>
              <div className="admin-product__variants">
                {product.variants.map((variant) => (
                  <div key={variant.id}>
                    <span><strong>{variant.name}</strong><small>{variant.sku} · {formatCurrency(variant.price_cents)}</small></span>
                    <StockControl variant={variant} />
                  </div>
                ))}
              </div>
              <div className="admin-product__actions">
                {product.is_featured && <span className="featured-chip">FEATURED</span>}
                <button type="button" onClick={() => setEditor({ open: true, product })}>
                  <Edit3 size={16} /> Edit
                </button>
                <button className="danger-action" type="button" onClick={() => deleteProduct(product)}>
                  <Trash2 size={16} /> Delete
                </button>
              </div>
            </article>
          ))}
          {!productsQuery.isPending && products.length === 0 && (
            <StatePanel title="No product records." message="Add the first product to activate the catalog." />
          )}
        </div>
      )}
      {editor.open && (
        <ProductEditor
          product={editor.product}
          categories={categories.data ?? []}
          onClose={() => setEditor({ open: false, product: null })}
        />
      )}
    </>
  )
}

type CategoryFormState = CategoryInput & { id?: Category['id'] }

export function AdminCategoriesPage() {
  const queryClient = useQueryClient()
  const { showToast } = useToast()
  const [form, setForm] = useState<CategoryFormState>({ name: '', slug: '', description: '' })
  const categories = useQuery({
    queryKey: ['admin', 'categories'],
    queryFn: api.admin.categories,
  })
  const save = useMutation({
    mutationFn: (input: CategoryFormState) => {
      const payload = {
        name: input.name,
        slug: input.slug,
        description: input.description,
        image_url: input.image_url,
      }
      return input.id
        ? api.admin.updateCategory(input.id, payload)
        : api.admin.createCategory(payload)
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin', 'categories'] })
      await queryClient.invalidateQueries({ queryKey: ['categories'] })
      showToast(form.id ? 'Category updated.' : 'Category created.')
      setForm({ name: '', slug: '', description: '' })
    },
    onError: (error) => showToast(getErrorMessage(error), 'error'),
  })
  const remove = useMutation({
    mutationFn: api.admin.deleteCategory,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin', 'categories'] })
      showToast('Category removed.')
    },
    onError: (error) => showToast(getErrorMessage(error), 'error'),
  })

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!form.name.trim() || !form.slug.trim()) {
      showToast('Category name and slug are required.', 'error')
      return
    }
    save.mutate(form)
  }

  return (
    <>
      <PageIntro
        eyebrow="CONTROL BAY / TAXONOMY"
        title="Categories"
        copy="Keep the catalog navigation clear and predictable."
      />
      <div className="category-admin-grid">
        <form className="admin-panel category-form" onSubmit={submit}>
          <span className="eyebrow">{form.id ? 'EDIT GROUP' : 'NEW GROUP'}</span>
          <h2>{form.id ? `Edit ${form.name}` : 'Add category'}</h2>
          <label><span>Name</span><input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
          <label><span>URL slug</span><input value={form.slug} onChange={(event) => setForm({ ...form, slug: event.target.value })} /></label>
          <label><span>Description</span><textarea rows={4} value={form.description ?? ''} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label>
          <div>
            {form.id && <button className="button button--ghost" type="button" onClick={() => setForm({ name: '', slug: '', description: '' })}>Cancel</button>}
            <button className="button button--primary" type="submit" disabled={save.isPending}>
              <Save size={17} /> {save.isPending ? 'Saving…' : 'Save category'}
            </button>
          </div>
        </form>
        <section className="category-list">
          {categories.data?.map((category, index) => (
            <article key={category.id}>
              <span className="category-list__key">F{index + 1}</span>
              <div><h2>{category.name}</h2><code>/{category.slug}</code><p>{category.description || 'No description set.'}</p></div>
              <button
                type="button"
                onClick={() =>
                  setForm({
                    id: category.id,
                    name: category.name,
                    slug: category.slug,
                    description: category.description ?? '',
                    image_url: category.image_url ?? undefined,
                  })
                }
                aria-label={`Edit ${category.name}`}
              >
                <Edit3 />
              </button>
              <button
                className="danger-action"
                type="button"
                onClick={() => {
                  if (window.confirm(`Delete ${category.name}?`)) remove.mutate(category.id)
                }}
                aria-label={`Delete ${category.name}`}
              >
                <Trash2 />
              </button>
            </article>
          ))}
          {!categories.isPending && !categories.data?.length && (
            <StatePanel title="No categories configured." message="Create a category to organize products." />
          )}
        </section>
      </div>
    </>
  )
}

function allowedOrderStatuses(status: string) {
  switch (status) {
    case 'paid':
      return ['paid', 'processing', 'cancelled']
    case 'processing':
      return ['processing', 'shipped', 'cancelled']
    case 'shipped':
      return ['shipped', 'delivered']
    default:
      return [status]
  }
}

function AdminOrderRow({ order }: { order: Order }) {
  const queryClient = useQueryClient()
  const { showToast } = useToast()
  const [status, setStatus] = useState(order.status)
  const update = useMutation({
    mutationFn: (nextStatus: string) => api.admin.updateOrderStatus(order.id, nextStatus),
    onSuccess: async (_, nextStatus) => {
      setStatus(nextStatus)
      await queryClient.invalidateQueries({ queryKey: ['admin', 'orders'] })
      showToast(`${getOrderLabel(order)} moved to ${nextStatus}.`)
    },
    onError: (error) => {
      setStatus(order.status)
      showToast(getErrorMessage(error), 'error')
    },
  })

  return (
    <tr>
      <td><strong>{getOrderLabel(order)}</strong><small>{new Date(order.created_at).toLocaleDateString()}</small></td>
      <td><strong>{order.user?.name ?? order.shipping_name ?? 'Guest'}</strong><small>{order.user?.email ?? order.shipping_email}</small></td>
      <td>
        {order.item_count ?? 0} {(order.item_count ?? 0) === 1 ? 'item' : 'items'}
      </td>
      <td><strong>{formatCurrency(order.total_cents)}</strong></td>
      <td>
        <label className="status-select">
          <span className="sr-only">Status for {getOrderLabel(order)}</span>
          <select
            value={status}
            disabled={update.isPending}
            onChange={(event) => {
              const next = event.target.value
              setStatus(next)
              update.mutate(next)
            }}
          >
            {allowedOrderStatuses(order.status).map((item) => (
              <option key={item} value={item}>{item}</option>
            ))}
          </select>
        </label>
      </td>
    </tr>
  )
}

export function AdminOrdersPage() {
  const orders = useQuery({
    queryKey: ['admin', 'orders'],
    queryFn: api.admin.orders,
  })

  return (
    <>
      <PageIntro
        eyebrow="CONTROL BAY / DISPATCH"
        title="Order queue"
        copy="Move paid builds from bench prep through delivery."
        aside={<span className="queue-count">{orders.data?.length ?? '—'} IN QUEUE</span>}
      />
      {orders.isError ? (
        <StatePanel kind="error" title="Order queue unavailable." message={getErrorMessage(orders.error)} />
      ) : !orders.isPending && !orders.data?.length ? (
        <StatePanel title="The order queue is clear." message="New orders will appear here automatically." />
      ) : (
        <div className="admin-table-wrap" aria-busy={orders.isPending}>
          <table className="admin-table">
            <thead>
              <tr><th>Order</th><th>Customer</th><th>Loadout</th><th>Total</th><th>Status control</th></tr>
            </thead>
            <tbody>{orders.data?.map((order) => <AdminOrderRow order={order} key={order.id} />)}</tbody>
          </table>
        </div>
      )}
      <div className="status-legend">
        <span><PackageCheck /> Updating a status writes immediately to the dispatch record.</span>
        <span><ArrowDownRight /> Cancelled orders remain visible for audit history.</span>
      </div>
    </>
  )
}
