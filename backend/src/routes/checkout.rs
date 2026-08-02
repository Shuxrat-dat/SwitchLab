use std::collections::BTreeMap;

use anyhow::anyhow;
use axum::{Json, extract::State, http::HeaderMap};
use serde_json::{Value, json};
use sqlx::FromRow;
use tower_cookies::Cookies;
use uuid::Uuid;

use crate::{
    AppState,
    error::{ApiError, ApiResult, ErrorResponse},
    extract::ApiJson,
    models::{CheckoutInput, Order, OrderItemRecord, OrderRecord, ShippingInput, order},
    security::{
        normalize_email, require_csrf, require_origin, require_session, validate_email,
        validate_name,
    },
};

#[derive(Debug, FromRow)]
struct LockedVariant {
    id: Uuid,
    product_id: Uuid,
    product_name: String,
    variant_name: String,
    sku: String,
    price_cents: i64,
    stock: i32,
}

#[utoipa::path(
    post,
    path = "/api/checkout",
    tag = "Checkout",
    request_body = CheckoutInput,
    responses(
        (status = 200, description = "Paid order", body = Order),
        (status = 400, body = ErrorResponse),
        (status = 401, body = ErrorResponse),
        (status = 403, body = ErrorResponse),
        (status = 409, body = ErrorResponse),
        (status = 500, body = ErrorResponse)
    )
)]
pub async fn checkout(
    State(state): State<AppState>,
    cookies: Cookies,
    headers: HeaderMap,
    ApiJson(input): ApiJson<CheckoutInput>,
) -> ApiResult<Json<Order>> {
    require_origin(&state, &headers)?;
    let session = require_session(&state, &cookies).await?;
    require_csrf(&headers, &session)?;

    let quantities = validate_items(&input)?;
    let shipping = validate_shipping(input.shipping)?;
    let shipping_snapshot =
        serde_json::to_value(shipping).map_err(|error| ApiError::internal(anyhow!(error)))?;

    let mut transaction = state.pool.begin().await?;
    let mut subtotal_cents = 0_i64;
    let mut selected = Vec::with_capacity(quantities.len());

    for (variant_id, quantity) in quantities {
        let variant = sqlx::query_as::<_, LockedVariant>(
            r#"
            SELECT
                v.id,
                v.product_id,
                p.name AS product_name,
                v.name AS variant_name,
                v.sku,
                v.price_cents,
                v.stock
            FROM product_variants v
            JOIN products p ON p.id = v.product_id
            WHERE v.id = $1
            FOR UPDATE OF v
            "#,
        )
        .bind(variant_id)
        .fetch_optional(&mut *transaction)
        .await?
        .ok_or_else(|| {
            ApiError::bad_request(
                "invalid_variant",
                "A cart variant no longer exists",
                json!({ "variant_id": variant_id }),
            )
        })?;

        if variant.stock < quantity {
            return Err(ApiError::conflict(
                "insufficient_stock",
                format!("Not enough stock is available for {}", variant.variant_name),
                json!({
                    "variant_id": variant.id,
                    "requested": quantity,
                    "available": variant.stock
                }),
            ));
        }

        let line_total = variant
            .price_cents
            .checked_mul(i64::from(quantity))
            .ok_or_else(|| {
                ApiError::bad_request(
                    "invalid_order_total",
                    "The order total is too large",
                    Value::Null,
                )
            })?;
        subtotal_cents = subtotal_cents.checked_add(line_total).ok_or_else(|| {
            ApiError::bad_request(
                "invalid_order_total",
                "The order total is too large",
                Value::Null,
            )
        })?;
        selected.push((variant, quantity, line_total));
    }

    let order_id = Uuid::new_v4();
    let order_number = new_order_number();
    let shipping_cents = 0_i64;
    let total_cents = subtotal_cents;
    let order_record = sqlx::query_as::<_, OrderRecord>(
        r#"
        INSERT INTO orders (
            id,
            order_number,
            user_id,
            status,
            subtotal_cents,
            shipping_cents,
            total_cents,
            shipping_snapshot
        )
        VALUES ($1, $2, $3, 'paid', $4, $5, $6, $7)
        RETURNING
            id,
            order_number,
            status,
            subtotal_cents,
            shipping_cents,
            total_cents,
            shipping_snapshot,
            created_at,
            updated_at
        "#,
    )
    .bind(order_id)
    .bind(order_number)
    .bind(session.user_id)
    .bind(subtotal_cents)
    .bind(shipping_cents)
    .bind(total_cents)
    .bind(shipping_snapshot)
    .fetch_one(&mut *transaction)
    .await?;

    let mut order_items = Vec::with_capacity(selected.len());
    for (variant, quantity, line_total_cents) in selected {
        let update = sqlx::query(
            r#"
            UPDATE product_variants
            SET stock = stock - $1
            WHERE id = $2 AND stock >= $1
            "#,
        )
        .bind(quantity)
        .bind(variant.id)
        .execute(&mut *transaction)
        .await?;
        if update.rows_affected() != 1 {
            return Err(ApiError::conflict(
                "insufficient_stock",
                "Stock changed while the order was being created",
                json!({ "variant_id": variant.id }),
            ));
        }

        let item = sqlx::query_as::<_, OrderItemRecord>(
            r#"
            INSERT INTO order_items (
                id,
                order_id,
                product_id,
                variant_id,
                product_name,
                variant_name,
                sku,
                unit_price_cents,
                quantity,
                line_total_cents
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
            RETURNING
                id,
                product_id,
                variant_id,
                product_name,
                variant_name,
                sku,
                unit_price_cents,
                quantity,
                line_total_cents
            "#,
        )
        .bind(Uuid::new_v4())
        .bind(order_id)
        .bind(variant.product_id)
        .bind(variant.id)
        .bind(variant.product_name)
        .bind(variant.variant_name)
        .bind(variant.sku)
        .bind(variant.price_cents)
        .bind(quantity)
        .bind(line_total_cents)
        .fetch_one(&mut *transaction)
        .await?;
        order_items.push(item);
    }

    transaction.commit().await?;
    Ok(Json(order(order_record, order_items)))
}

fn validate_items(input: &CheckoutInput) -> ApiResult<BTreeMap<Uuid, i32>> {
    if input.items.is_empty() || input.items.len() > 50 {
        return Err(ApiError::validation(
            json!({ "items": "A checkout must contain between 1 and 50 items" }),
        ));
    }

    let mut quantities = BTreeMap::<Uuid, i32>::new();
    for item in &input.items {
        if !(1..=99).contains(&item.quantity) {
            return Err(ApiError::validation(json!({
                "items": "Each quantity must be between 1 and 99",
                "variant_id": item.variant_id
            })));
        }
        let quantity = quantities.entry(item.variant_id).or_default();
        *quantity = quantity.checked_add(item.quantity).ok_or_else(|| {
            ApiError::validation(json!({ "items": "Combined item quantity is too large" }))
        })?;
        if *quantity > 99 {
            return Err(ApiError::validation(json!({
                "items": "Combined quantity for a variant cannot exceed 99",
                "variant_id": item.variant_id
            })));
        }
    }
    Ok(quantities)
}

fn validate_shipping(input: ShippingInput) -> ApiResult<ShippingInput> {
    let full_name = validate_name(&input.full_name);
    let email = normalize_email(&input.email);
    let address_line1 = input.address_line1.trim().to_owned();
    let address_line2 = input
        .address_line2
        .map(|value| value.trim().to_owned())
        .filter(|value| !value.is_empty());
    let city = input.city.trim().to_owned();
    let state = input
        .state
        .map(|value| value.trim().to_owned())
        .filter(|value| !value.is_empty());
    let postal_code = input.postal_code.trim().to_owned();
    let country = input.country.trim().to_owned();

    let mut errors = serde_json::Map::new();
    if full_name.is_none() {
        errors.insert("full_name".into(), "Enter a valid full name".into());
    }
    if !validate_email(&email) {
        errors.insert("email".into(), "Enter a valid email address".into());
    }
    if address_line1.is_empty() || address_line1.chars().count() > 200 {
        errors.insert(
            "address_line1".into(),
            "Address must contain between 1 and 200 characters".into(),
        );
    }
    if address_line2
        .as_ref()
        .is_some_and(|value| value.chars().count() > 200)
    {
        errors.insert(
            "address_line2".into(),
            "Address line 2 cannot exceed 200 characters".into(),
        );
    }
    if city.is_empty() || city.chars().count() > 100 {
        errors.insert(
            "city".into(),
            "City must contain between 1 and 100 characters".into(),
        );
    }
    if state
        .as_ref()
        .is_some_and(|value| value.chars().count() > 100)
    {
        errors.insert(
            "state".into(),
            "State or region cannot exceed 100 characters".into(),
        );
    }
    if postal_code.is_empty() || postal_code.chars().count() > 32 {
        errors.insert(
            "postal_code".into(),
            "Postal code must contain between 1 and 32 characters".into(),
        );
    }
    if country.is_empty() || country.chars().count() > 100 {
        errors.insert(
            "country".into(),
            "Country must contain between 1 and 100 characters".into(),
        );
    }
    if !errors.is_empty() {
        return Err(ApiError::validation(Value::Object(errors)));
    }

    Ok(ShippingInput {
        full_name: full_name.expect("validated full name exists"),
        email,
        address_line1,
        address_line2,
        city,
        state,
        postal_code,
        country,
    })
}

fn new_order_number() -> String {
    let suffix = Uuid::new_v4()
        .simple()
        .to_string()
        .chars()
        .take(10)
        .collect::<String>()
        .to_ascii_uppercase();
    format!("SW-{}-{suffix}", chrono::Utc::now().format("%Y%m%d"))
}
