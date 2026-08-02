/* eslint-disable react/only-export-components */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useState,
  type ReactNode,
} from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, setCsrfToken } from './api'
import type { CartItem, EntityId, Product, ProductVariant, Session, User } from './types'

type AuthContextValue = {
  user: User | null
  isAdmin: boolean
  isLoading: boolean
  error: Error | null
  login: (input: { email: string; password: string }) => Promise<Session>
  register: (input: { name: string; email: string; password: string }) => Promise<Session>
  logout: () => Promise<void>
  refresh: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const sessionQuery = useQuery({
    queryKey: ['session'],
    queryFn: api.auth.session,
    retry: false,
    staleTime: 60_000,
  })

  useEffect(() => {
    setCsrfToken(sessionQuery.data?.csrf_token ?? null)
  }, [sessionQuery.data?.csrf_token])

  const loginMutation = useMutation({
    mutationFn: api.auth.login,
    onSuccess: (session) => {
      setCsrfToken(session.csrf_token)
      queryClient.setQueryData(['session'], session)
    },
  })
  const registerMutation = useMutation({
    mutationFn: api.auth.register,
    onSuccess: (session) => {
      setCsrfToken(session.csrf_token)
      queryClient.setQueryData(['session'], session)
    },
  })
  const logoutMutation = useMutation({
    mutationFn: api.auth.logout,
    onSuccess: () => {
      setCsrfToken(null)
      queryClient.setQueryData(['session'], { user: null, csrf_token: null } satisfies Session)
      queryClient.removeQueries({ queryKey: ['me'] })
    },
  })

  const refresh = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ['session'] })
  }, [queryClient])

  const user = sessionQuery.data?.user ?? null
  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAdmin: Boolean(user?.is_admin || user?.role === 'admin'),
      isLoading: sessionQuery.isPending,
      error: sessionQuery.error,
      login: loginMutation.mutateAsync,
      register: registerMutation.mutateAsync,
      logout: logoutMutation.mutateAsync,
      refresh,
    }),
    [
      loginMutation.mutateAsync,
      logoutMutation.mutateAsync,
      refresh,
      registerMutation.mutateAsync,
      sessionQuery.error,
      sessionQuery.isPending,
      user,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}

export const CART_STORAGE_KEY = 'switchyard-cart-v1'

export type CartState = {
  items: CartItem[]
}

export type CartAction =
  | { type: 'add'; item: CartItem }
  | { type: 'setQuantity'; variantId: EntityId; quantity: number }
  | { type: 'remove'; variantId: EntityId }
  | { type: 'clear' }

export function cartReducer(state: CartState, action: CartAction): CartState {
  switch (action.type) {
    case 'add': {
      const existing = state.items.find((item) => item.variant.id === action.item.variant.id)
      if (!existing) return { items: [...state.items, action.item] }
      return {
        items: state.items.map((item) =>
          item.variant.id === action.item.variant.id
            ? {
                ...item,
                quantity: Math.min(item.variant.stock, item.quantity + action.item.quantity),
              }
            : item,
        ),
      }
    }
    case 'setQuantity':
      if (action.quantity <= 0) {
        return {
          items: state.items.filter((item) => item.variant.id !== action.variantId),
        }
      }
      return {
        items: state.items.map((item) =>
          item.variant.id === action.variantId
            ? { ...item, quantity: Math.min(item.variant.stock, action.quantity) }
            : item,
        ),
      }
    case 'remove':
      return { items: state.items.filter((item) => item.variant.id !== action.variantId) }
    case 'clear':
      return { items: [] }
  }
}

export function loadStoredCart(): CartState {
  if (typeof window === 'undefined') return { items: [] }
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY)
    if (!raw) return { items: [] }
    const parsed = JSON.parse(raw) as Partial<CartState>
    return { items: Array.isArray(parsed.items) ? parsed.items : [] }
  } catch {
    return { items: [] }
  }
}

type CartContextValue = {
  items: CartItem[]
  itemCount: number
  subtotalCents: number
  isDrawerOpen: boolean
  addItem: (product: Product, variant: ProductVariant, quantity?: number) => void
  setQuantity: (variantId: EntityId, quantity: number) => void
  removeItem: (variantId: EntityId) => void
  clearCart: () => void
  openDrawer: () => void
  closeDrawer: () => void
}

const CartContext = createContext<CartContextValue | null>(null)

export function CartProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(cartReducer, undefined, loadStoredCart)
  const [isDrawerOpen, setDrawerOpen] = useState(false)

  useEffect(() => {
    window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(state))
  }, [state])

  const addItem = useCallback(
    (product: Product, variant: ProductVariant, quantity = 1) => {
      dispatch({
        type: 'add',
        item: {
          productId: product.id,
          productSlug: product.slug,
          productName: product.name,
          productSubtitle: product.subtitle,
          accentColor: product.accent_color,
          variant,
          quantity: Math.min(variant.stock, Math.max(1, quantity)),
        },
      })
      setDrawerOpen(true)
    },
    [],
  )

  const value = useMemo<CartContextValue>(
    () => ({
      items: state.items,
      itemCount: state.items.reduce((total, item) => total + item.quantity, 0),
      subtotalCents: state.items.reduce(
        (total, item) => total + item.variant.price_cents * item.quantity,
        0,
      ),
      isDrawerOpen,
      addItem,
      setQuantity: (variantId, quantity) =>
        dispatch({ type: 'setQuantity', variantId, quantity }),
      removeItem: (variantId) => dispatch({ type: 'remove', variantId }),
      clearCart: () => dispatch({ type: 'clear' }),
      openDrawer: () => setDrawerOpen(true),
      closeDrawer: () => setDrawerOpen(false),
    }),
    [addItem, isDrawerOpen, state.items],
  )

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

export function useCart() {
  const context = useContext(CartContext)
  if (!context) throw new Error('useCart must be used inside CartProvider')
  return context
}

type ToastKind = 'success' | 'error' | 'info'
type Toast = { id: number; message: string; kind: ToastKind }
type ToastContextValue = {
  showToast: (message: string, kind?: ToastKind) => void
}

const ToastContext = createContext<ToastContextValue | null>(null)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])

  const showToast = useCallback((message: string, kind: ToastKind = 'success') => {
    const id = Date.now() + Math.random()
    setToasts((current) => [...current, { id, message, kind }])
    window.setTimeout(() => {
      setToasts((current) => current.filter((toast) => toast.id !== id))
    }, 4200)
  }, [])

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div className="toast-region" aria-live="polite" aria-atomic="false">
        {toasts.map((toast) => (
          <div className={`toast toast--${toast.kind}`} key={toast.id} role="status">
            <span className="toast__light" aria-hidden="true" />
            {toast.message}
            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={() =>
                setToasts((current) => current.filter((item) => item.id !== toast.id))
              }
            >
              ×
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const context = useContext(ToastContext)
  if (!context) throw new Error('useToast must be used inside ToastProvider')
  return context
}
