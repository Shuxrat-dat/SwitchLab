use std::collections::HashSet;

use axum::{
    Json,
    extract::State,
    http::{HeaderMap, StatusCode},
};
use serde_json::{Value, json};
use sqlx::{PgPool, Postgres, QueryBuilder};
use tower_cookies::Cookies;
use uuid::Uuid;

use crate::{
    AppState,
    error::{ApiError, ApiResult, ErrorResponse},
    extract::{ApiJson, ApiPath, ApiQuery},
    models::{
        AdminOrderList, AdminOrderQuery, AdminOrderRecord, Category, CategoryInput, CategoryRecord,
        Dashboard, MessageResponse, OrderStatusInput, ProductDetail, ProductInput, ProductPage,
        ProductQuery, StockInput, VariantInput,
    },
    routes::catalog::{load_product, query_products},
    security::{require_admin, require_csrf, require_origin, validate_name, validate_slug},
};

#[utoipa::path(
    get,
    path = "/api/admin/dashboard",
    tag = "Admin",
    responses(
        (status = 200, description = "Store metrics", body = Dashboard),
        (status = 401, body = ErrorResponse),
        (status = 403, body = ErrorResponse),
        (status = 500, body = ErrorResponse)
    )
)]
pub async fn dashboard(
    State(state): State<AppState>,
    cookies: Cookies,
) -> ApiResult<Json<Dashboard>> {
    require_admin(&state, &cookies).await?;
    let row = sqlx::query_as::<_, DashboardRecord>(
        r#"
        SELECT
            (SELECT COUNT(*)::BIGINT FROM users) AS users,
            (SELECT COUNT(*)::BIGINT FROM products) AS products,
            (SELECT COUNT(*)::BIGINT FROM orders) AS orders,
            (
                SELECT COALESCE(SUM(total_cents), 0)::BIGINT
                FROM orders
                WHERE status <> 'cancelled'
            ) AS paid_revenue_cents,
            (
                SELECT COUNT(*)::BIGINT
                FROM product_variants
                WHERE stock < 10
            ) AS low_stock_variants
        "#,
    )
    .fetch_one(&state.pool)
    .await?;
    Ok(Json(Dashboard {
        users: row.users,
        products: row.products,
        orders: row.orders,
        paid_revenue_cents: row.paid_revenue_cents,
        low_stock_variants: row.low_stock_variants,
    }))
}

#[derive(sqlx::FromRow)]
struct DashboardRecord {
    users: i64,
    products: i64,
    orders: i64,
    paid_revenue_cents: i64,
    low_stock_variants: i64,
}

#[utoipa::path(
    get,
    path = "/api/admin/products",
    tag = "Admin",
    params(ProductQuery),
    responses(
        (status = 200, description = "Admin product page", body = ProductPage),
        (status = 401, body = ErrorResponse),
        (status = 403, body = ErrorResponse),
        (status = 500, body = ErrorResponse)
    )
)]
pub async fn products(
    State(state): State<AppState>,
    cookies: Cookies,
    ApiQuery(query): ApiQuery<ProductQuery>,
) -> ApiResult<Json<ProductPage>> {
    require_admin(&state, &cookies).await?;
    Ok(Json(query_products(&state.pool, &query).await?))
}

#[utoipa::path(
    post,
    path = "/api/admin/products",
    tag = "Admin",
    request_body = ProductInput,
    responses(
        (status = 201, description = "Created product", body = ProductDetail),
        (status = 400, body = ErrorResponse),
        (status = 401, body = ErrorResponse),
        (status = 403, body = ErrorResponse),
        (status = 409, body = ErrorResponse),
        (status = 500, body = ErrorResponse)
    )
)]
pub async fn create_product(
    State(state): State<AppState>,
    cookies: Cookies,
    headers: HeaderMap,
    ApiJson(input): ApiJson<ProductInput>,
) -> ApiResult<(StatusCode, Json<ProductDetail>)> {
    require_origin(&state, &headers)?;
    let session = require_admin(&state, &cookies).await?;
    require_csrf(&headers, &session)?;
    let input = normalize_product(input, true)?;
    ensure_category(&state.pool, input.category_id).await?;

    let product_id = Uuid::new_v4();
    let mut transaction = state.pool.begin().await?;
    sqlx::query(
        r#"
        INSERT INTO products (
            id,
            category_id,
            name,
            slug,
            description,
            price_cents,
            featured,
            image_url,
            gallery,
            specs
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
        "#,
    )
    .bind(product_id)
    .bind(input.category_id)
    .bind(&input.name)
    .bind(&input.slug)
    .bind(&input.description)
    .bind(input.price_cents)
    .bind(input.featured)
    .bind(&input.image_url)
    .bind(&input.gallery)
    .bind(&input.specs)
    .execute(&mut *transaction)
    .await?;

    for variant in input.variants.expect("create variants were validated") {
        insert_variant(&mut transaction, product_id, variant).await?;
    }
    transaction.commit().await?;

    Ok((
        StatusCode::CREATED,
        Json(load_product(&state.pool, product_id).await?),
    ))
}

#[utoipa::path(
    put,
    path = "/api/admin/products/{id}",
    tag = "Admin",
    params(("id" = Uuid, Path, description = "Product ID")),
    request_body = ProductInput,
    responses(
        (status = 200, description = "Updated product", body = ProductDetail),
        (status = 400, body = ErrorResponse),
        (status = 401, body = ErrorResponse),
        (status = 403, body = ErrorResponse),
        (status = 404, body = ErrorResponse),
        (status = 409, body = ErrorResponse),
        (status = 500, body = ErrorResponse)
    )
)]
pub async fn update_product(
    State(state): State<AppState>,
    cookies: Cookies,
    headers: HeaderMap,
    ApiPath(id): ApiPath<Uuid>,
    ApiJson(input): ApiJson<ProductInput>,
) -> ApiResult<Json<ProductDetail>> {
    require_origin(&state, &headers)?;
    let session = require_admin(&state, &cookies).await?;
    require_csrf(&headers, &session)?;
    let input = normalize_product(input, false)?;
    ensure_category(&state.pool, input.category_id).await?;

    let mut transaction = state.pool.begin().await?;
    let update = sqlx::query(
        r#"
        UPDATE products
        SET
            category_id = $1,
            name = $2,
            slug = $3,
            description = $4,
            price_cents = $5,
            featured = $6,
            image_url = $7,
            gallery = $8,
            specs = $9
        WHERE id = $10
        "#,
    )
    .bind(input.category_id)
    .bind(&input.name)
    .bind(&input.slug)
    .bind(&input.description)
    .bind(input.price_cents)
    .bind(input.featured)
    .bind(&input.image_url)
    .bind(&input.gallery)
    .bind(&input.specs)
    .bind(id)
    .execute(&mut *transaction)
    .await?;
    if update.rows_affected() == 0 {
        return Err(ApiError::not_found("Product"));
    }

    if let Some(variants) = input.variants {
        replace_variants(&mut transaction, id, variants).await?;
    }
    transaction.commit().await?;
    Ok(Json(load_product(&state.pool, id).await?))
}

#[utoipa::path(
    delete,
    path = "/api/admin/products/{id}",
    tag = "Admin",
    params(("id" = Uuid, Path, description = "Product ID")),
    responses(
        (status = 200, description = "Product deleted", body = MessageResponse),
        (status = 401, body = ErrorResponse),
        (status = 403, body = ErrorResponse),
        (status = 404, body = ErrorResponse),
        (status = 409, body = ErrorResponse),
        (status = 500, body = ErrorResponse)
    )
)]
pub async fn delete_product(
    State(state): State<AppState>,
    cookies: Cookies,
    headers: HeaderMap,
    ApiPath(id): ApiPath<Uuid>,
) -> ApiResult<Json<MessageResponse>> {
    require_origin(&state, &headers)?;
    let session = require_admin(&state, &cookies).await?;
    require_csrf(&headers, &session)?;
    let result = sqlx::query("DELETE FROM products WHERE id = $1")
        .bind(id)
        .execute(&state.pool)
        .await?;
    if result.rows_affected() == 0 {
        return Err(ApiError::not_found("Product"));
    }
    Ok(Json(MessageResponse {
        message: "Product deleted".into(),
    }))
}

#[utoipa::path(
    get,
    path = "/api/admin/categories",
    tag = "Admin",
    responses(
        (status = 200, description = "Admin categories", body = [Category]),
        (status = 401, body = ErrorResponse),
        (status = 403, body = ErrorResponse),
        (status = 500, body = ErrorResponse)
    )
)]
pub async fn categories(
    State(state): State<AppState>,
    cookies: Cookies,
) -> ApiResult<Json<Vec<Category>>> {
    require_admin(&state, &cookies).await?;
    let rows = category_rows(&state.pool).await?;
    Ok(Json(rows.into_iter().map(Into::into).collect()))
}

#[utoipa::path(
    post,
    path = "/api/admin/categories",
    tag = "Admin",
    request_body = CategoryInput,
    responses(
        (status = 201, description = "Created category", body = Category),
        (status = 400, body = ErrorResponse),
        (status = 401, body = ErrorResponse),
        (status = 403, body = ErrorResponse),
        (status = 409, body = ErrorResponse),
        (status = 500, body = ErrorResponse)
    )
)]
pub async fn create_category(
    State(state): State<AppState>,
    cookies: Cookies,
    headers: HeaderMap,
    ApiJson(input): ApiJson<CategoryInput>,
) -> ApiResult<(StatusCode, Json<Category>)> {
    require_origin(&state, &headers)?;
    let session = require_admin(&state, &cookies).await?;
    require_csrf(&headers, &session)?;
    let input = normalize_category(input)?;
    let id = Uuid::new_v4();

    sqlx::query(
        r#"
        INSERT INTO categories (id, name, slug, description, image_url)
        VALUES ($1, $2, $3, $4, $5)
        "#,
    )
    .bind(id)
    .bind(input.name)
    .bind(input.slug)
    .bind(input.description)
    .bind(input.image_url)
    .execute(&state.pool)
    .await?;

    Ok((
        StatusCode::CREATED,
        Json(load_category(&state.pool, id).await?),
    ))
}

#[utoipa::path(
    put,
    path = "/api/admin/categories/{id}",
    tag = "Admin",
    params(("id" = Uuid, Path, description = "Category ID")),
    request_body = CategoryInput,
    responses(
        (status = 200, description = "Updated category", body = Category),
        (status = 400, body = ErrorResponse),
        (status = 401, body = ErrorResponse),
        (status = 403, body = ErrorResponse),
        (status = 404, body = ErrorResponse),
        (status = 409, body = ErrorResponse),
        (status = 500, body = ErrorResponse)
    )
)]
pub async fn update_category(
    State(state): State<AppState>,
    cookies: Cookies,
    headers: HeaderMap,
    ApiPath(id): ApiPath<Uuid>,
    ApiJson(input): ApiJson<CategoryInput>,
) -> ApiResult<Json<Category>> {
    require_origin(&state, &headers)?;
    let session = require_admin(&state, &cookies).await?;
    require_csrf(&headers, &session)?;
    let input = normalize_category(input)?;

    let result = sqlx::query(
        r#"
        UPDATE categories
        SET name = $1, slug = $2, description = $3, image_url = $4
        WHERE id = $5
        "#,
    )
    .bind(input.name)
    .bind(input.slug)
    .bind(input.description)
    .bind(input.image_url)
    .bind(id)
    .execute(&state.pool)
    .await?;
    if result.rows_affected() == 0 {
        return Err(ApiError::not_found("Category"));
    }
    Ok(Json(load_category(&state.pool, id).await?))
}

#[utoipa::path(
    delete,
    path = "/api/admin/categories/{id}",
    tag = "Admin",
    params(("id" = Uuid, Path, description = "Category ID")),
    responses(
        (status = 200, description = "Category deleted", body = MessageResponse),
        (status = 401, body = ErrorResponse),
        (status = 403, body = ErrorResponse),
        (status = 404, body = ErrorResponse),
        (status = 409, body = ErrorResponse),
        (status = 500, body = ErrorResponse)
    )
)]
pub async fn delete_category(
    State(state): State<AppState>,
    cookies: Cookies,
    headers: HeaderMap,
    ApiPath(id): ApiPath<Uuid>,
) -> ApiResult<Json<MessageResponse>> {
    require_origin(&state, &headers)?;
    let session = require_admin(&state, &cookies).await?;
    require_csrf(&headers, &session)?;
    let result = sqlx::query("DELETE FROM categories WHERE id = $1")
        .bind(id)
        .execute(&state.pool)
        .await?;
    if result.rows_affected() == 0 {
        return Err(ApiError::not_found("Category"));
    }
    Ok(Json(MessageResponse {
        message: "Category deleted".into(),
    }))
}

#[utoipa::path(
    get,
    path = "/api/admin/orders",
    tag = "Admin",
    params(AdminOrderQuery),
    responses(
        (status = 200, description = "Admin order page", body = AdminOrderList),
        (status = 400, body = ErrorResponse),
        (status = 401, body = ErrorResponse),
        (status = 403, body = ErrorResponse),
        (status = 500, body = ErrorResponse)
    )
)]
pub async fn orders(
    State(state): State<AppState>,
    cookies: Cookies,
    ApiQuery(query): ApiQuery<AdminOrderQuery>,
) -> ApiResult<Json<AdminOrderList>> {
    require_admin(&state, &cookies).await?;
    let limit = query.limit.unwrap_or(50);
    let offset = query.offset.unwrap_or(0);
    if !(1..=100).contains(&limit) || offset < 0 {
        return Err(ApiError::bad_request(
            "invalid_pagination",
            "limit must be between 1 and 100 and offset cannot be negative",
            json!({ "limit": limit, "offset": offset }),
        ));
    }
    if query
        .status
        .as_deref()
        .is_some_and(|status| !valid_status(status))
    {
        return Err(ApiError::bad_request(
            "invalid_order_status",
            "The order status is invalid",
            json!({ "status": &query.status }),
        ));
    }

    let mut count_query: QueryBuilder<'_, Postgres> =
        QueryBuilder::new("SELECT COUNT(*)::BIGINT FROM orders o WHERE TRUE");
    if let Some(status) = &query.status {
        count_query.push(" AND o.status = ").push_bind(status);
    }
    let total = count_query
        .build_query_scalar::<i64>()
        .fetch_one(&state.pool)
        .await?;

    let mut rows_query: QueryBuilder<'_, Postgres> = QueryBuilder::new(
        r#"
        SELECT
            o.id,
            o.order_number,
            o.status,
            o.total_cents,
            COUNT(oi.id)::BIGINT AS item_count,
            u.id AS user_id,
            u.name AS user_name,
            u.email AS user_email,
            o.created_at,
            o.updated_at
        FROM orders o
        JOIN users u ON u.id = o.user_id
        LEFT JOIN order_items oi ON oi.order_id = o.id
        WHERE TRUE
        "#,
    );
    if let Some(status) = &query.status {
        rows_query.push(" AND o.status = ").push_bind(status);
    }
    rows_query
        .push(" GROUP BY o.id, u.id ORDER BY o.created_at DESC LIMIT ")
        .push_bind(limit)
        .push(" OFFSET ")
        .push_bind(offset);
    let rows = rows_query
        .build_query_as::<AdminOrderRecord>()
        .fetch_all(&state.pool)
        .await?;

    Ok(Json(AdminOrderList {
        items: rows.into_iter().map(Into::into).collect(),
        total,
        limit,
        offset,
    }))
}

#[utoipa::path(
    patch,
    path = "/api/admin/orders/{id}/status",
    tag = "Admin",
    params(("id" = Uuid, Path, description = "Order ID")),
    request_body = OrderStatusInput,
    responses(
        (status = 200, description = "Order status updated", body = crate::models::Order),
        (status = 400, body = ErrorResponse),
        (status = 401, body = ErrorResponse),
        (status = 403, body = ErrorResponse),
        (status = 404, body = ErrorResponse),
        (status = 409, body = ErrorResponse),
        (status = 500, body = ErrorResponse)
    )
)]
pub async fn update_order_status(
    State(state): State<AppState>,
    cookies: Cookies,
    headers: HeaderMap,
    ApiPath(id): ApiPath<Uuid>,
    ApiJson(input): ApiJson<OrderStatusInput>,
) -> ApiResult<Json<crate::models::Order>> {
    require_origin(&state, &headers)?;
    let session = require_admin(&state, &cookies).await?;
    require_csrf(&headers, &session)?;
    if !valid_status(&input.status) {
        return Err(ApiError::validation(
            json!({ "status": "The order status is invalid" }),
        ));
    }

    let mut transaction = state.pool.begin().await?;
    let current =
        sqlx::query_scalar::<_, String>("SELECT status FROM orders WHERE id = $1 FOR UPDATE")
            .bind(id)
            .fetch_optional(&mut *transaction)
            .await?
            .ok_or_else(|| ApiError::not_found("Order"))?;

    if current != input.status && !allowed_transition(&current, &input.status) {
        return Err(ApiError::conflict(
            "invalid_status_transition",
            format!("An order cannot move from {current} to {}", input.status),
            json!({ "from": current, "to": input.status }),
        ));
    }
    if input.status == "cancelled" && current != "cancelled" {
        sqlx::query(
            r#"
            UPDATE product_variants v
            SET stock = v.stock + oi.quantity
            FROM order_items oi
            WHERE oi.order_id = $1 AND oi.variant_id = v.id
            "#,
        )
        .bind(id)
        .execute(&mut *transaction)
        .await?;
    }
    sqlx::query("UPDATE orders SET status = $1 WHERE id = $2")
        .bind(&input.status)
        .bind(id)
        .execute(&mut *transaction)
        .await?;
    transaction.commit().await?;

    Ok(Json(super::me::load_order(&state.pool, id, None).await?))
}

#[utoipa::path(
    patch,
    path = "/api/admin/variants/{id}/stock",
    tag = "Admin",
    params(("id" = Uuid, Path, description = "Variant ID")),
    request_body = StockInput,
    responses(
        (status = 200, description = "Updated variant", body = crate::models::ProductVariant),
        (status = 400, body = ErrorResponse),
        (status = 401, body = ErrorResponse),
        (status = 403, body = ErrorResponse),
        (status = 404, body = ErrorResponse),
        (status = 500, body = ErrorResponse)
    )
)]
pub async fn update_stock(
    State(state): State<AppState>,
    cookies: Cookies,
    headers: HeaderMap,
    ApiPath(id): ApiPath<Uuid>,
    ApiJson(input): ApiJson<StockInput>,
) -> ApiResult<Json<crate::models::ProductVariant>> {
    require_origin(&state, &headers)?;
    let session = require_admin(&state, &cookies).await?;
    require_csrf(&headers, &session)?;
    if input.stock < 0 {
        return Err(ApiError::validation(
            json!({ "stock": "Stock cannot be negative" }),
        ));
    }
    let variant = sqlx::query_as::<_, crate::models::VariantRecord>(
        r#"
        UPDATE product_variants
        SET stock = $1
        WHERE id = $2
        RETURNING id, name, sku, price_cents, stock, attributes
        "#,
    )
    .bind(input.stock)
    .bind(id)
    .fetch_optional(&state.pool)
    .await?
    .ok_or_else(|| ApiError::not_found("Variant"))?;
    Ok(Json(variant.into()))
}

async fn ensure_category(pool: &PgPool, id: Uuid) -> ApiResult<()> {
    let exists =
        sqlx::query_scalar::<_, bool>("SELECT EXISTS(SELECT 1 FROM categories WHERE id = $1)")
            .bind(id)
            .fetch_one(pool)
            .await?;
    if exists {
        Ok(())
    } else {
        Err(ApiError::validation(
            json!({ "category_id": "Category does not exist" }),
        ))
    }
}

async fn insert_variant(
    transaction: &mut sqlx::Transaction<'_, Postgres>,
    product_id: Uuid,
    variant: VariantInput,
) -> ApiResult<Uuid> {
    let id = Uuid::new_v4();
    sqlx::query(
        r#"
        INSERT INTO product_variants (
            id, product_id, name, sku, price_cents, stock, attributes
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        "#,
    )
    .bind(id)
    .bind(product_id)
    .bind(variant.name)
    .bind(variant.sku)
    .bind(variant.price_cents)
    .bind(variant.stock)
    .bind(variant.attributes)
    .execute(&mut **transaction)
    .await?;
    Ok(id)
}

async fn replace_variants(
    transaction: &mut sqlx::Transaction<'_, Postgres>,
    product_id: Uuid,
    variants: Vec<VariantInput>,
) -> ApiResult<()> {
    let mut retained = Vec::with_capacity(variants.len());
    for variant in variants {
        if let Some(id) = variant.id {
            let result = sqlx::query(
                r#"
                UPDATE product_variants
                SET name = $1, sku = $2, price_cents = $3, stock = $4, attributes = $5
                WHERE id = $6 AND product_id = $7
                "#,
            )
            .bind(variant.name)
            .bind(variant.sku)
            .bind(variant.price_cents)
            .bind(variant.stock)
            .bind(variant.attributes)
            .bind(id)
            .bind(product_id)
            .execute(&mut **transaction)
            .await?;
            if result.rows_affected() == 0 {
                return Err(ApiError::validation(json!({
                    "variants": "A variant ID does not belong to this product",
                    "variant_id": id
                })));
            }
            retained.push(id);
        } else {
            retained.push(insert_variant(transaction, product_id, variant).await?);
        }
    }

    sqlx::query(
        "DELETE FROM product_variants WHERE product_id = $1 AND NOT (id = ANY($2::UUID[]))",
    )
    .bind(product_id)
    .bind(&retained)
    .execute(&mut **transaction)
    .await?;
    Ok(())
}

fn normalize_product(mut input: ProductInput, require_variants: bool) -> ApiResult<ProductInput> {
    input.name = input.name.split_whitespace().collect::<Vec<_>>().join(" ");
    input.slug = input.slug.trim().to_ascii_lowercase();
    input.description = input.description.trim().to_owned();
    input.image_url = input.image_url.trim().to_owned();
    let mut errors = serde_json::Map::new();
    if input.name.is_empty() || input.name.chars().count() > 150 {
        errors.insert(
            "name".into(),
            "Name must contain between 1 and 150 characters".into(),
        );
    }
    if !validate_slug(&input.slug) {
        errors.insert(
            "slug".into(),
            "Slug must contain lowercase letters, numbers, and single hyphens".into(),
        );
    }
    if input.description.is_empty() || input.description.chars().count() > 10_000 {
        errors.insert(
            "description".into(),
            "Description must contain between 1 and 10,000 characters".into(),
        );
    }
    if input.price_cents < 0 {
        errors.insert("price_cents".into(), "Price cannot be negative".into());
    }
    if input.image_url.is_empty() || input.image_url.len() > 2_000 {
        errors.insert(
            "image_url".into(),
            "Image URL must contain between 1 and 2,000 characters".into(),
        );
    }
    if !input.gallery.is_array() {
        errors.insert("gallery".into(), "Gallery must be a JSON array".into());
    }
    if !input.specs.is_object() {
        errors.insert("specs".into(), "Specs must be a JSON object".into());
    }
    if require_variants && input.variants.as_ref().is_none_or(Vec::is_empty) {
        errors.insert(
            "variants".into(),
            "A product must have at least one variant".into(),
        );
    }
    if input.variants.as_ref().is_some_and(Vec::is_empty) {
        errors.insert(
            "variants".into(),
            "A product must have at least one variant".into(),
        );
    }

    if let Some(variants) = &mut input.variants {
        if variants.len() > 100 {
            errors.insert(
                "variants".into(),
                "A product cannot have more than 100 variants".into(),
            );
        }
        let mut skus = HashSet::new();
        let mut ids = HashSet::new();
        for (index, variant) in variants.iter_mut().enumerate() {
            variant.name = variant
                .name
                .split_whitespace()
                .collect::<Vec<_>>()
                .join(" ");
            variant.sku = variant.sku.trim().to_ascii_uppercase();
            if variant.name.is_empty() || variant.name.chars().count() > 100 {
                errors.insert(
                    format!("variants.{index}.name"),
                    "Variant name must contain between 1 and 100 characters".into(),
                );
            }
            if variant.sku.is_empty()
                || variant.sku.len() > 64
                || !variant
                    .sku
                    .bytes()
                    .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_'))
            {
                errors.insert(
                    format!("variants.{index}.sku"),
                    "SKU may contain letters, numbers, hyphens, and underscores".into(),
                );
            }
            if !skus.insert(variant.sku.clone()) {
                errors.insert(
                    format!("variants.{index}.sku"),
                    "SKUs must be unique within a product".into(),
                );
            }
            if variant.id.is_some_and(|id| !ids.insert(id)) {
                errors.insert(
                    format!("variants.{index}.id"),
                    "Variant IDs must be unique".into(),
                );
            }
            if variant.price_cents < 0 {
                errors.insert(
                    format!("variants.{index}.price_cents"),
                    "Variant price cannot be negative".into(),
                );
            }
            if variant.stock < 0 {
                errors.insert(
                    format!("variants.{index}.stock"),
                    "Stock cannot be negative".into(),
                );
            }
            if !variant.attributes.is_object() {
                errors.insert(
                    format!("variants.{index}.attributes"),
                    "Attributes must be a JSON object".into(),
                );
            }
        }
    }
    if !errors.is_empty() {
        return Err(ApiError::validation(Value::Object(errors)));
    }
    Ok(input)
}

fn normalize_category(input: CategoryInput) -> ApiResult<CategoryInput> {
    let name = validate_name(&input.name);
    let slug = input.slug.trim().to_ascii_lowercase();
    let description = input
        .description
        .map(|value| value.trim().to_owned())
        .filter(|value| !value.is_empty());
    let image_url = input
        .image_url
        .map(|value| value.trim().to_owned())
        .filter(|value| !value.is_empty());
    let mut errors = serde_json::Map::new();
    if name.is_none() {
        errors.insert(
            "name".into(),
            "Name must contain between 1 and 100 characters".into(),
        );
    }
    if !validate_slug(&slug) {
        errors.insert(
            "slug".into(),
            "Slug must contain lowercase letters, numbers, and single hyphens".into(),
        );
    }
    if description
        .as_ref()
        .is_some_and(|value| value.chars().count() > 2_000)
    {
        errors.insert(
            "description".into(),
            "Description cannot exceed 2,000 characters".into(),
        );
    }
    if image_url.as_ref().is_some_and(|value| value.len() > 2_000) {
        errors.insert(
            "image_url".into(),
            "Image URL cannot exceed 2,000 characters".into(),
        );
    }
    if !errors.is_empty() {
        return Err(ApiError::validation(Value::Object(errors)));
    }
    Ok(CategoryInput {
        name: name.expect("validated category name exists"),
        slug,
        description,
        image_url,
    })
}

async fn category_rows(pool: &PgPool) -> ApiResult<Vec<CategoryRecord>> {
    Ok(sqlx::query_as::<_, CategoryRecord>(
        r#"
        SELECT
            c.id,
            c.name,
            c.slug,
            c.description,
            c.image_url,
            COUNT(p.id)::BIGINT AS product_count,
            c.created_at,
            c.updated_at
        FROM categories c
        LEFT JOIN products p ON p.category_id = c.id
        GROUP BY c.id
        ORDER BY c.name
        "#,
    )
    .fetch_all(pool)
    .await?)
}

async fn load_category(pool: &PgPool, id: Uuid) -> ApiResult<Category> {
    let record = sqlx::query_as::<_, CategoryRecord>(
        r#"
        SELECT
            c.id,
            c.name,
            c.slug,
            c.description,
            c.image_url,
            COUNT(p.id)::BIGINT AS product_count,
            c.created_at,
            c.updated_at
        FROM categories c
        LEFT JOIN products p ON p.category_id = c.id
        WHERE c.id = $1
        GROUP BY c.id
        "#,
    )
    .bind(id)
    .fetch_optional(pool)
    .await?
    .ok_or_else(|| ApiError::not_found("Category"))?;
    Ok(record.into())
}

fn valid_status(status: &str) -> bool {
    matches!(
        status,
        "paid" | "processing" | "shipped" | "delivered" | "cancelled"
    )
}

fn allowed_transition(from: &str, to: &str) -> bool {
    matches!(
        (from, to),
        ("paid", "processing")
            | ("paid", "cancelled")
            | ("processing", "shipped")
            | ("processing", "cancelled")
            | ("shipped", "delivered")
    )
}
