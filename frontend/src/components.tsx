/* eslint-disable react/only-export-components */
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type InputHTMLAttributes,
  type ReactNode,
} from 'react'
import {
  AlertTriangle,
  ArrowRight,
  ChevronRight,
  Loader,
  LogOut,
  Menu,
  Minus,
  Plus,
  Search,
  Shield,
  ShoppingCart,
  Trash2,
  User,
  X,
} from 'lucide-react'
import {
  Link,
  NavLink,
  Navigate,
  Outlet,
  useLocation,
} from 'react-router'
import clsx from 'clsx'
import { useAuth, useCart, useToast } from './contexts'
import type { CartItem, Product } from './types'

export const currency = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
})

export function formatCurrency(cents: number) {
  return currency.format(cents / 100)
}

function safeAccent(value?: string) {
  return value && /^#[\da-f]{3,8}$/i.test(value) ? value : '#2957ff'
}

export function Wordmark({ compact = false }: { compact?: boolean }) {
  return (
    <span className={clsx('wordmark', compact && 'wordmark--compact')} aria-label="Switchyard">
      <span className="wordmark__mark" aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
      </span>
      <span>SWITCHYARD</span>
    </span>
  )
}

export function ProductArtwork({
  product,
  hero = false,
}: {
  product?: Pick<Product, 'name' | 'accent_color'>
  hero?: boolean
}) {
  const accent = safeAccent(product?.accent_color)
  const labels = hero
    ? ['ESC', '01', '02', '03', '04', '05', '06', '⌫', 'TAB', 'Q', 'W', 'E', 'R', 'T', 'Y', '↵']
    : ['ESC', '1', '2', '3', '4', 'Q', 'W', 'E', 'R', 'A', 'S', 'D', 'F', '⌘', 'ALT', '↵']
  const initial = product?.name?.trim().charAt(0).toUpperCase() ?? 'S'

  return (
    <div
      className={clsx('keyboard-art', hero && 'keyboard-art--hero')}
      style={{ '--product-accent': accent } as CSSProperties}
      role="img"
      aria-label={product ? `${product.name} keyboard illustration` : 'Mechanical keyboard illustration'}
    >
      <div className="keyboard-art__cable" aria-hidden="true" />
      <div className="keyboard-art__deck">
        <div className="keyboard-art__rail">
          <span>SY/MECH</span>
          <span className="keyboard-art__status" />
          <span>{hero ? 'BUILD 2026' : 'HOT-SWAP'}</span>
        </div>
        <div className="keyboard-art__keys" aria-hidden="true">
          {labels.map((label, index) => (
            <span
              className={clsx(
                'keyboard-art__key',
                index === 0 && 'keyboard-art__key--accent',
                index === 15 && 'keyboard-art__key--enter',
              )}
              key={`${label}-${index}`}
            >
              {index === 10 && !hero ? initial : label}
            </span>
          ))}
          <span className="keyboard-art__key keyboard-art__key--space">SPACE</span>
        </div>
      </div>
    </div>
  )
}

export function Header() {
  const [menuOpen, setMenuOpen] = useState(false)
  const location = useLocation()
  const { itemCount, openDrawer } = useCart()
  const { user, isAdmin, logout } = useAuth()
  const { showToast } = useToast()

  useEffect(() => setMenuOpen(false), [location.pathname])

  async function handleLogout() {
    try {
      await logout()
      showToast('Signed out.')
    } catch {
      showToast('Could not sign out. Try again.', 'error')
    }
  }

  return (
    <header className="site-header">
      <div className="site-header__strip">
        <span>Free ground shipping over $150</span>
        <span className="site-header__strip-code">STATUS: ALL SYSTEMS CLICKY</span>
      </div>
      <div className="site-header__main shell">
        <Link className="site-header__logo" to="/">
          <Wordmark />
        </Link>
        <nav className={clsx('main-nav', menuOpen && 'main-nav--open')} aria-label="Main navigation">
          <NavLink to="/catalog">Keyboards</NavLink>
          <NavLink to="/catalog?category=switches">Switches</NavLink>
          <NavLink to="/catalog?category=accessories">Desk gear</NavLink>
          {isAdmin && <NavLink to="/admin">Admin bay</NavLink>}
        </nav>
        <div className="site-header__actions">
          {user ? (
            <>
              <Link className="icon-action account-link" to="/account" aria-label="Your account">
                <User size={19} />
                <span>{user.name.split(' ')[0]}</span>
              </Link>
              <button
                className="icon-action header-logout"
                type="button"
                onClick={handleLogout}
                aria-label="Sign out"
              >
                <LogOut size={18} />
              </button>
            </>
          ) : (
            <Link className="text-action" to="/login">
              Sign in
            </Link>
          )}
          <button
            className="cart-trigger"
            type="button"
            onClick={openDrawer}
            aria-label={`Open cart with ${itemCount} ${itemCount === 1 ? 'item' : 'items'}`}
          >
            <ShoppingCart size={20} />
            <span>Cart</span>
            <b>{itemCount}</b>
          </button>
          <button
            type="button"
            className="menu-trigger"
            aria-label={menuOpen ? 'Close navigation' : 'Open navigation'}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? <X /> : <Menu />}
          </button>
        </div>
      </div>
    </header>
  )
}

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="shell site-footer__grid">
        <div>
          <Wordmark />
          <p>Purpose-built input devices for people who ship software.</p>
        </div>
        <div>
          <h2>Shop</h2>
          <Link to="/catalog">All hardware</Link>
          <Link to="/catalog?category=keyboards">Keyboards</Link>
          <Link to="/catalog?category=accessories">Desk gear</Link>
        </div>
        <div>
          <h2>Field notes</h2>
          <Link to="/account/orders">Order tracking</Link>
          <a href="mailto:hello@switchyard.dev">hello@switchyard.dev</a>
          <span>Mon–Fri / 09:00–17:00 PT</span>
        </div>
        <div className="site-footer__stamp">
          <span>ASSEMBLED WITH INTENT</span>
          <strong>SY</strong>
          <small>PORTLAND, OR</small>
        </div>
      </div>
      <div className="shell site-footer__base">
        <span>© 2026 Switchyard Input Works</span>
        <span>Built for long sessions. Rated for 80M presses.</span>
      </div>
    </footer>
  )
}

export function AppLayout() {
  const location = useLocation()

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [location.pathname])

  return (
    <>
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <Header />
      <main id="main-content">
        <Outlet />
      </main>
      <Footer />
      <CartDrawer />
    </>
  )
}

export function LoadingScreen({ label = 'Loading workspace' }: { label?: string }) {
  return (
    <div className="route-loader" role="status">
      <Loader className="spin" aria-hidden="true" />
      <span>{label}</span>
    </div>
  )
}

export function ProtectedRoute() {
  const { user, isLoading } = useAuth()
  const location = useLocation()
  if (isLoading) return <LoadingScreen label="Checking your session" />
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />
  return <Outlet />
}

export function AdminRoute() {
  const { user, isAdmin, isLoading } = useAuth()
  if (isLoading) return <LoadingScreen label="Checking access level" />
  if (!user) return <Navigate to="/login" replace />
  if (!isAdmin) return <Navigate to="/account" replace />
  return <Outlet />
}

export function ProductCard({ product }: { product: Product }) {
  const prices = product.variants.map((variant) => variant.price_cents)
  const price = prices.length ? Math.min(...prices) : 0
  const stock = product.variants.reduce((sum, variant) => sum + variant.stock, 0)

  return (
    <article className="product-card">
      <Link className="product-card__art" to={`/products/${product.slug}`}>
        {product.is_featured && <span className="product-card__flag">STAFF PICK</span>}
        <ProductArtwork product={product} />
      </Link>
      <div className="product-card__body">
        <div className="product-card__meta">
          <span>{product.category?.name ?? 'Hardware'}</span>
          <span className={stock > 0 ? 'stock-ok' : 'stock-out'}>
            {stock > 0 ? `${stock} in bay` : 'Sold out'}
          </span>
        </div>
        <h3>
          <Link to={`/products/${product.slug}`}>{product.name}</Link>
        </h3>
        <p>{product.subtitle}</p>
        <div className="product-card__foot">
          <strong>{price ? `From ${formatCurrency(price)}` : 'Configure'}</strong>
          <Link to={`/products/${product.slug}`} aria-label={`View ${product.name}`}>
            View build <ArrowRight size={16} />
          </Link>
        </div>
      </div>
    </article>
  )
}

export function SkeletonGrid({ count = 6 }: { count?: number }) {
  return (
    <div className="product-grid" aria-label="Loading products" aria-busy="true">
      {Array.from({ length: count }, (_, index) => (
        <div className="product-skeleton" key={index}>
          <div className="skeleton skeleton--art" />
          <div className="skeleton skeleton--line" />
          <div className="skeleton skeleton--line-short" />
        </div>
      ))}
    </div>
  )
}

export function StatePanel({
  title,
  message,
  action,
  kind = 'empty',
}: {
  title: string
  message: string
  action?: ReactNode
  kind?: 'empty' | 'error'
}) {
  return (
    <div className={clsx('state-panel', kind === 'error' && 'state-panel--error')}>
      {kind === 'error' ? <AlertTriangle aria-hidden="true" /> : <Search aria-hidden="true" />}
      <h2>{title}</h2>
      <p>{message}</p>
      {action}
    </div>
  )
}

export function QuantityControl({
  value,
  max,
  onChange,
  label,
}: {
  value: number
  max: number
  onChange: (value: number) => void
  label: string
}) {
  return (
    <div className="quantity-control">
      <button
        type="button"
        onClick={() => onChange(value - 1)}
        aria-label={`Decrease ${label} quantity`}
      >
        <Minus size={14} />
      </button>
      <span aria-live="polite">{value}</span>
      <button
        type="button"
        disabled={value >= max}
        onClick={() => onChange(value + 1)}
        aria-label={`Increase ${label} quantity`}
      >
        <Plus size={14} />
      </button>
    </div>
  )
}

function DrawerItem({ item }: { item: CartItem }) {
  const { setQuantity, removeItem, closeDrawer } = useCart()
  return (
    <li className="drawer-item">
      <div
        className="drawer-item__swatch"
        style={{ '--product-accent': safeAccent(item.accentColor) } as CSSProperties}
        aria-hidden="true"
      >
        <span />
      </div>
      <div className="drawer-item__info">
        <Link to={`/products/${item.productSlug}`} onClick={closeDrawer}>
          {item.productName}
        </Link>
        <p>{item.variant.name}</p>
        <span>{formatCurrency(item.variant.price_cents)}</span>
        <QuantityControl
          value={item.quantity}
          max={item.variant.stock}
          onChange={(quantity) => setQuantity(item.variant.id, quantity)}
          label={item.productName}
        />
      </div>
      <button
        type="button"
        className="drawer-item__remove"
        onClick={() => removeItem(item.variant.id)}
        aria-label={`Remove ${item.productName} from cart`}
      >
        <Trash2 size={17} />
      </button>
    </li>
  )
}

export function CartDrawer() {
  const { items, subtotalCents, isDrawerOpen, closeDrawer } = useCart()
  const closeButton = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!isDrawerOpen) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeButton.current?.focus()
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeDrawer()
    }
    window.addEventListener('keydown', handleKey)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKey)
    }
  }, [closeDrawer, isDrawerOpen])

  if (!isDrawerOpen) return null

  return (
    <div className="drawer-layer">
      <button
        type="button"
        className="drawer-backdrop"
        onClick={closeDrawer}
        aria-label="Close cart"
      />
      <aside className="cart-drawer" aria-modal="true" role="dialog" aria-labelledby="cart-title">
        <div className="cart-drawer__head">
          <div>
            <span className="eyebrow">YOUR LOADOUT</span>
            <h2 id="cart-title">Cart / {items.length}</h2>
          </div>
          <button ref={closeButton} type="button" onClick={closeDrawer} aria-label="Close cart">
            <X />
          </button>
        </div>
        {items.length ? (
          <>
            <ul className="cart-drawer__items">
              {items.map((item) => (
                <DrawerItem item={item} key={item.variant.id} />
              ))}
            </ul>
            <div className="cart-drawer__summary">
              <div>
                <span>Subtotal</span>
                <strong>{formatCurrency(subtotalCents)}</strong>
              </div>
              <p>Taxes and shipping are calculated at checkout.</p>
              <Link className="button button--primary button--full" to="/checkout" onClick={closeDrawer}>
                Secure checkout <ArrowRight size={18} />
              </Link>
              <Link className="button button--ghost button--full" to="/cart" onClick={closeDrawer}>
                Review cart
              </Link>
            </div>
          </>
        ) : (
          <div className="cart-drawer__empty">
            <span className="keycap-icon">Ø</span>
            <h3>Your cart is quiet.</h3>
            <p>Add a board, switch pack, or desk tool to start a build.</p>
            <Link className="button button--primary" to="/catalog" onClick={closeDrawer}>
              Browse hardware
            </Link>
          </div>
        )}
      </aside>
    </div>
  )
}

export function PageIntro({
  eyebrow,
  title,
  copy,
  aside,
}: {
  eyebrow: string
  title: string
  copy?: string
  aside?: ReactNode
}) {
  return (
    <header className="page-intro">
      <div>
        <span className="eyebrow">{eyebrow}</span>
        <h1>{title}</h1>
        {copy && <p>{copy}</p>}
      </div>
      {aside}
    </header>
  )
}

export function Field({
  label,
  error,
  hint,
  ...inputProps
}: InputHTMLAttributes<HTMLInputElement> & {
  label: string
  error?: string
  hint?: string
}) {
  const id = inputProps.id ?? inputProps.name
  return (
    <label className="field" htmlFor={id}>
      <span>{label}</span>
      <input
        {...inputProps}
        id={id}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
      />
      {hint && !error && (
        <small id={`${id}-hint`} className="field__hint">
          {hint}
        </small>
      )}
      {error && (
        <small id={`${id}-error`} className="field__error">
          {error}
        </small>
      )}
    </label>
  )
}

export function StatusBadge({ status }: { status: string }) {
  const normalized = status.toLowerCase().replaceAll(' ', '-')
  return <span className={`status-badge status-badge--${normalized}`}>{status}</span>
}

export function AdminShell() {
  return (
    <div className="admin-layout shell">
      <aside className="admin-nav">
        <div className="admin-nav__title">
          <Shield size={18} />
          <span>CONTROL BAY</span>
        </div>
        <nav aria-label="Admin navigation">
          <NavLink end to="/admin">
            Overview <ChevronRight size={15} />
          </NavLink>
          <NavLink to="/admin/products">
            Products <ChevronRight size={15} />
          </NavLink>
          <NavLink to="/admin/categories">
            Categories <ChevronRight size={15} />
          </NavLink>
          <NavLink to="/admin/orders">
            Orders <ChevronRight size={15} />
          </NavLink>
        </nav>
      </aside>
      <section className="admin-workspace">
        <Outlet />
      </section>
    </div>
  )
}
