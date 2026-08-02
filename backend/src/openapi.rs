use utoipa::{
    Modify, OpenApi,
    openapi::{
        OpenApi as OpenApiDocument,
        security::{ApiKey, ApiKeyValue, SecurityScheme},
    },
};

use crate::{
    error::ErrorResponse,
    models::{
        AdminOrderList, AdminOrderSummary, Category, CategoryInput, CategorySummary, CheckoutInput,
        CheckoutItemInput, Dashboard, HealthResponse, LoginInput, MessageResponse, Order,
        OrderItem, OrderList, OrderStatusInput, OrderSummary, ProductDetail, ProductInput,
        ProductListItem, ProductPage, ProductVariant, ProfileInput, RegisterInput, SessionResponse,
        ShippingInput, StockInput, User, UserSummary, VariantInput,
    },
    routes::{admin, auth, catalog, checkout, health, me},
};

#[derive(OpenApi)]
#[openapi(
    info(
        title = "Switchyard API",
        version = "1.0.0",
        description = "Session-authenticated e-commerce API for the Switchyard mechanical keyboard store"
    ),
    paths(
        health::health,
        health::readiness,
        catalog::categories,
        catalog::products,
        catalog::product,
        auth::session,
        auth::register,
        auth::login,
        auth::logout,
        me::me,
        me::update_profile,
        me::orders,
        me::order_detail,
        checkout::checkout,
        admin::dashboard,
        admin::products,
        admin::create_product,
        admin::update_product,
        admin::delete_product,
        admin::categories,
        admin::create_category,
        admin::update_category,
        admin::delete_category,
        admin::orders,
        admin::update_order_status,
        admin::update_stock
    ),
    components(
        schemas(
            ErrorResponse,
            HealthResponse,
            User,
            UserSummary,
            SessionResponse,
            MessageResponse,
            RegisterInput,
            LoginInput,
            ProfileInput,
            Category,
            CategorySummary,
            CategoryInput,
            ProductListItem,
            ProductPage,
            ProductVariant,
            ProductDetail,
            VariantInput,
            ProductInput,
            ShippingInput,
            CheckoutItemInput,
            CheckoutInput,
            OrderItem,
            Order,
            OrderSummary,
            OrderList,
            AdminOrderSummary,
            AdminOrderList,
            OrderStatusInput,
            StockInput,
            Dashboard
        )
    ),
    modifiers(&SecurityAddon),
    tags(
        (name = "System", description = "Liveness and readiness probes"),
        (name = "Catalog", description = "Public product catalog"),
        (name = "Authentication", description = "Browser session management"),
        (name = "Account", description = "Authenticated customer account"),
        (name = "Checkout", description = "Transactional checkout"),
        (name = "Admin", description = "Administrator operations")
    )
)]
pub struct ApiDoc;

struct SecurityAddon;

impl Modify for SecurityAddon {
    fn modify(&self, openapi: &mut OpenApiDocument) {
        if let Some(components) = openapi.components.as_mut() {
            components.add_security_scheme(
                "cookieAuth",
                SecurityScheme::ApiKey(ApiKey::Cookie(ApiKeyValue::new("switchyard_session"))),
            );
            components.add_security_scheme(
                "csrfToken",
                SecurityScheme::ApiKey(ApiKey::Header(ApiKeyValue::new("x-csrf-token"))),
            );
        }
    }
}
