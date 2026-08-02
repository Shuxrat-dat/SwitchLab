import type {
  AdminDashboard,
  AdminDashboardDto,
  AdminOrderListDto,
  AdminOrderSummaryDto,
  BackendProductInputDto,
  Category,
  CategoryInput,
  CheckoutDto,
  CheckoutPayload,
  EntityId,
  JsonObject,
  JsonValue,
  Order,
  OrderDto,
  OrderListDto,
  OrderSummaryDto,
  Product,
  ProductDetailDto,
  ProductInput,
  ProductList,
  ProductPageDto,
  ProductSummaryDto,
  ProductVariant,
  ProductVariantDto,
  Session,
  User,
} from './types'

export class ApiError extends Error {
  status: number
  details: unknown

  constructor(message: string, status: number, details?: unknown) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.details = details
  }
}

let csrfToken: string | null = null

export function setCsrfToken(token: string | null) {
  csrfToken = token
}

type RequestOptions = Omit<RequestInit, 'body'> & {
  body?: unknown
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers = new Headers(options.headers)
  if (options.body !== undefined) headers.set('Content-Type', 'application/json')
  if (csrfToken && options.method && options.method !== 'GET') {
    headers.set('X-CSRF-Token', csrfToken)
  }

  const response = await fetch(`/api${path}`, {
    ...options,
    credentials: 'include',
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  })

  if (response.status === 204) return undefined as T

  const contentType = response.headers.get('content-type') ?? ''
  const data: unknown = contentType.includes('application/json')
    ? await response.json()
    : await response.text()

  if (!response.ok) {
    const record = isObject(data) ? data : null
    const message =
      (typeof record?.message === 'string' && record.message) ||
      (typeof record?.error === 'string' && record.error) ||
      `Request failed with status ${response.status}`
    throw new ApiError(message, response.status, data)
  }

  return data as T
}

function queryString(params: Record<string, string | number | boolean | undefined>) {
  const query = new URLSearchParams()
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== '') query.set(key, String(value))
  })
  const value = query.toString()
  return value ? `?${value}` : ''
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function jsonObject(value: JsonValue | undefined): JsonObject {
  return isObject(value) ? (value as JsonObject) : {}
}

function attribute(
  attributes: JsonObject,
  keys: string[],
  fallback: string,
) {
  for (const key of keys) {
    const value = attributes[key]
    if (typeof value === 'string' && value.trim()) return value.trim()
  }
  return fallback
}

const ACCENTS = ['#2957FF', '#D7A441', '#FF5C4D', '#1C7C54', '#7857C6', '#218A9A']

export function stableAccent(slug: string) {
  let hash = 0
  for (const character of slug) hash = (hash * 31 + character.charCodeAt(0)) >>> 0
  return ACCENTS[hash % ACCENTS.length]
}

function derivedSubtitle(description: string) {
  const firstSentence = description.trim().split(/(?<=[.!?])\s/, 1)[0] ?? ''
  if (firstSentence.length <= 92) return firstSentence
  return `${firstSentence.slice(0, 89).trimEnd()}…`
}

export function normalizeVariant(dto: ProductVariantDto): ProductVariant {
  const attributes = jsonObject(dto.attributes)
  return {
    id: dto.id,
    name: dto.name,
    sku: dto.sku,
    price_cents: dto.price_cents,
    stock: dto.stock,
    attributes,
    layout: attribute(attributes, ['layout', 'format', 'form_factor'], 'Universal'),
    switch_type: attribute(
      attributes,
      ['switch_type', 'switch', 'switches'],
      'Configurable',
    ),
    color: attribute(attributes, ['color', 'finish', 'case_color'], 'Workshop finish'),
  }
}

export function normalizeProductSummary(dto: ProductSummaryDto): Product {
  return {
    id: dto.id,
    name: dto.name,
    slug: dto.slug,
    description: dto.description,
    subtitle: derivedSubtitle(dto.description),
    accent_color: stableAccent(dto.slug),
    is_featured: dto.featured,
    price_cents: dto.price_cents,
    image_url: dto.image_url,
    gallery: [],
    specs: {},
    category: dto.category,
    created_at: dto.created_at,
    is_summary: true,
    variants: [
      {
        id: `summary:${dto.id}`,
        name: 'Catalog price',
        sku: `SUMMARY-${dto.slug}`,
        price_cents: dto.price_cents,
        stock: dto.total_stock,
        attributes: {},
        layout: 'View configurations',
        switch_type: 'View configurations',
        color: 'View configurations',
        synthetic: true,
      },
    ],
  }
}

export function normalizeProductDetail(dto: ProductDetailDto): Product {
  const sourceSpecs = jsonObject(dto.specs)
  const subtitle =
    typeof sourceSpecs.subtitle === 'string' && sourceSpecs.subtitle.trim()
      ? sourceSpecs.subtitle.trim()
      : derivedSubtitle(dto.description)
  const accent =
    typeof sourceSpecs.accent_color === 'string' &&
    /^#[\da-f]{3,8}$/i.test(sourceSpecs.accent_color)
      ? sourceSpecs.accent_color
      : stableAccent(dto.slug)
  const { subtitle: _subtitle, accent_color: _accent, ...visibleSpecs } = sourceSpecs
  void _subtitle
  void _accent

  return {
    id: dto.id,
    name: dto.name,
    slug: dto.slug,
    description: dto.description,
    subtitle,
    accent_color: accent,
    is_featured: dto.featured,
    price_cents: dto.price_cents,
    image_url: dto.image_url,
    gallery: Array.isArray(dto.gallery) ? dto.gallery : [],
    specs: visibleSpecs,
    category: dto.category,
    variants: dto.variants.map(normalizeVariant),
    created_at: dto.created_at,
    updated_at: dto.updated_at,
  }
}

function shippingFields(value: JsonValue) {
  const shipping = jsonObject(value)
  const text = (key: string) =>
    typeof shipping[key] === 'string' ? (shipping[key] as string) : undefined
  return {
    shipping_name: text('full_name'),
    shipping_email: text('email'),
    shipping_address1: text('address_line1'),
    shipping_address2: text('address_line2') ?? null,
    shipping_city: text('city'),
    shipping_state: text('state'),
    shipping_postal_code: text('postal_code'),
    shipping_country: text('country'),
  }
}

export function normalizeOrderDetail(dto: OrderDto): Order {
  return {
    id: dto.id,
    order_number: dto.order_number,
    status: dto.status,
    subtotal_cents: dto.subtotal_cents,
    shipping_cents: dto.shipping_cents,
    total_cents: dto.total_cents,
    ...shippingFields(dto.shipping),
    items: dto.items.map((item) => ({
      id: item.id,
      product_name: item.product_name,
      variant_name: item.variant_name,
      sku: item.sku,
      unit_price_cents: item.unit_price_cents,
      quantity: item.quantity,
      subtotal_cents: item.line_total_cents,
    })),
    item_count: dto.items.length,
    created_at: dto.created_at,
    updated_at: dto.updated_at,
  }
}

export function normalizeOrderSummary(dto: OrderSummaryDto): Order {
  return {
    id: dto.id,
    order_number: dto.order_number,
    status: dto.status,
    total_cents: dto.total_cents,
    item_count: dto.item_count,
    items: [],
    created_at: dto.created_at,
    updated_at: dto.updated_at,
  }
}

export function normalizeAdminOrder(dto: AdminOrderSummaryDto): Order {
  return {
    ...normalizeOrderSummary(dto),
    user: dto.customer,
  }
}

export function normalizeDashboard(dto: AdminDashboardDto): AdminDashboard {
  return {
    total_revenue_cents: dto.paid_revenue_cents,
    total_orders: dto.orders,
    total_products: dto.products,
    total_customers: dto.users,
    low_stock_count: dto.low_stock_variants,
    recent_orders: [],
  }
}

export function toBackendProductInput(input: ProductInput): BackendProductInputDto {
  const variants = input.variants
    .filter((variant) => !variant.synthetic && !String(variant.id ?? '').startsWith('summary:'))
    .map((variant) => ({
      ...(variant.id === undefined ? {} : { id: variant.id }),
      name: variant.name,
      sku: variant.sku,
      price_cents: Number(variant.price_cents),
      stock: Number(variant.stock),
      attributes: {
        ...(variant.attributes ?? {}),
        layout: variant.layout || 'Universal',
        switch_type: variant.switch_type || 'Configurable',
        color: variant.color || 'Workshop finish',
      },
    }))
  if (!variants.length) {
    throw new ApiError('A product must include at least one real variant.', 400)
  }
  const price = input.price_cents ?? Math.min(...variants.map((variant) => variant.price_cents))
  return {
    category_id: input.category_id,
    name: input.name,
    slug: input.slug,
    description: input.description,
    price_cents: price,
    featured: input.is_featured,
    image_url: input.image_url?.trim() || 'local://switchyard-artwork',
    gallery: input.gallery ?? [],
    specs: {
      ...input.specs,
      subtitle: input.subtitle,
      accent_color: input.accent_color,
    },
    variants,
  }
}

export function toCheckoutDto(payload: CheckoutPayload): CheckoutDto {
  if (payload.items.some((item) => String(item.variant_id).startsWith('summary:'))) {
    throw new ApiError('Choose a real product configuration before checkout.', 400)
  }
  return {
    items: payload.items,
    shipping: {
      full_name: payload.shipping_name,
      email: payload.shipping_email,
      address_line1: payload.shipping_address1,
      ...(payload.shipping_address2 ? { address_line2: payload.shipping_address2 } : {}),
      city: payload.shipping_city,
      ...(payload.shipping_state ? { state: payload.shipping_state } : {}),
      postal_code: payload.shipping_postal_code,
      country: payload.shipping_country,
    },
  }
}

export type ProductQuery = {
  search?: string
  category?: string
  sort?: string
  featured?: boolean
  limit?: number
  offset?: number
}

export const api = {
  categories: {
    list: () => request<Category[]>('/categories'),
  },
  products: {
    list: async (params: ProductQuery = {}): Promise<ProductList> => {
      const safeParams = {
        ...params,
        sort: params.sort === 'name_asc' ? 'featured' : params.sort,
      }
      const page = await request<ProductPageDto>(`/products${queryString(safeParams)}`)
      return { ...page, items: page.items.map(normalizeProductSummary) }
    },
    detail: async (slug: string) =>
      normalizeProductDetail(
        await request<ProductDetailDto>(`/products/${encodeURIComponent(slug)}`),
      ),
  },
  auth: {
    session: () => request<Session>('/auth/session'),
    login: (input: { email: string; password: string }) =>
      request<Session>('/auth/login', { method: 'POST', body: input }),
    register: (input: { name: string; email: string; password: string }) =>
      request<Session>('/auth/register', { method: 'POST', body: input }),
    logout: () => request<void>('/auth/logout', { method: 'POST' }),
  },
  me: {
    profile: () => request<User>('/me'),
    update: (input: { name: string }) =>
      request<User>('/me/profile', { method: 'PATCH', body: { name: input.name } }),
    orders: async () => {
      const list = await request<OrderListDto>('/me/orders')
      return list.items.map(normalizeOrderSummary)
    },
    order: async (id: EntityId) =>
      normalizeOrderDetail(
        await request<OrderDto>(`/me/orders/${encodeURIComponent(String(id))}`),
      ),
  },
  checkout: async (payload: CheckoutPayload) =>
    normalizeOrderDetail(
      await request<OrderDto>('/checkout', {
        method: 'POST',
        body: toCheckoutDto(payload),
      }),
    ),
  admin: {
    dashboard: async () =>
      normalizeDashboard(await request<AdminDashboardDto>('/admin/dashboard')),
    products: async (): Promise<ProductList> => {
      const page = await request<ProductPageDto>('/admin/products?limit=100&offset=0')
      const items = await Promise.all(
        page.items.map(async (summary) =>
          normalizeProductDetail(
            await request<ProductDetailDto>(
              `/products/${encodeURIComponent(summary.slug)}`,
            ),
          ),
        ),
      )
      return { ...page, items }
    },
    createProduct: async (input: ProductInput) =>
      normalizeProductDetail(
        await request<ProductDetailDto>('/admin/products', {
          method: 'POST',
          body: toBackendProductInput(input),
        }),
      ),
    updateProduct: async (id: EntityId, input: ProductInput) =>
      normalizeProductDetail(
        await request<ProductDetailDto>(
          `/admin/products/${encodeURIComponent(String(id))}`,
          {
            method: 'PUT',
            body: toBackendProductInput(input),
          },
        ),
      ),
    deleteProduct: (id: EntityId) =>
      request<void>(`/admin/products/${encodeURIComponent(String(id))}`, {
        method: 'DELETE',
      }),
    categories: () => request<Category[]>('/admin/categories'),
    createCategory: (input: CategoryInput) =>
      request<Category>('/admin/categories', { method: 'POST', body: input }),
    updateCategory: (id: EntityId, input: CategoryInput) =>
      request<Category>(`/admin/categories/${encodeURIComponent(String(id))}`, {
        method: 'PUT',
        body: input,
      }),
    deleteCategory: (id: EntityId) =>
      request<void>(`/admin/categories/${encodeURIComponent(String(id))}`, {
        method: 'DELETE',
      }),
    orders: async () => {
      const list = await request<AdminOrderListDto>('/admin/orders?limit=100&offset=0')
      return list.items.map(normalizeAdminOrder)
    },
    updateOrderStatus: async (id: EntityId, status: string) =>
      normalizeOrderDetail(
        await request<OrderDto>(
          `/admin/orders/${encodeURIComponent(String(id))}/status`,
          { method: 'PATCH', body: { status } },
        ),
      ),
    updateStock: async (variantId: EntityId, stock: number) =>
      normalizeVariant(
        await request<ProductVariantDto>(
          `/admin/variants/${encodeURIComponent(String(variantId))}/stock`,
          { method: 'PATCH', body: { stock } },
        ),
      ),
  },
}

export function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'An unexpected error occurred.'
}
