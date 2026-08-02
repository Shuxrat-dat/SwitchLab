use axum::{Json, extract::State, http::HeaderMap};
use serde_json::json;
use sqlx::PgPool;
use tower_cookies::Cookies;
use uuid::Uuid;

use crate::{
    AppState,
    error::{ApiError, ApiResult, ErrorResponse},
    extract::{ApiJson, ApiPath},
    models::{
        Order, OrderItemRecord, OrderList, OrderRecord, OrderSummaryRecord, ProfileInput, User,
        order,
    },
    security::{require_csrf, require_origin, require_session, validate_name},
};

#[utoipa::path(
    get,
    path = "/api/me",
    tag = "Account",
    responses(
        (status = 200, description = "Authenticated user", body = User),
        (status = 401, body = ErrorResponse),
        (status = 500, body = ErrorResponse)
    )
)]
pub async fn me(State(state): State<AppState>, cookies: Cookies) -> ApiResult<Json<User>> {
    let session = require_session(&state, &cookies).await?;
    Ok(Json(session.user()))
}

#[utoipa::path(
    patch,
    path = "/api/me/profile",
    tag = "Account",
    request_body = ProfileInput,
    responses(
        (status = 200, description = "Updated profile", body = User),
        (status = 400, body = ErrorResponse),
        (status = 401, body = ErrorResponse),
        (status = 403, body = ErrorResponse),
        (status = 500, body = ErrorResponse)
    )
)]
pub async fn update_profile(
    State(state): State<AppState>,
    cookies: Cookies,
    headers: HeaderMap,
    ApiJson(input): ApiJson<ProfileInput>,
) -> ApiResult<Json<User>> {
    require_origin(&state, &headers)?;
    let session = require_session(&state, &cookies).await?;
    require_csrf(&headers, &session)?;
    let name = validate_name(&input.name).ok_or_else(|| {
        ApiError::validation(json!({ "name": "Name must contain between 1 and 100 characters" }))
    })?;

    let user = sqlx::query_as::<_, User>(
        r#"
        UPDATE users
        SET name = $1
        WHERE id = $2
        RETURNING id, name, email, role, created_at
        "#,
    )
    .bind(name)
    .bind(session.user_id)
    .fetch_one(&state.pool)
    .await?;

    Ok(Json(user))
}

#[utoipa::path(
    get,
    path = "/api/me/orders",
    tag = "Account",
    responses(
        (status = 200, description = "Current user's orders", body = OrderList),
        (status = 401, body = ErrorResponse),
        (status = 500, body = ErrorResponse)
    )
)]
pub async fn orders(State(state): State<AppState>, cookies: Cookies) -> ApiResult<Json<OrderList>> {
    let session = require_session(&state, &cookies).await?;
    let total =
        sqlx::query_scalar::<_, i64>("SELECT COUNT(*)::BIGINT FROM orders WHERE user_id = $1")
            .bind(session.user_id)
            .fetch_one(&state.pool)
            .await?;
    let rows = sqlx::query_as::<_, OrderSummaryRecord>(
        r#"
        SELECT
            o.id,
            o.order_number,
            o.status,
            o.total_cents,
            COUNT(oi.id)::BIGINT AS item_count,
            o.created_at,
            o.updated_at
        FROM orders o
        LEFT JOIN order_items oi ON oi.order_id = o.id
        WHERE o.user_id = $1
        GROUP BY o.id
        ORDER BY o.created_at DESC
        "#,
    )
    .bind(session.user_id)
    .fetch_all(&state.pool)
    .await?;

    Ok(Json(OrderList {
        items: rows.into_iter().map(Into::into).collect(),
        total,
    }))
}

#[utoipa::path(
    get,
    path = "/api/me/orders/{id}",
    tag = "Account",
    params(("id" = Uuid, Path, description = "Order ID")),
    responses(
        (status = 200, description = "Order detail", body = Order),
        (status = 401, body = ErrorResponse),
        (status = 404, body = ErrorResponse),
        (status = 500, body = ErrorResponse)
    )
)]
pub async fn order_detail(
    State(state): State<AppState>,
    cookies: Cookies,
    ApiPath(id): ApiPath<Uuid>,
) -> ApiResult<Json<Order>> {
    let session = require_session(&state, &cookies).await?;
    Ok(Json(
        load_order(&state.pool, id, Some(session.user_id)).await?,
    ))
}

pub(crate) async fn load_order(pool: &PgPool, id: Uuid, user_id: Option<Uuid>) -> ApiResult<Order> {
    let record = sqlx::query_as::<_, OrderRecord>(
        r#"
        SELECT
            id,
            order_number,
            status,
            subtotal_cents,
            shipping_cents,
            total_cents,
            shipping_snapshot,
            created_at,
            updated_at
        FROM orders
        WHERE id = $1 AND ($2::UUID IS NULL OR user_id = $2)
        "#,
    )
    .bind(id)
    .bind(user_id)
    .fetch_optional(pool)
    .await?
    .ok_or_else(|| ApiError::not_found("Order"))?;
    let items = sqlx::query_as::<_, OrderItemRecord>(
        r#"
        SELECT
            id,
            product_id,
            variant_id,
            product_name,
            variant_name,
            sku,
            unit_price_cents,
            quantity,
            line_total_cents
        FROM order_items
        WHERE order_id = $1
        ORDER BY created_at, id
        "#,
    )
    .bind(id)
    .fetch_all(pool)
    .await?;

    Ok(order(record, items))
}
