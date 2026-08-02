use axum::{
    Router,
    body::Body,
    http::{
        Request, Response, StatusCode,
        header::{CONTENT_TYPE, COOKIE, ORIGIN, SET_COOKIE},
    },
};
use http_body_util::BodyExt;
use serde_json::{Value, json};
use sqlx::PgPool;
use switchyard_api::{AppState, build_app, config::Config, db};
use tower::ServiceExt;
use uuid::Uuid;

const FRONTEND_ORIGIN: &str = "http://localhost:5173";

fn test_app(pool: PgPool) -> Router {
    let config = Config::for_tests("postgres://test.invalid/switchyard".into());
    build_app(AppState::new(pool, config))
}

async fn response_json(response: Response<Body>) -> Value {
    let bytes = response
        .into_body()
        .collect()
        .await
        .expect("response body should be readable")
        .to_bytes();
    serde_json::from_slice(&bytes).expect("response should contain JSON")
}

fn request(method: &str, uri: &str, body: Option<Value>) -> Request<Body> {
    let mut builder = Request::builder().method(method).uri(uri);
    if body.is_some() {
        builder = builder
            .header(CONTENT_TYPE, "application/json")
            .header(ORIGIN, FRONTEND_ORIGIN);
    }
    builder
        .body(match body {
            Some(value) => Body::from(value.to_string()),
            None => Body::empty(),
        })
        .expect("request should build")
}

async fn login(app: &Router, email: &str, password: &str) -> (String, String) {
    let response = app
        .clone()
        .oneshot(request(
            "POST",
            "/api/auth/login",
            Some(json!({ "email": email, "password": password })),
        ))
        .await
        .expect("login request should complete");
    assert_eq!(response.status(), StatusCode::OK);

    let cookie = response
        .headers()
        .get(SET_COOKIE)
        .expect("login should set a session cookie")
        .to_str()
        .expect("session cookie should be valid text")
        .split(';')
        .next()
        .expect("session cookie should have a value")
        .to_owned();
    let body = response_json(response).await;
    let csrf = body["csrf_token"]
        .as_str()
        .expect("login should return a CSRF token")
        .to_owned();
    (cookie, csrf)
}

#[sqlx::test]
#[ignore = "requires a disposable PostgreSQL DATABASE_URL"]
async fn registration_creates_account_and_session(pool: PgPool) {
    let app = test_app(pool.clone());
    let response = app
        .clone()
        .oneshot(request(
            "POST",
            "/api/auth/register",
            Some(json!({
                "name": "Ada Developer",
                "email": " ADA@EXAMPLE.COM ",
                "password": "correct-horse"
            })),
        ))
        .await
        .expect("registration request should complete");
    assert_eq!(response.status(), StatusCode::CREATED);

    let cookie = response
        .headers()
        .get(SET_COOKIE)
        .expect("registration should set a session cookie")
        .to_str()
        .expect("session cookie should be valid text")
        .split(';')
        .next()
        .expect("session cookie should have a value")
        .to_owned();
    let body = response_json(response).await;
    assert_eq!(body["user"]["email"], "ada@example.com");
    assert!(
        body["csrf_token"]
            .as_str()
            .is_some_and(|token| !token.is_empty())
    );

    let session = app
        .oneshot(
            Request::builder()
                .uri("/api/auth/session")
                .header(COOKIE, cookie)
                .body(Body::empty())
                .expect("session request should build"),
        )
        .await
        .expect("session request should complete");
    assert_eq!(session.status(), StatusCode::OK);
    assert_eq!(
        response_json(session).await["user"]["name"],
        "Ada Developer"
    );

    let stored_hash: String =
        sqlx::query_scalar("SELECT password_hash FROM users WHERE email = 'ada@example.com'")
            .fetch_one(&pool)
            .await
            .expect("registered user should be stored");
    assert_ne!(stored_hash, "correct-horse");
    assert!(stored_hash.starts_with("$argon2"));
}

#[sqlx::test]
#[ignore = "requires a disposable PostgreSQL DATABASE_URL"]
async fn authentication_creates_and_reads_session(pool: PgPool) {
    db::seed_demo_users(&pool)
        .await
        .expect("demo users should seed");
    let app = test_app(pool);
    let (cookie, _csrf) = login(&app, " DEMO@switchyard.dev ", "demo12345").await;

    let response = app
        .oneshot(
            Request::builder()
                .uri("/api/auth/session")
                .header(COOKIE, cookie)
                .body(Body::empty())
                .expect("session request should build"),
        )
        .await
        .expect("session request should complete");
    assert_eq!(response.status(), StatusCode::OK);
    let body = response_json(response).await;
    assert_eq!(body["user"]["email"], "demo@switchyard.dev");
    assert_eq!(body["user"]["role"], "customer");
    assert!(
        body["csrf_token"]
            .as_str()
            .is_some_and(|token| !token.is_empty())
    );
}

#[sqlx::test]
#[ignore = "requires a disposable PostgreSQL DATABASE_URL"]
async fn customer_is_denied_admin_access(pool: PgPool) {
    db::seed_demo_users(&pool)
        .await
        .expect("demo users should seed");
    let app = test_app(pool);
    let (customer_cookie, _) = login(&app, "demo@switchyard.dev", "demo12345").await;

    let denied = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/admin/dashboard")
                .header(COOKIE, customer_cookie)
                .body(Body::empty())
                .expect("admin request should build"),
        )
        .await
        .expect("admin request should complete");
    assert_eq!(denied.status(), StatusCode::FORBIDDEN);

    let (admin_cookie, _) = login(&app, "admin@switchyard.dev", "admin12345").await;
    let allowed = app
        .oneshot(
            Request::builder()
                .uri("/api/admin/dashboard")
                .header(COOKIE, admin_cookie)
                .body(Body::empty())
                .expect("admin request should build"),
        )
        .await
        .expect("admin request should complete");
    assert_eq!(allowed.status(), StatusCode::OK);
}

#[sqlx::test]
#[ignore = "requires a disposable PostgreSQL DATABASE_URL"]
async fn product_listing_filters_sorts_and_paginates(pool: PgPool) {
    let app = test_app(pool);
    let response = app
        .oneshot(request(
            "GET",
            "/api/products?category=keyboards&sort=price_asc&limit=3&offset=0",
            None,
        ))
        .await
        .expect("product request should complete");
    assert_eq!(response.status(), StatusCode::OK);

    let body = response_json(response).await;
    assert_eq!(body["total"], 5);
    let items = body["items"].as_array().expect("items should be an array");
    assert_eq!(items.len(), 3);
    assert!(items.windows(2).all(|window| {
        window[0]["price_cents"].as_i64().expect("price")
            <= window[1]["price_cents"].as_i64().expect("price")
    }));
}

#[sqlx::test]
#[ignore = "requires a disposable PostgreSQL DATABASE_URL"]
async fn checkout_decrements_stock_and_creates_paid_order(pool: PgPool) {
    db::seed_demo_users(&pool)
        .await
        .expect("demo users should seed");
    let variant_id = Uuid::parse_str("30000000-0000-4000-8000-000000000001")
        .expect("static variant UUID should parse");
    let (stock_before, unit_price): (i32, i64) =
        sqlx::query_as("SELECT stock, price_cents FROM product_variants WHERE id = $1")
            .bind(variant_id)
            .fetch_one(&pool)
            .await
            .expect("seeded variant should exist");

    let app = test_app(pool.clone());
    let (cookie, csrf) = login(&app, "demo@switchyard.dev", "demo12345").await;
    let mut checkout_request = request(
        "POST",
        "/api/checkout",
        Some(json!({
            "items": [{ "variant_id": variant_id, "quantity": 2 }],
            "shipping": {
                "full_name": "Demo Customer",
                "email": "demo@switchyard.dev",
                "address_line1": "12 Platform Way",
                "city": "Portland",
                "postal_code": "97205",
                "country": "US"
            }
        })),
    );
    checkout_request
        .headers_mut()
        .insert(COOKIE, cookie.parse().expect("valid cookie header"));
    checkout_request
        .headers_mut()
        .insert("x-csrf-token", csrf.parse().expect("valid CSRF header"));

    let response = app
        .oneshot(checkout_request)
        .await
        .expect("checkout request should complete");
    assert_eq!(response.status(), StatusCode::OK);
    let body = response_json(response).await;
    assert_eq!(body["status"], "paid");
    assert_eq!(body["total_cents"], unit_price * 2);
    assert_eq!(body["items"][0]["quantity"], 2);

    let stock_after: i32 = sqlx::query_scalar("SELECT stock FROM product_variants WHERE id = $1")
        .bind(variant_id)
        .fetch_one(&pool)
        .await
        .expect("updated stock should load");
    assert_eq!(stock_after, stock_before - 2);

    let order_count: i64 = sqlx::query_scalar("SELECT COUNT(*)::BIGINT FROM orders")
        .fetch_one(&pool)
        .await
        .expect("order count should load");
    let item_count: i64 = sqlx::query_scalar("SELECT COUNT(*)::BIGINT FROM order_items")
        .fetch_one(&pool)
        .await
        .expect("order item count should load");
    assert_eq!(order_count, 1);
    assert_eq!(item_count, 1);
}

#[sqlx::test]
#[ignore = "requires a disposable PostgreSQL DATABASE_URL"]
async fn concurrent_checkouts_cannot_oversell_inventory(pool: PgPool) {
    db::seed_demo_users(&pool)
        .await
        .expect("demo users should seed");
    let variant_id = Uuid::parse_str("30000000-0000-4000-8000-000000000001")
        .expect("static variant UUID should parse");
    sqlx::query("UPDATE product_variants SET stock = 1 WHERE id = $1")
        .bind(variant_id)
        .execute(&pool)
        .await
        .expect("variant stock should update");

    let app = test_app(pool.clone());
    let (first_cookie, first_csrf) = login(&app, "demo@switchyard.dev", "demo12345").await;
    let (second_cookie, second_csrf) = login(&app, "demo@switchyard.dev", "demo12345").await;

    let checkout_request = |cookie: String, csrf: String| {
        let mut request = request(
            "POST",
            "/api/checkout",
            Some(json!({
                "items": [{ "variant_id": variant_id, "quantity": 1 }],
                "shipping": {
                    "full_name": "Concurrent Customer",
                    "email": "demo@switchyard.dev",
                    "address_line1": "1 Locking Lane",
                    "city": "Portland",
                    "state": "OR",
                    "postal_code": "97205",
                    "country": "US"
                }
            })),
        );
        request
            .headers_mut()
            .insert(COOKIE, cookie.parse().expect("valid cookie header"));
        request
            .headers_mut()
            .insert("x-csrf-token", csrf.parse().expect("valid CSRF header"));
        request
    };

    let first_request = checkout_request(first_cookie, first_csrf);
    let second_request = checkout_request(second_cookie, second_csrf);
    let (first_response, second_response) = tokio::join!(
        app.clone().oneshot(first_request),
        app.oneshot(second_request)
    );
    let first_response = first_response.expect("first checkout should complete");
    let second_response = second_response.expect("second checkout should complete");
    let mut statuses = [first_response.status(), second_response.status()];
    statuses.sort_by_key(|status| status.as_u16());
    assert_eq!(statuses, [StatusCode::OK, StatusCode::CONFLICT]);

    let stock: i32 = sqlx::query_scalar("SELECT stock FROM product_variants WHERE id = $1")
        .bind(variant_id)
        .fetch_one(&pool)
        .await
        .expect("variant stock should load");
    let orders: i64 = sqlx::query_scalar("SELECT COUNT(*)::BIGINT FROM orders")
        .fetch_one(&pool)
        .await
        .expect("order count should load");
    assert_eq!(stock, 0);
    assert_eq!(orders, 1);
}

#[tokio::test]
async fn openapi_and_json_fallback_are_available_without_database() {
    let pool = sqlx::postgres::PgPoolOptions::new()
        .connect_lazy("postgres://postgres:postgres@localhost/switchyard")
        .expect("test database URL should parse");
    let app = test_app(pool);

    let openapi = app
        .clone()
        .oneshot(request("GET", "/api/openapi.json", None))
        .await
        .expect("OpenAPI request should complete");
    assert_eq!(openapi.status(), StatusCode::OK);
    let openapi_body = response_json(openapi).await;
    assert!(openapi_body["paths"]["/api/checkout"].is_object());
    assert!(openapi_body["paths"]["/api/admin/products"].is_object());

    let missing = app
        .oneshot(request("GET", "/api/does-not-exist", None))
        .await
        .expect("fallback request should complete");
    assert_eq!(missing.status(), StatusCode::NOT_FOUND);
    assert_eq!(response_json(missing).await["code"], "not_found");
}
