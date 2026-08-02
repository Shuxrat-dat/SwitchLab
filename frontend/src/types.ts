export type EntityId = string | number
export type JsonPrimitive = string | number | boolean | null
export type JsonValue = JsonPrimitive | JsonObject | JsonValue[]
export type JsonObject = { [key: string]: JsonValue }

export type Category = {
  id: EntityId
  slug: string
  name: string
  description?: string | null
  image_url?: string | null
  product_count?: number
}

export type ProductVariant = {
  id: EntityId
  sku: string
  name: string
  layout: string
  switch_type: string
  color: string
  price_cents: number
  stock: number
  attributes: JsonObject
  synthetic?: boolean
}

export type Product = {
  id: EntityId
  slug: string
  name: string
  subtitle: string
  description: string
  accent_color: string
  is_featured: boolean
  price_cents: number
  image_url: string
  gallery: JsonValue[]
  specs: JsonObject
  category: Category
  variants: ProductVariant[]
  is_summary?: boolean
  created_at?: string
  updated_at?: string
}

export type ProductList = {
  items: Product[]
  total: number
  limit: number
  offset: number
}

export type User = {
  id: EntityId
  name: string
  email: string
  role?: string
  is_admin?: boolean
  created_at?: string
}

export type Session = {
  user: User | null
  csrf_token: string | null
}

export type OrderItem = {
  id?: EntityId
  product_name?: string
  variant_name?: string
  sku?: string
  quantity: number
  unit_price_cents: number
  subtotal_cents?: number
}

export type Order = {
  id: EntityId
  order_number?: string
  status: string
  total_cents: number
  subtotal_cents?: number
  shipping_cents?: number
  created_at: string
  updated_at?: string
  shipping_name?: string
  shipping_email?: string
  shipping_address1?: string
  shipping_address2?: string | null
  shipping_city?: string
  shipping_state?: string
  shipping_postal_code?: string
  shipping_country?: string
  items: OrderItem[]
  item_count?: number
  user?: User
}

export type AdminDashboard = {
  total_revenue_cents: number
  total_orders: number
  total_products: number
  total_customers: number
  low_stock_count: number
  recent_orders: Order[]
}

export type CartItem = {
  productId: EntityId
  productSlug: string
  productName: string
  productSubtitle: string
  accentColor: string
  variant: ProductVariant
  quantity: number
}

export type ShippingFields = {
  shipping_name: string
  shipping_email: string
  shipping_address1: string
  shipping_address2?: string
  shipping_city: string
  shipping_state?: string
  shipping_postal_code: string
  shipping_country: string
}

export type CheckoutPayload = ShippingFields & {
  items: Array<{ variant_id: EntityId; quantity: number }>
}

export type ProductVariantInput = {
  id?: EntityId
  name: string
  sku: string
  price_cents: number
  stock: number
  layout?: string
  switch_type?: string
  color?: string
  attributes?: JsonObject
  synthetic?: boolean
}

export type ProductInput = {
  category_id: EntityId
  name: string
  slug: string
  description: string
  subtitle: string
  accent_color: string
  is_featured: boolean
  price_cents?: number
  image_url?: string
  gallery?: JsonValue[]
  specs: JsonObject
  variants: ProductVariantInput[]
}

export type CategoryInput = {
  name: string
  slug: string
  description?: string
  image_url?: string
}

// Backend DTOs. These mirror Rust serialization and stay behind src/api.ts.
export type ProductSummaryDto = {
  id: string
  name: string
  slug: string
  description: string
  price_cents: number
  featured: boolean
  image_url: string
  category: Category
  total_stock: number
  created_at: string
}

export type ProductPageDto = {
  items: ProductSummaryDto[]
  total: number
  limit: number
  offset: number
}

export type ProductVariantDto = {
  id: string
  name: string
  sku: string
  price_cents: number
  stock: number
  attributes: JsonValue
}

export type ProductDetailDto = {
  id: string
  name: string
  slug: string
  description: string
  price_cents: number
  featured: boolean
  image_url: string
  gallery: JsonValue
  specs: JsonValue
  category: Category
  variants: ProductVariantDto[]
  created_at: string
  updated_at: string
}

export type BackendProductInputDto = {
  category_id: EntityId
  name: string
  slug: string
  description: string
  price_cents: number
  featured: boolean
  image_url: string
  gallery: JsonValue[]
  specs: JsonObject
  variants: Array<{
    id?: EntityId
    name: string
    sku: string
    price_cents: number
    stock: number
    attributes: JsonObject
  }>
}

export type ShippingDto = {
  full_name: string
  email: string
  address_line1: string
  address_line2?: string
  city: string
  state?: string
  postal_code: string
  country: string
}

export type CheckoutDto = {
  items: Array<{ variant_id: EntityId; quantity: number }>
  shipping: ShippingDto
}

export type OrderItemDto = {
  id: string
  product_name: string
  variant_name: string
  sku: string
  unit_price_cents: number
  quantity: number
  line_total_cents: number
}

export type OrderDto = {
  id: string
  order_number: string
  status: string
  subtotal_cents: number
  shipping_cents: number
  total_cents: number
  shipping: JsonValue
  items: OrderItemDto[]
  created_at: string
  updated_at: string
}

export type OrderSummaryDto = {
  id: string
  order_number: string
  status: string
  total_cents: number
  item_count: number
  created_at: string
  updated_at: string
}

export type OrderListDto = {
  items: OrderSummaryDto[]
  total: number
}

export type AdminOrderSummaryDto = OrderSummaryDto & {
  customer: Pick<User, 'id' | 'name' | 'email'>
}

export type AdminOrderListDto = {
  items: AdminOrderSummaryDto[]
  total: number
  limit: number
  offset: number
}

export type AdminDashboardDto = {
  users: number
  products: number
  orders: number
  paid_revenue_cents: number
  low_stock_variants: number
}
