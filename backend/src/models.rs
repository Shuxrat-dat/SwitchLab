use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sqlx::FromRow;
use utoipa::{IntoParams, ToSchema};
use uuid::Uuid;

#[derive(Clone, Debug, Serialize, ToSchema, FromRow)]
pub struct User {
    pub id: Uuid,
    pub name: String,
    pub email: String,
    pub role: String,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct SessionResponse {
    pub user: Option<User>,
    pub csrf_token: Option<String>,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct MessageResponse {
    pub message: String,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct HealthResponse {
    pub status: String,
    pub service: String,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct RegisterInput {
    pub name: String,
    pub email: String,
    pub password: String,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct LoginInput {
    pub email: String,
    pub password: String,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct ProfileInput {
    pub name: String,
}

#[derive(Clone, Debug, Serialize, ToSchema)]
pub struct Category {
    pub id: Uuid,
    pub name: String,
    pub slug: String,
    pub description: Option<String>,
    pub image_url: Option<String>,
    pub product_count: i64,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Clone, Debug, Serialize, ToSchema)]
pub struct CategorySummary {
    pub id: Uuid,
    pub name: String,
    pub slug: String,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct CategoryInput {
    pub name: String,
    pub slug: String,
    pub description: Option<String>,
    pub image_url: Option<String>,
}

#[derive(Debug, Default, Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
pub struct ProductQuery {
    pub search: Option<String>,
    pub category: Option<String>,
    pub sort: Option<String>,
    pub featured: Option<bool>,
    pub limit: Option<i64>,
    pub offset: Option<i64>,
}

#[derive(Clone, Debug, Serialize, ToSchema)]
pub struct ProductListItem {
    pub id: Uuid,
    pub name: String,
    pub slug: String,
    pub description: String,
    pub price_cents: i64,
    pub featured: bool,
    pub image_url: String,
    pub category: CategorySummary,
    pub total_stock: i64,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct ProductPage {
    pub items: Vec<ProductListItem>,
    pub total: i64,
    pub limit: i64,
    pub offset: i64,
}

#[derive(Clone, Debug, Serialize, ToSchema)]
pub struct ProductVariant {
    pub id: Uuid,
    pub name: String,
    pub sku: String,
    pub price_cents: i64,
    pub stock: i32,
    pub attributes: Value,
}

#[derive(Clone, Debug, Serialize, ToSchema)]
pub struct ProductDetail {
    pub id: Uuid,
    pub name: String,
    pub slug: String,
    pub description: String,
    pub price_cents: i64,
    pub featured: bool,
    pub image_url: String,
    pub gallery: Value,
    pub specs: Value,
    pub category: CategorySummary,
    pub variants: Vec<ProductVariant>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct VariantInput {
    pub id: Option<Uuid>,
    pub name: String,
    pub sku: String,
    pub price_cents: i64,
    pub stock: i32,
    #[serde(default = "empty_object")]
    pub attributes: Value,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct ProductInput {
    pub category_id: Uuid,
    pub name: String,
    pub slug: String,
    pub description: String,
    pub price_cents: i64,
    #[serde(default)]
    pub featured: bool,
    pub image_url: String,
    #[serde(default = "empty_array")]
    pub gallery: Value,
    #[serde(default = "empty_object")]
    pub specs: Value,
    pub variants: Option<Vec<VariantInput>>,
}

#[derive(Clone, Debug, Deserialize, Serialize, ToSchema)]
pub struct ShippingInput {
    pub full_name: String,
    pub email: String,
    pub address_line1: String,
    pub address_line2: Option<String>,
    pub city: String,
    pub state: Option<String>,
    pub postal_code: String,
    pub country: String,
}

#[derive(Clone, Debug, Deserialize, ToSchema)]
pub struct CheckoutItemInput {
    pub variant_id: Uuid,
    pub quantity: i32,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct CheckoutInput {
    pub items: Vec<CheckoutItemInput>,
    pub shipping: ShippingInput,
}

#[derive(Clone, Debug, Serialize, ToSchema)]
pub struct OrderItem {
    pub id: Uuid,
    pub product_id: Option<Uuid>,
    pub variant_id: Option<Uuid>,
    pub product_name: String,
    pub variant_name: String,
    pub sku: String,
    pub unit_price_cents: i64,
    pub quantity: i32,
    pub line_total_cents: i64,
}

#[derive(Clone, Debug, Serialize, ToSchema)]
pub struct Order {
    pub id: Uuid,
    pub order_number: String,
    pub status: String,
    pub subtotal_cents: i64,
    pub shipping_cents: i64,
    pub total_cents: i64,
    pub shipping: Value,
    pub items: Vec<OrderItem>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Clone, Debug, Serialize, ToSchema)]
pub struct OrderSummary {
    pub id: Uuid,
    pub order_number: String,
    pub status: String,
    pub total_cents: i64,
    pub item_count: i64,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct OrderList {
    pub items: Vec<OrderSummary>,
    pub total: i64,
}

#[derive(Clone, Debug, Serialize, ToSchema)]
pub struct AdminOrderSummary {
    pub id: Uuid,
    pub order_number: String,
    pub status: String,
    pub total_cents: i64,
    pub item_count: i64,
    pub customer: UserSummary,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Clone, Debug, Serialize, ToSchema)]
pub struct UserSummary {
    pub id: Uuid,
    pub name: String,
    pub email: String,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct AdminOrderList {
    pub items: Vec<AdminOrderSummary>,
    pub total: i64,
    pub limit: i64,
    pub offset: i64,
}

#[derive(Debug, Default, Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
pub struct AdminOrderQuery {
    pub status: Option<String>,
    pub limit: Option<i64>,
    pub offset: Option<i64>,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct OrderStatusInput {
    pub status: String,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct StockInput {
    pub stock: i32,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct Dashboard {
    pub users: i64,
    pub products: i64,
    pub orders: i64,
    pub paid_revenue_cents: i64,
    pub low_stock_variants: i64,
}

#[derive(Clone, Debug, FromRow)]
pub(crate) struct UserRecord {
    pub id: Uuid,
    pub name: String,
    pub email: String,
    pub password_hash: String,
    pub role: String,
    pub created_at: DateTime<Utc>,
}

impl UserRecord {
    pub(crate) fn public(&self) -> User {
        User {
            id: self.id,
            name: self.name.clone(),
            email: self.email.clone(),
            role: self.role.clone(),
            created_at: self.created_at,
        }
    }
}

#[derive(Clone, Debug, FromRow)]
pub(crate) struct SessionRecord {
    pub session_id: Uuid,
    pub user_id: Uuid,
    pub csrf_token: String,
    pub name: String,
    pub email: String,
    pub role: String,
    pub user_created_at: DateTime<Utc>,
}

impl SessionRecord {
    pub(crate) fn user(&self) -> User {
        User {
            id: self.user_id,
            name: self.name.clone(),
            email: self.email.clone(),
            role: self.role.clone(),
            created_at: self.user_created_at,
        }
    }
}

#[derive(Debug, FromRow)]
pub(crate) struct CategoryRecord {
    pub id: Uuid,
    pub name: String,
    pub slug: String,
    pub description: Option<String>,
    pub image_url: Option<String>,
    pub product_count: i64,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

impl From<CategoryRecord> for Category {
    fn from(record: CategoryRecord) -> Self {
        Self {
            id: record.id,
            name: record.name,
            slug: record.slug,
            description: record.description,
            image_url: record.image_url,
            product_count: record.product_count,
            created_at: record.created_at,
            updated_at: record.updated_at,
        }
    }
}

#[derive(Debug, FromRow)]
pub(crate) struct ProductListRecord {
    pub id: Uuid,
    pub name: String,
    pub slug: String,
    pub description: String,
    pub price_cents: i64,
    pub featured: bool,
    pub image_url: String,
    pub category_id: Uuid,
    pub category_name: String,
    pub category_slug: String,
    pub total_stock: i64,
    pub created_at: DateTime<Utc>,
}

impl From<ProductListRecord> for ProductListItem {
    fn from(record: ProductListRecord) -> Self {
        Self {
            id: record.id,
            name: record.name,
            slug: record.slug,
            description: record.description,
            price_cents: record.price_cents,
            featured: record.featured,
            image_url: record.image_url,
            category: CategorySummary {
                id: record.category_id,
                name: record.category_name,
                slug: record.category_slug,
            },
            total_stock: record.total_stock,
            created_at: record.created_at,
        }
    }
}

#[derive(Debug, FromRow)]
pub(crate) struct ProductRecord {
    pub id: Uuid,
    pub name: String,
    pub slug: String,
    pub description: String,
    pub price_cents: i64,
    pub featured: bool,
    pub image_url: String,
    pub gallery: Value,
    pub specs: Value,
    pub category_id: Uuid,
    pub category_name: String,
    pub category_slug: String,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, FromRow)]
pub(crate) struct VariantRecord {
    pub id: Uuid,
    pub name: String,
    pub sku: String,
    pub price_cents: i64,
    pub stock: i32,
    pub attributes: Value,
}

impl From<VariantRecord> for ProductVariant {
    fn from(record: VariantRecord) -> Self {
        Self {
            id: record.id,
            name: record.name,
            sku: record.sku,
            price_cents: record.price_cents,
            stock: record.stock,
            attributes: record.attributes,
        }
    }
}

#[derive(Debug, FromRow)]
pub(crate) struct OrderRecord {
    pub id: Uuid,
    pub order_number: String,
    pub status: String,
    pub subtotal_cents: i64,
    pub shipping_cents: i64,
    pub total_cents: i64,
    pub shipping_snapshot: Value,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, FromRow)]
pub(crate) struct OrderSummaryRecord {
    pub id: Uuid,
    pub order_number: String,
    pub status: String,
    pub total_cents: i64,
    pub item_count: i64,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

impl From<OrderSummaryRecord> for OrderSummary {
    fn from(record: OrderSummaryRecord) -> Self {
        Self {
            id: record.id,
            order_number: record.order_number,
            status: record.status,
            total_cents: record.total_cents,
            item_count: record.item_count,
            created_at: record.created_at,
            updated_at: record.updated_at,
        }
    }
}

#[derive(Debug, FromRow)]
pub(crate) struct AdminOrderRecord {
    pub id: Uuid,
    pub order_number: String,
    pub status: String,
    pub total_cents: i64,
    pub item_count: i64,
    pub user_id: Uuid,
    pub user_name: String,
    pub user_email: String,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

impl From<AdminOrderRecord> for AdminOrderSummary {
    fn from(record: AdminOrderRecord) -> Self {
        Self {
            id: record.id,
            order_number: record.order_number,
            status: record.status,
            total_cents: record.total_cents,
            item_count: record.item_count,
            customer: UserSummary {
                id: record.user_id,
                name: record.user_name,
                email: record.user_email,
            },
            created_at: record.created_at,
            updated_at: record.updated_at,
        }
    }
}

#[derive(Debug, FromRow)]
pub(crate) struct OrderItemRecord {
    pub id: Uuid,
    pub product_id: Option<Uuid>,
    pub variant_id: Option<Uuid>,
    pub product_name: String,
    pub variant_name: String,
    pub sku: String,
    pub unit_price_cents: i64,
    pub quantity: i32,
    pub line_total_cents: i64,
}

impl From<OrderItemRecord> for OrderItem {
    fn from(record: OrderItemRecord) -> Self {
        Self {
            id: record.id,
            product_id: record.product_id,
            variant_id: record.variant_id,
            product_name: record.product_name,
            variant_name: record.variant_name,
            sku: record.sku,
            unit_price_cents: record.unit_price_cents,
            quantity: record.quantity,
            line_total_cents: record.line_total_cents,
        }
    }
}

pub(crate) fn product_detail(
    product: ProductRecord,
    variants: Vec<VariantRecord>,
) -> ProductDetail {
    ProductDetail {
        id: product.id,
        name: product.name,
        slug: product.slug,
        description: product.description,
        price_cents: product.price_cents,
        featured: product.featured,
        image_url: product.image_url,
        gallery: product.gallery,
        specs: product.specs,
        category: CategorySummary {
            id: product.category_id,
            name: product.category_name,
            slug: product.category_slug,
        },
        variants: variants.into_iter().map(Into::into).collect(),
        created_at: product.created_at,
        updated_at: product.updated_at,
    }
}

pub(crate) fn order(record: OrderRecord, items: Vec<OrderItemRecord>) -> Order {
    Order {
        id: record.id,
        order_number: record.order_number,
        status: record.status,
        subtotal_cents: record.subtotal_cents,
        shipping_cents: record.shipping_cents,
        total_cents: record.total_cents,
        shipping: record.shipping_snapshot,
        items: items.into_iter().map(Into::into).collect(),
        created_at: record.created_at,
        updated_at: record.updated_at,
    }
}

fn empty_object() -> Value {
    Value::Object(Default::default())
}

fn empty_array() -> Value {
    Value::Array(Vec::new())
}
