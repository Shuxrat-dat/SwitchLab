use axum::{Json, extract::State};
use serde_json::json;
use sqlx::{PgPool, Postgres, QueryBuilder};
use uuid::Uuid;

use crate::{
    AppState,
    error::{ApiError, ApiResult, ErrorResponse},
    extract::{ApiPath, ApiQuery},
    models::{
        Category, CategoryRecord, ProductDetail, ProductListRecord, ProductPage, ProductQuery,
        ProductRecord, VariantRecord, product_detail,
    },
};

#[utoipa::path(
    get,
    path = "/api/categories",
    tag = "Catalog",
    responses(
        (status = 200, description = "Catalog categories", body = [Category]),
        (status = 500, body = ErrorResponse)
    )
)]
pub async fn categories(State(state): State<AppState>) -> ApiResult<Json<Vec<Category>>> {
    let rows = sqlx::query_as::<_, CategoryRecord>(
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
    .fetch_all(&state.pool)
    .await?;

    Ok(Json(rows.into_iter().map(Into::into).collect()))
}

#[utoipa::path(
    get,
    path = "/api/products",
    tag = "Catalog",
    params(ProductQuery),
    responses(
        (status = 200, description = "Filtered product page", body = ProductPage),
        (status = 400, body = ErrorResponse),
        (status = 500, body = ErrorResponse)
    )
)]
pub async fn products(
    State(state): State<AppState>,
    ApiQuery(query): ApiQuery<ProductQuery>,
) -> ApiResult<Json<ProductPage>> {
    Ok(Json(query_products(&state.pool, &query).await?))
}

#[utoipa::path(
    get,
    path = "/api/products/{slug}",
    tag = "Catalog",
    params(("slug" = String, Path, description = "Product slug")),
    responses(
        (status = 200, description = "Product detail", body = ProductDetail),
        (status = 404, body = ErrorResponse),
        (status = 500, body = ErrorResponse)
    )
)]
pub async fn product(
    State(state): State<AppState>,
    ApiPath(slug): ApiPath<String>,
) -> ApiResult<Json<ProductDetail>> {
    if slug.len() > 120 {
        return Err(ApiError::not_found("Product"));
    }
    let product = load_product_by_slug(&state.pool, &slug).await?;
    Ok(Json(product))
}

pub(crate) async fn query_products(pool: &PgPool, query: &ProductQuery) -> ApiResult<ProductPage> {
    let limit = query.limit.unwrap_or(24);
    let offset = query.offset.unwrap_or(0);
    if !(1..=100).contains(&limit) {
        return Err(ApiError::bad_request(
            "invalid_limit",
            "limit must be between 1 and 100",
            json!({ "limit": limit }),
        ));
    }
    if offset < 0 {
        return Err(ApiError::bad_request(
            "invalid_offset",
            "offset cannot be negative",
            json!({ "offset": offset }),
        ));
    }

    let search = query
        .search
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_owned);
    if search.as_ref().is_some_and(|value| value.len() > 200) {
        return Err(ApiError::bad_request(
            "invalid_search",
            "search cannot exceed 200 characters",
            serde_json::Value::Null,
        ));
    }
    let category = query
        .category
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_ascii_lowercase);
    let sort = query.sort.as_deref().unwrap_or("featured");
    if !matches!(sort, "featured" | "price_asc" | "price_desc" | "newest") {
        return Err(ApiError::bad_request(
            "invalid_sort",
            "sort must be featured, price_asc, price_desc, or newest",
            json!({ "sort": sort }),
        ));
    }

    let mut count_query: QueryBuilder<'_, Postgres> = QueryBuilder::new(
        "SELECT COUNT(*)::BIGINT FROM products p JOIN categories c ON c.id = p.category_id WHERE TRUE",
    );
    push_filters(
        &mut count_query,
        search.as_deref(),
        category.as_deref(),
        query.featured,
    );
    let total = count_query
        .build_query_scalar::<i64>()
        .fetch_one(pool)
        .await?;

    let mut products_query: QueryBuilder<'_, Postgres> = QueryBuilder::new(
        r#"
        SELECT
            p.id,
            p.name,
            p.slug,
            p.description,
            p.price_cents,
            p.featured,
            p.image_url,
            c.id AS category_id,
            c.name AS category_name,
            c.slug AS category_slug,
            COALESCE(SUM(v.stock), 0)::BIGINT AS total_stock,
            p.created_at
        FROM products p
        JOIN categories c ON c.id = p.category_id
        LEFT JOIN product_variants v ON v.product_id = p.id
        WHERE TRUE
        "#,
    );
    push_filters(
        &mut products_query,
        search.as_deref(),
        category.as_deref(),
        query.featured,
    );
    products_query.push(" GROUP BY p.id, c.id ORDER BY ");
    match sort {
        "price_asc" => products_query.push("p.price_cents ASC, p.name ASC"),
        "price_desc" => products_query.push("p.price_cents DESC, p.name ASC"),
        "newest" => products_query.push("p.created_at DESC, p.name ASC"),
        _ => products_query.push("p.featured DESC, p.created_at DESC, p.name ASC"),
    };
    products_query
        .push(" LIMIT ")
        .push_bind(limit)
        .push(" OFFSET ")
        .push_bind(offset);

    let rows = products_query
        .build_query_as::<ProductListRecord>()
        .fetch_all(pool)
        .await?;

    Ok(ProductPage {
        items: rows.into_iter().map(Into::into).collect(),
        total,
        limit,
        offset,
    })
}

fn push_filters<'args>(
    builder: &mut QueryBuilder<'args, Postgres>,
    search: Option<&'args str>,
    category: Option<&'args str>,
    featured: Option<bool>,
) {
    if let Some(search) = search {
        let pattern = format!("%{search}%");
        builder
            .push(" AND (p.name ILIKE ")
            .push_bind(pattern.clone())
            .push(" OR p.description ILIKE ")
            .push_bind(pattern)
            .push(')');
    }
    if let Some(category) = category {
        builder
            .push(" AND c.slug = ")
            .push_bind(category.to_owned());
    }
    if let Some(featured) = featured {
        builder.push(" AND p.featured = ").push_bind(featured);
    }
}

pub(crate) async fn load_product_by_slug(pool: &PgPool, slug: &str) -> ApiResult<ProductDetail> {
    let row = sqlx::query_as::<_, ProductRecord>(
        r#"
        SELECT
            p.id,
            p.name,
            p.slug,
            p.description,
            p.price_cents,
            p.featured,
            p.image_url,
            p.gallery,
            p.specs,
            c.id AS category_id,
            c.name AS category_name,
            c.slug AS category_slug,
            p.created_at,
            p.updated_at
        FROM products p
        JOIN categories c ON c.id = p.category_id
        WHERE p.slug = $1
        "#,
    )
    .bind(slug)
    .fetch_optional(pool)
    .await?
    .ok_or_else(|| ApiError::not_found("Product"))?;

    load_product_variants(pool, row).await
}

pub(crate) async fn load_product(pool: &PgPool, id: Uuid) -> ApiResult<ProductDetail> {
    let row = sqlx::query_as::<_, ProductRecord>(
        r#"
        SELECT
            p.id,
            p.name,
            p.slug,
            p.description,
            p.price_cents,
            p.featured,
            p.image_url,
            p.gallery,
            p.specs,
            c.id AS category_id,
            c.name AS category_name,
            c.slug AS category_slug,
            p.created_at,
            p.updated_at
        FROM products p
        JOIN categories c ON c.id = p.category_id
        WHERE p.id = $1
        "#,
    )
    .bind(id)
    .fetch_optional(pool)
    .await?
    .ok_or_else(|| ApiError::not_found("Product"))?;

    load_product_variants(pool, row).await
}

async fn load_product_variants(pool: &PgPool, product: ProductRecord) -> ApiResult<ProductDetail> {
    let variants = sqlx::query_as::<_, VariantRecord>(
        r#"
        SELECT id, name, sku, price_cents, stock, attributes
        FROM product_variants
        WHERE product_id = $1
        ORDER BY price_cents, name
        "#,
    )
    .bind(product.id)
    .fetch_all(pool)
    .await?;

    Ok(product_detail(product, variants))
}
