/* eslint-disable react/only-export-components */
import { useEffect, useState, type ReactNode } from 'react'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { useMutation, useQuery } from '@tanstack/react-query'
import {
  ArrowRight,
  Check,
  ChevronRight,
  ClipboardCheck,
  Clock3,
  KeyRound,
  LockKeyhole,
  MapPin,
  Package,
  ShieldCheck,
  Terminal,
  Truck,
  UserRound,
} from 'lucide-react'
import {
  Link,
  NavLink,
  Outlet,
  useLocation,
  useNavigate,
  useParams,
} from 'react-router'
import { api, getErrorMessage } from './api'
import {
  Field,
  formatCurrency,
  PageIntro,
  StatePanel,
  StatusBadge,
  Wordmark,
} from './components'
import { useAuth, useCart, useToast } from './contexts'
import type { Order } from './types'

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
  password: z.string().min(8, 'Password must be at least 8 characters.'),
})

export const registerSchema = loginSchema.extend({
  name: z.string().trim().min(2, 'Enter your full name.').max(80, 'Name is too long.'),
})

type LoginInput = z.infer<typeof loginSchema>
type RegisterInput = z.infer<typeof registerSchema>

function AuthFrame({
  title,
  copy,
  children,
}: {
  title: string
  copy: string
  children: ReactNode
}) {
  return (
    <div className="auth-page">
      <section className="auth-panel">
        <Link to="/" className="auth-panel__logo">
          <Wordmark />
        </Link>
        <div className="auth-panel__diagram" aria-hidden="true">
          <div className="auth-code">
            <span>$ switchyard auth --secure</span>
            <span className="auth-code__success">✓ encrypted session ready</span>
            <span>profile: developer</span>
          </div>
          <div className="auth-key-grid">
            {['ESC', '⌘', 'K', 'AUTH', '↵', '✓'].map((key) => (
              <span key={key}>{key}</span>
            ))}
          </div>
        </div>
        <div className="auth-panel__quote">
          <p>“The shortest distance between an idea and working software is a keyboard you trust.”</p>
          <span>SWITCHYARD FIELD MANUAL / P. 07</span>
        </div>
      </section>
      <section className="auth-form-wrap">
        <div className="auth-form">
          <span className="eyebrow">SECURE ACCESS</span>
          <h1>{title}</h1>
          <p>{copy}</p>
          {children}
        </div>
      </section>
    </div>
  )
}

export function LoginPage() {
  const { login, user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [serverError, setServerError] = useState('')
  const from = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  })

  useEffect(() => {
    if (user) navigate(from || '/account', { replace: true })
  }, [from, navigate, user])

  async function onSubmit(values: LoginInput) {
    setServerError('')
    try {
      await login(values)
      navigate(from || '/account', { replace: true })
    } catch (error) {
      setServerError(getErrorMessage(error))
    }
  }

  return (
    <AuthFrame title="Welcome back." copy="Sign in to manage orders, profile details, and checkout.">
      <form className="stack-form" onSubmit={handleSubmit(onSubmit)} noValidate>
        <Field
          label="Email address"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          error={errors.email?.message}
          {...register('email')}
        />
        <Field
          label="Password"
          type="password"
          autoComplete="current-password"
          placeholder="8+ characters"
          error={errors.password?.message}
          {...register('password')}
        />
        {serverError && (
          <div className="form-alert" role="alert">
            <LockKeyhole size={17} /> {serverError}
          </div>
        )}
        <button className="button button--primary button--full" type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Authenticating…' : 'Sign in'} <ArrowRight size={18} />
        </button>
      </form>
      <p className="auth-switch">
        New to Switchyard? <Link to="/register">Create an account</Link>
      </p>
    </AuthFrame>
  )
}

export function RegisterPage() {
  const { register: createAccount, user } = useAuth()
  const navigate = useNavigate()
  const [serverError, setServerError] = useState('')
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: '', email: '', password: '' },
  })

  useEffect(() => {
    if (user) navigate('/account', { replace: true })
  }, [navigate, user])

  async function onSubmit(values: RegisterInput) {
    setServerError('')
    try {
      await createAccount(values)
      navigate('/account', { replace: true })
    } catch (error) {
      setServerError(getErrorMessage(error))
    }
  }

  return (
    <AuthFrame
      title="Create your operator ID."
      copy="Save addresses, track builds, and move through checkout faster."
    >
      <form className="stack-form" onSubmit={handleSubmit(onSubmit)} noValidate>
        <Field
          label="Full name"
          autoComplete="name"
          placeholder="Ada Lovelace"
          error={errors.name?.message}
          {...register('name')}
        />
        <Field
          label="Email address"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          error={errors.email?.message}
          {...register('email')}
        />
        <Field
          label="Password"
          type="password"
          autoComplete="new-password"
          placeholder="8+ characters"
          hint="Use at least 8 characters."
          error={errors.password?.message}
          {...register('password')}
        />
        {serverError && (
          <div className="form-alert" role="alert">
            <LockKeyhole size={17} /> {serverError}
          </div>
        )}
        <button className="button button--primary button--full" type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Creating account…' : 'Create account'} <ArrowRight size={18} />
        </button>
        <p className="form-fineprint">
          By creating an account, you agree to use your keyboard for good.
        </p>
      </form>
      <p className="auth-switch">
        Already have an account? <Link to="/login">Sign in</Link>
      </p>
    </AuthFrame>
  )
}

export function AccountShell() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  async function signOut() {
    await logout()
    navigate('/')
  }

  return (
    <div className="shell page account-layout">
      <aside className="account-nav">
        <div className="account-nav__operator">
          <span>{user?.name.charAt(0).toUpperCase()}</span>
          <div>
            <strong>{user?.name}</strong>
            <small>{user?.email}</small>
          </div>
        </div>
        <nav aria-label="Account navigation">
          <NavLink end to="/account">
            <UserRound size={17} /> Profile
          </NavLink>
          <NavLink to="/account/orders">
            <Package size={17} /> Orders
          </NavLink>
          <button type="button" onClick={signOut}>
            <KeyRound size={17} /> Sign out
          </button>
        </nav>
      </aside>
      <section className="account-workspace">
        <Outlet />
      </section>
    </div>
  )
}

const profileSchema = z.object({
  name: z.string().trim().min(2, 'Enter your full name.'),
  email: z.string().trim().email('Enter a valid email address.'),
})
type ProfileInput = z.infer<typeof profileSchema>

export function ProfilePage() {
  const { refresh } = useAuth()
  const { showToast } = useToast()
  const profile = useQuery({ queryKey: ['me', 'profile'], queryFn: api.me.profile })
  const update = useMutation({ mutationFn: api.me.update })
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ProfileInput>({
    resolver: zodResolver(profileSchema),
    defaultValues: { name: '', email: '' },
  })

  useEffect(() => {
    if (profile.data) reset({ name: profile.data.name, email: profile.data.email })
  }, [profile.data, reset])

  async function onSubmit(values: ProfileInput) {
    try {
      await update.mutateAsync({ name: values.name })
      await refresh()
      showToast('Profile changes saved.')
    } catch (error) {
      showToast(getErrorMessage(error), 'error')
    }
  }

  return (
    <>
      <PageIntro
        eyebrow="ACCOUNT / OPERATOR"
        title="Profile settings"
        copy="Keep your dispatch details current."
      />
      {profile.isError ? (
        <StatePanel
          kind="error"
          title="Profile data is unavailable."
          message={getErrorMessage(profile.error)}
        />
      ) : (
        <form className="profile-card" onSubmit={handleSubmit(onSubmit)} noValidate>
          <div className="profile-card__head">
            <Terminal size={21} />
            <div>
              <h2>Operator record</h2>
              <p>Used for account notices and order confirmation.</p>
            </div>
          </div>
          <Field
            label="Full name"
            autoComplete="name"
            disabled={profile.isPending}
            error={errors.name?.message}
            {...register('name')}
          />
          <Field
            label="Email address (account ID)"
            type="email"
            autoComplete="email"
            readOnly
            hint="Email changes are not supported."
            error={errors.email?.message}
            {...register('email')}
          />
          <button className="button button--primary" type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Saving…' : 'Save changes'}
          </button>
        </form>
      )}
    </>
  )
}

function orderLabel(order: Order) {
  return order.order_number || `SY-${String(order.id).padStart(6, '0')}`
}

export function OrdersPage() {
  const orders = useQuery({ queryKey: ['me', 'orders'], queryFn: api.me.orders })

  return (
    <>
      <PageIntro
        eyebrow="ACCOUNT / DISPATCH LOG"
        title="Order history"
        copy="Build status, receipts, and configuration records."
      />
      {orders.isPending ? (
        <div className="order-list" aria-busy="true">
          {[1, 2, 3].map((item) => (
            <div className="skeleton skeleton--order" key={item} />
          ))}
        </div>
      ) : orders.isError ? (
        <StatePanel
          kind="error"
          title="Order history could not be loaded."
          message={getErrorMessage(orders.error)}
        />
      ) : !orders.data.length ? (
        <StatePanel
          title="No dispatches recorded."
          message="Your completed checkouts will appear here."
          action={
            <Link className="button button--secondary" to="/catalog">
              Browse the catalog
            </Link>
          }
        />
      ) : (
        <div className="order-list">
          {orders.data.map((order) => (
            <Link className="order-card" to={`/account/orders/${order.id}`} key={order.id}>
              <div className="order-card__icon"><Package /></div>
              <div>
                <span className="eyebrow">ORDER {orderLabel(order)}</span>
                <h2>{new Date(order.created_at).toLocaleDateString('en-US', { dateStyle: 'medium' })}</h2>
                <p>
                  {order.item_count ?? 0} line {(order.item_count ?? 0) === 1 ? 'item' : 'items'}
                </p>
              </div>
              <StatusBadge status={order.status} />
              <strong>{formatCurrency(order.total_cents)}</strong>
              <ChevronRight />
            </Link>
          ))}
        </div>
      )}
    </>
  )
}

export function OrderDetailPage() {
  const { id = '' } = useParams()
  const order = useQuery({
    queryKey: ['me', 'orders', id],
    queryFn: () => api.me.order(id),
    enabled: Boolean(id),
  })

  if (order.isPending) {
    return <div className="skeleton skeleton--panel" aria-label="Loading order" />
  }
  if (order.isError || !order.data) {
    return (
      <StatePanel
        kind="error"
        title="Order record not found."
        message={getErrorMessage(order.error)}
        action={<Link className="button button--secondary" to="/account/orders">Back to orders</Link>}
      />
    )
  }

  const data = order.data
  return (
    <>
      <Link className="back-link" to="/account/orders">← All orders</Link>
      <PageIntro
        eyebrow={`ORDER / ${orderLabel(data)}`}
        title="Dispatch record"
        copy={`Placed ${new Date(data.created_at).toLocaleDateString('en-US', { dateStyle: 'long' })}`}
        aside={<StatusBadge status={data.status} />}
      />
      <div className="order-detail-grid">
        <section className="order-detail-card">
          <h2>Configured items</h2>
          <ul className="order-detail-lines">
            {data.items.map((item, index) => {
              const productName = item.product_name || 'Switchyard hardware'
              const variantName = item.variant_name || item.sku || 'Configured variant'
              return (
                <li key={item.id ?? index}>
                  <span className="keycap-mini">{item.quantity}×</span>
                  <div><strong>{productName}</strong><small>{variantName}</small></div>
                  <span>{formatCurrency((item.subtotal_cents ?? item.unit_price_cents * item.quantity))}</span>
                </li>
              )
            })}
          </ul>
          <dl className="order-totals">
            <div><dt>Subtotal</dt><dd>{formatCurrency(data.subtotal_cents ?? data.total_cents)}</dd></div>
            <div><dt>Shipping</dt><dd>{formatCurrency(data.shipping_cents ?? 0)}</dd></div>
            <div><dt>Total</dt><dd>{formatCurrency(data.total_cents)}</dd></div>
          </dl>
        </section>
        <aside className="order-detail-card">
          <h2><MapPin size={18} /> Ship to</h2>
          <address>
            <strong>{data.shipping_name}</strong>
            <span>{data.shipping_address1}</span>
            {data.shipping_address2 && <span>{data.shipping_address2}</span>}
            <span>
              {data.shipping_city}
              {data.shipping_state ? `, ${data.shipping_state}` : ''}{' '}
              {data.shipping_postal_code}
            </span>
            <span>{data.shipping_country}</span>
          </address>
          <div className="dispatch-status">
            <Clock3 size={19} />
            <div>
              <strong>Current status</strong>
              <span>{data.status}</span>
            </div>
          </div>
        </aside>
      </div>
    </>
  )
}

export const checkoutSchema = z.object({
  shipping_name: z.string().trim().min(2, 'Enter the recipient name.'),
  shipping_email: z.string().trim().email('Enter a valid email address.'),
  shipping_address1: z.string().trim().min(5, 'Enter a street address.'),
  shipping_address2: z.string().trim().optional(),
  shipping_city: z.string().trim().min(2, 'Enter a city.'),
  shipping_state: z.string().trim().optional(),
  shipping_postal_code: z.string().trim().min(3, 'Enter a valid postal code.'),
  shipping_country: z.string().trim().min(2, 'Enter a country.'),
})

type CheckoutInput = z.infer<typeof checkoutSchema>

export function CheckoutPage() {
  const { user } = useAuth()
  const { items, subtotalCents, clearCart } = useCart()
  const navigate = useNavigate()
  const [serverError, setServerError] = useState('')
  const checkout = useMutation({ mutationFn: api.checkout })
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<CheckoutInput>({
    resolver: zodResolver(checkoutSchema),
    defaultValues: {
      shipping_name: user?.name ?? '',
      shipping_email: user?.email ?? '',
      shipping_address1: '',
      shipping_address2: '',
      shipping_city: '',
      shipping_state: '',
      shipping_postal_code: '',
      shipping_country: 'United States',
    },
  })

  async function onSubmit(values: CheckoutInput) {
    setServerError('')
    try {
      const order = await checkout.mutateAsync({
        ...values,
        items: items.map((item) => ({
          variant_id: item.variant.id,
          quantity: item.quantity,
        })),
      })
      clearCart()
      navigate(`/order-success/${order.id}`, { replace: true, state: { order } })
    } catch (error) {
      setServerError(getErrorMessage(error))
    }
  }

  if (!items.length) {
    return (
      <div className="shell page">
        <StatePanel
          title="Checkout queue is empty."
          message="Add at least one configured item before checkout."
          action={<Link className="button button--primary" to="/catalog">Browse hardware</Link>}
        />
      </div>
    )
  }

  return (
    <div className="shell page checkout-page">
      <PageIntro
        eyebrow="CHECKOUT / SECURE CHANNEL"
        title="Dispatch details"
        copy="Confirm where this build should land."
        aside={<span className="secure-label"><ShieldCheck size={17} /> SESSION ENCRYPTED</span>}
      />
      <form className="checkout-grid" onSubmit={handleSubmit(onSubmit)} noValidate>
        <section className="checkout-form">
          <div className="form-section-title">
            <span>01</span>
            <div><h2>Contact</h2><p>For confirmation and delivery updates.</p></div>
          </div>
          <div className="form-grid">
            <Field
              label="Recipient name"
              autoComplete="name"
              error={errors.shipping_name?.message}
              {...register('shipping_name')}
            />
            <Field
              label="Email address"
              type="email"
              autoComplete="email"
              error={errors.shipping_email?.message}
              {...register('shipping_email')}
            />
          </div>
          <div className="form-section-title">
            <span>02</span>
            <div><h2>Shipping address</h2><p>Ground shipping is free over $150.</p></div>
          </div>
          <div className="form-grid">
            <Field
              className="span-2"
              label="Street address"
              autoComplete="shipping address-line1"
              error={errors.shipping_address1?.message}
              {...register('shipping_address1')}
            />
            <Field
              className="span-2"
              label="Apartment, suite, etc. (optional)"
              autoComplete="shipping address-line2"
              error={errors.shipping_address2?.message}
              {...register('shipping_address2')}
            />
            <Field
              label="City"
              autoComplete="shipping address-level2"
              error={errors.shipping_city?.message}
              {...register('shipping_city')}
            />
            <Field
              label="State / region (optional)"
              autoComplete="shipping address-level1"
              error={errors.shipping_state?.message}
              {...register('shipping_state')}
            />
            <Field
              label="Postal code"
              autoComplete="shipping postal-code"
              error={errors.shipping_postal_code?.message}
              {...register('shipping_postal_code')}
            />
            <Field
              label="Country"
              autoComplete="shipping country-name"
              error={errors.shipping_country?.message}
              {...register('shipping_country')}
            />
          </div>
          {serverError && <div className="form-alert" role="alert">{serverError}</div>}
        </section>
        <aside className="checkout-summary">
          <span className="eyebrow">FINAL READOUT</span>
          <h2>Your build</h2>
          <ul>
            {items.map((item) => (
              <li key={item.variant.id}>
                <span className="keycap-mini">{item.quantity}×</span>
                <div><strong>{item.productName}</strong><small>{item.variant.name}</small></div>
                <span>{formatCurrency(item.variant.price_cents * item.quantity)}</span>
              </li>
            ))}
          </ul>
          <dl>
            <div><dt>Subtotal</dt><dd>{formatCurrency(subtotalCents)}</dd></div>
            <div><dt>Shipping</dt><dd>{subtotalCents >= 15000 ? 'FREE' : 'Calculated'}</dd></div>
            <div><dt>Total</dt><dd>{formatCurrency(subtotalCents)}</dd></div>
          </dl>
          <button className="button button--primary button--full" type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Placing order…' : 'Place order'} <ArrowRight size={18} />
          </button>
          <p><LockKeyhole size={14} /> Your account session protects this checkout.</p>
        </aside>
      </form>
    </div>
  )
}

export function OrderSuccessPage() {
  const { id = '' } = useParams()
  const location = useLocation()
  const initialOrder = (location.state as { order?: Order } | null)?.order
  const order = useQuery({
    queryKey: ['me', 'orders', id],
    queryFn: () => api.me.order(id),
    initialData: initialOrder,
    enabled: Boolean(id),
  })

  return (
    <div className="shell success-page">
      <div className="success-page__signal">
        <ClipboardCheck />
        <span>ORDER ACCEPTED</span>
      </div>
      <span className="eyebrow">DISPATCH QUEUE / CONFIRMED</span>
      <h1>Your build is in motion.</h1>
      <p>
        Confirmation is headed to {order.data?.shipping_email ?? 'your inbox'}. We will send
        tracking when the workshop hands it to the carrier.
      </p>
      <div className="success-page__order">
        <span>ORDER</span>
        <strong>{order.data ? orderLabel(order.data) : `SY-${id}`}</strong>
        {order.data && <StatusBadge status={order.data.status} />}
      </div>
      <div className="success-page__timeline">
        <span className="active"><Check /> Confirmed</span>
        <i />
        <span><Package /> Bench prep</span>
        <i />
        <span><Truck /> Dispatched</span>
      </div>
      <div className="success-page__actions">
        <Link className="button button--primary" to={`/account/orders/${id}`}>
          View order <ArrowRight size={18} />
        </Link>
        <Link className="button button--secondary" to="/catalog">Continue browsing</Link>
      </div>
    </div>
  )
}
