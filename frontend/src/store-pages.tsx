import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowRight,
  Box,
  ChevronLeft,
  ChevronRight,
  CircleDot,
  Code2,
  CornerDownLeft,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Truck,
  Undo2,
  Wrench,
} from 'lucide-react'
import { Link, useParams, useSearchParams } from 'react-router'
import { api, getErrorMessage } from './api'
import {
  formatCurrency,
  PageIntro,
  ProductArtwork,
  ProductCard,
  QuantityControl,
  SkeletonGrid,
  StatePanel,
} from './components'
import { useCart, useToast } from './contexts'

export function HomePage() {
  const featured = useQuery({
    queryKey: ['products', 'featured'],
    queryFn: () => api.products.list({ featured: true, limit: 4, offset: 0 }),
  })

  return (
    <>
      <section className="home-hero">
        <div className="shell home-hero__grid">
          <div className="home-hero__copy">
            <span className="eyebrow">INPUT SYSTEMS / REV. 04</span>
            <h1>
              Your best work starts <em>at the keys.</em>
            </h1>
            <p>
              Mechanical keyboards tuned for deep focus, clean commits, and the long stretch
              between idea and deploy.
            </p>
            <div className="home-hero__actions">
              <Link className="button button--primary" to="/catalog">
                Shop the line <ArrowRight size={18} />
              </Link>
              <Link className="button button--key" to="/catalog?category=keyboards">
                <span>⌘</span> Find your layout
              </Link>
            </div>
            <div className="home-hero__readout" aria-label="Product benefits">
              <span>
                <b>80M</b> press rating
              </span>
              <span>
                <b>5-PIN</b> hot swap
              </span>
              <span>
                <b>QMK</b> ready
              </span>
            </div>
          </div>
          <div className="home-hero__visual">
            <div className="hero-label hero-label--top">
              <span>CHASSIS</span>
              <strong>6063 AL</strong>
            </div>
            <ProductArtwork hero />
            <div className="hero-label hero-label--bottom">
              <span>PROFILE</span>
              <strong>LOW / 7.5°</strong>
            </div>
          </div>
        </div>
        <div className="hero-ticker" aria-hidden="true">
          <span>TACTILE / LINEAR / CLICKY</span>
          <i>◆</i>
          <span>DESIGNED FOR DEVELOPERS</span>
          <i>◆</i>
          <span>CONFIGURED BY YOU</span>
        </div>
      </section>

      <section className="section shell" aria-labelledby="featured-title">
        <div className="section-heading">
          <div>
            <span className="eyebrow">BENCH FAVORITES</span>
            <h2 id="featured-title">Hardware worth reaching for.</h2>
          </div>
          <Link className="text-link" to="/catalog">
            View full catalog <ArrowRight size={17} />
          </Link>
        </div>
        {featured.isPending ? (
          <SkeletonGrid count={4} />
        ) : featured.isError ? (
          <StatePanel
            kind="error"
            title="The product bay is offline."
            message="Featured hardware could not be loaded. Refresh the page to reconnect."
            action={
              <button className="button button--secondary" type="button" onClick={() => featured.refetch()}>
                Try again
              </button>
            }
          />
        ) : (
          <div className="product-grid product-grid--featured">
            {featured.data.items.map((product) => (
              <ProductCard product={product} key={product.id} />
            ))}
          </div>
        )}
      </section>

      <section className="principles-section">
        <div className="shell principles-grid">
          <div className="principles-grid__intro">
            <span className="eyebrow">THE SWITCHYARD STANDARD</span>
            <h2>Built like a tool.<br />Tuned like an instrument.</h2>
            <p>Every detail earns its place, from gasket pressure to firmware defaults.</p>
          </div>
          <article>
            <Wrench />
            <span>01 / SERVICEABLE</span>
            <h3>Open architecture</h3>
            <p>Socketed switches, standard fasteners, and parts you can replace at your desk.</p>
          </article>
          <article>
            <Code2 />
            <span>02 / PROGRAMMABLE</span>
            <h3>Your shortcuts, onboard</h3>
            <p>QMK and VIA support puts layers, macros, and media controls under your fingers.</p>
          </article>
          <article>
            <CircleDot />
            <span>03 / CALIBRATED</span>
            <h3>Sound with intention</h3>
            <p>Layered acoustic treatment cuts case ping without muting switch character.</p>
          </article>
        </div>
      </section>

      <section className="shell dispatch-banner">
        <div>
          <span className="eyebrow">FIELD DISPATCH 018</span>
          <h2>Choose switches by the work you do.</h2>
          <p>A practical guide to weight, travel, noise, and shared-office diplomacy.</p>
        </div>
        <Link className="button button--light" to="/catalog?category=switches">
          Explore switches <ArrowRight size={18} />
        </Link>
      </section>
    </>
  )
}

const PAGE_SIZE = 9

export function CatalogPage() {
  const [params, setParams] = useSearchParams()
  const searchParam = params.get('search') ?? ''
  const category = params.get('category') ?? ''
  const sort = params.get('sort') ?? 'featured'
  const page = Math.max(1, Number(params.get('page') ?? '1') || 1)
  const [search, setSearch] = useState(searchParam)

  useEffect(() => setSearch(searchParam), [searchParam])

  const categories = useQuery({
    queryKey: ['categories'],
    queryFn: api.categories.list,
  })
  const products = useQuery({
    queryKey: ['products', { search: searchParam, category, sort, page }],
    queryFn: () =>
      api.products.list({
        search: searchParam,
        category,
        sort,
        limit: PAGE_SIZE,
        offset: (page - 1) * PAGE_SIZE,
      }),
  })

  function updateParam(key: string, value: string) {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    if (key !== 'page') next.delete('page')
    setParams(next)
  }

  function submitSearch(event: FormEvent) {
    event.preventDefault()
    updateParam('search', search.trim())
  }

  const totalPages = Math.max(1, Math.ceil((products.data?.total ?? 0) / PAGE_SIZE))

  return (
    <div className="shell page">
      <PageIntro
        eyebrow="CATALOG / ACTIVE INVENTORY"
        title="Pick your interface."
        copy="Boards, switches, and desk tools selected for serious daily use."
        aside={
          <div className="page-intro__readout">
            <span>UNITS FOUND</span>
            <strong>{products.data?.total ?? '—'}</strong>
          </div>
        }
      />

      <form className="catalog-tools" onSubmit={submitSearch} role="search">
        <label className="catalog-search">
          <span className="sr-only">Search the catalog</span>
          <Search size={18} />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search boards, layouts, switches…"
            type="search"
          />
          <button type="submit">Search</button>
        </label>
        <label className="key-select">
          <SlidersHorizontal size={16} aria-hidden="true" />
          <span className="sr-only">Sort products</span>
          <select value={sort} onChange={(event) => updateParam('sort', event.target.value)}>
            <option value="featured">Featured</option>
            <option value="price_asc">Price: low to high</option>
            <option value="price_desc">Price: high to low</option>
            <option value="newest">Newest</option>
          </select>
        </label>
      </form>

      <div className="function-row" aria-label="Product categories">
        <button
          type="button"
          className={!category ? 'active' : undefined}
          onClick={() => updateParam('category', '')}
          aria-pressed={!category}
        >
          <small>F1</small> All hardware
        </button>
        {categories.data?.map((item, index) => (
          <button
            type="button"
            className={category === item.slug ? 'active' : undefined}
            onClick={() => updateParam('category', item.slug)}
            aria-pressed={category === item.slug}
            key={item.id}
          >
            <small>F{index + 2}</small> {item.name}
          </button>
        ))}
      </div>

      {products.isPending ? (
        <SkeletonGrid count={PAGE_SIZE} />
      ) : products.isError ? (
        <StatePanel
          kind="error"
          title="Catalog connection failed."
          message={getErrorMessage(products.error)}
          action={
            <button className="button button--secondary" type="button" onClick={() => products.refetch()}>
              Reconnect
            </button>
          }
        />
      ) : products.data.items.length === 0 ? (
        <StatePanel
          title="No hardware matches that input."
          message="Clear a filter or try a broader search term."
          action={
            <button
              className="button button--secondary"
              type="button"
              onClick={() => setParams({})}
            >
              Clear filters
            </button>
          }
        />
      ) : (
        <>
          <div className="catalog-result-line">
            <span>
              Showing {(page - 1) * PAGE_SIZE + 1}–
              {Math.min(page * PAGE_SIZE, products.data.total)} of {products.data.total}
            </span>
            {(searchParam || category) && (
              <button type="button" onClick={() => setParams({ sort })}>
                Reset filters <Undo2 size={14} />
              </button>
            )}
          </div>
          <div className="product-grid">
            {products.data.items.map((product) => (
              <ProductCard product={product} key={product.id} />
            ))}
          </div>
          {totalPages > 1 && (
            <nav className="pagination" aria-label="Catalog pages">
              <button
                type="button"
                disabled={page === 1}
                onClick={() => updateParam('page', String(page - 1))}
              >
                <ChevronLeft size={17} /> Previous
              </button>
              <span>
                PAGE <strong>{page}</strong> / {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => updateParam('page', String(page + 1))}
              >
                Next <ChevronRight size={17} />
              </button>
            </nav>
          )}
        </>
      )}
    </div>
  )
}

export function ProductPage() {
  const { slug = '' } = useParams()
  const { addItem } = useCart()
  const { showToast } = useToast()
  const [variantId, setVariantId] = useState<string>('')
  const [quantity, setQuantity] = useState(1)
  const product = useQuery({
    queryKey: ['product', slug],
    queryFn: () => api.products.detail(slug),
    enabled: Boolean(slug),
  })

  useEffect(() => {
    if (product.data?.variants.length && !variantId) {
      const firstAvailable =
        product.data.variants.find((variant) => variant.stock > 0) ?? product.data.variants[0]
      setVariantId(String(firstAvailable.id))
    }
  }, [product.data, variantId])

  const selected = product.data?.variants.find((variant) => String(variant.id) === variantId)
  const specs = useMemo(() => Object.entries(product.data?.specs ?? {}), [product.data?.specs])

  if (product.isPending) {
    return (
      <div className="shell product-detail product-detail--loading">
        <div className="skeleton skeleton--detail-art" />
        <div>
          <div className="skeleton skeleton--line" />
          <div className="skeleton skeleton--line-short" />
          <div className="skeleton skeleton--panel" />
        </div>
      </div>
    )
  }
  if (product.isError || !product.data) {
    return (
      <div className="shell page">
        <StatePanel
          kind="error"
          title="That build is not on the bench."
          message={getErrorMessage(product.error)}
          action={
            <Link className="button button--secondary" to="/catalog">
              Return to catalog
            </Link>
          }
        />
      </div>
    )
  }

  function addToCart() {
    if (!product.data || !selected || selected.stock <= 0) return
    addItem(product.data, selected, quantity)
    showToast(`${product.data.name} added to cart.`)
  }

  return (
    <div className="shell product-page">
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <Link to="/catalog">Catalog</Link>
        <ChevronRight size={14} />
        <span>{product.data.category.name}</span>
        <ChevronRight size={14} />
        <span aria-current="page">{product.data.name}</span>
      </nav>
      <div className="product-detail">
        <div className="product-detail__visual">
          {product.data.is_featured && <span className="product-detail__flag">BENCH FAVORITE</span>}
          <ProductArtwork product={product.data} hero />
          <div className="product-detail__visual-meta">
            <span>ILLUSTRATION / CONFIGURATION MAY VARY</span>
            <span>SY-{String(product.data.id).padStart(4, '0')}</span>
          </div>
        </div>
        <section className="product-config">
          <span className="eyebrow">{product.data.category.name} / CONFIGURATOR</span>
          <h1>{product.data.name}</h1>
          <p className="product-config__subtitle">{product.data.subtitle}</p>
          <p className="product-config__description">{product.data.description}</p>

          <fieldset className="variant-picker">
            <legend>Choose a configuration</legend>
            {product.data.variants.map((variant) => (
              <label
                className={String(variant.id) === variantId ? 'selected' : undefined}
                key={variant.id}
              >
                <input
                  type="radio"
                  name="variant"
                  value={String(variant.id)}
                  checked={String(variant.id) === variantId}
                  onChange={(event) => {
                    setVariantId(event.target.value)
                    setQuantity(1)
                  }}
                />
                <span className="variant-picker__radio" aria-hidden="true" />
                <span>
                  <strong>{variant.name}</strong>
                  <small>
                    {variant.layout} / {variant.switch_type} / {variant.color}
                  </small>
                </span>
                <span className="variant-picker__price">
                  {formatCurrency(variant.price_cents)}
                  <small>{variant.stock > 0 ? `${variant.stock} ready` : 'Out of stock'}</small>
                </span>
              </label>
            ))}
          </fieldset>

          {selected && (
            <div className="buy-panel">
              <QuantityControl
                value={quantity}
                max={Math.max(1, selected.stock)}
                onChange={(value) => setQuantity(Math.max(1, value))}
                label={product.data.name}
              />
              <button
                className="button button--primary buy-panel__button"
                type="button"
                disabled={selected.stock <= 0}
                onClick={addToCart}
              >
                {selected.stock > 0
                  ? `Add to cart — ${formatCurrency(selected.price_cents * quantity)}`
                  : 'Configuration unavailable'}
                {selected.stock > 0 && <ArrowRight size={18} />}
              </button>
            </div>
          )}
          <div className="purchase-assurances">
            <span>
              <Truck size={17} /> Free shipping over $150
            </span>
            <span>
              <ShieldCheck size={17} /> 2-year workshop warranty
            </span>
          </div>
        </section>
      </div>

      <section className="spec-sheet">
        <div className="spec-sheet__title">
          <span className="eyebrow">TECHNICAL READOUT</span>
          <h2>Build specification</h2>
          <p>The details that change how a board feels after hour six.</p>
        </div>
        <dl>
          {specs.length ? (
            specs.map(([key, value]) => (
              <div key={key}>
                <dt>{key.replaceAll('_', ' ')}</dt>
                <dd>
                  {value === null
                    ? '—'
                    : typeof value === 'object'
                      ? JSON.stringify(value)
                      : String(value)}
                </dd>
              </div>
            ))
          ) : (
            <>
              <div><dt>Firmware</dt><dd>QMK / VIA</dd></div>
              <div><dt>Connection</dt><dd>USB-C</dd></div>
              <div><dt>Serviceability</dt><dd>User accessible</dd></div>
            </>
          )}
        </dl>
      </section>
    </div>
  )
}

export function CartPage() {
  const { items, subtotalCents, setQuantity, removeItem } = useCart()

  if (!items.length) {
    return (
      <div className="shell page">
        <PageIntro eyebrow="CART / EMPTY" title="Nothing queued yet." />
        <StatePanel
          title="Start with the device you touch all day."
          message="Browse the catalog and add a configuration to begin."
          action={
            <Link className="button button--primary" to="/catalog">
              Shop hardware <ArrowRight size={18} />
            </Link>
          }
        />
      </div>
    )
  }

  return (
    <div className="shell page cart-page">
      <PageIntro
        eyebrow="CART / BUILD QUEUE"
        title="Review your loadout."
        copy={`${items.length} configured ${items.length === 1 ? 'item' : 'items'} ready for dispatch.`}
      />
      <div className="cart-layout">
        <section className="cart-lines" aria-label="Cart items">
          {items.map((item) => (
            <article className="cart-line" key={item.variant.id}>
              <div className="cart-line__art">
                <Box aria-hidden="true" />
                <span style={{ background: item.accentColor }} />
              </div>
              <div className="cart-line__info">
                <span className="eyebrow">{item.variant.sku}</span>
                <h2>
                  <Link to={`/products/${item.productSlug}`}>{item.productName}</Link>
                </h2>
                <p>
                  {item.variant.name} / {item.variant.layout} / {item.variant.switch_type}
                </p>
                <button type="button" onClick={() => removeItem(item.variant.id)}>
                  Remove
                </button>
              </div>
              <QuantityControl
                value={item.quantity}
                max={item.variant.stock}
                onChange={(quantity) => setQuantity(item.variant.id, quantity)}
                label={item.productName}
              />
              <strong>{formatCurrency(item.variant.price_cents * item.quantity)}</strong>
            </article>
          ))}
        </section>
        <aside className="order-summary">
          <span className="eyebrow">ORDER READOUT</span>
          <h2>Summary</h2>
          <dl>
            <div><dt>Subtotal</dt><dd>{formatCurrency(subtotalCents)}</dd></div>
            <div><dt>Ground shipping</dt><dd>{subtotalCents >= 15000 ? 'FREE' : 'Calculated'}</dd></div>
            <div><dt>Estimated tax</dt><dd>At checkout</dd></div>
          </dl>
          <div className="order-summary__total">
            <span>Estimated total</span>
            <strong>{formatCurrency(subtotalCents)}</strong>
          </div>
          <Link className="button button--primary button--full" to="/checkout">
            Continue to checkout <ArrowRight size={18} />
          </Link>
          <p><ShieldCheck size={15} /> Encrypted checkout. No payment data is stored here.</p>
        </aside>
      </div>
    </div>
  )
}

export function NotFoundPage() {
  return (
    <div className="not-found shell">
      <div className="not-found__code">
        <span>4</span>
        <span className="keycap-icon">0</span>
        <span>4</span>
      </div>
      <span className="eyebrow">ROUTE NOT MAPPED</span>
      <h1>This key does nothing.</h1>
      <p>The address is missing, moved, or never made it into the layout.</p>
      <Link className="button button--primary" to="/">
        <CornerDownLeft size={18} /> Return home
      </Link>
    </div>
  )
}
