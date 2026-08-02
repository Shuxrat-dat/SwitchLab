use anyhow::anyhow;
use axum::{
    Json,
    extract::State,
    http::{HeaderMap, StatusCode},
};
use serde_json::{Value, json};
use tower_cookies::Cookies;
use uuid::Uuid;

use crate::{
    AppState,
    error::{ApiError, ApiResult, ErrorResponse},
    extract::ApiJson,
    models::{LoginInput, MessageResponse, RegisterInput, SessionResponse, UserRecord},
    security::{
        clear_session_cookie, create_session, hash_password, normalize_email, optional_session,
        require_csrf, require_origin, set_session_cookie, validate_email, validate_name,
        validate_password, verify_dummy_password, verify_password,
    },
};

#[utoipa::path(
    get,
    path = "/api/auth/session",
    tag = "Authentication",
    responses(
        (status = 200, description = "Current browser session", body = SessionResponse),
        (status = 500, body = ErrorResponse)
    )
)]
pub async fn session(
    State(state): State<AppState>,
    cookies: Cookies,
) -> ApiResult<Json<SessionResponse>> {
    let session = optional_session(&state, &cookies).await?;
    Ok(Json(match session {
        Some(session) => SessionResponse {
            user: Some(session.user()),
            csrf_token: Some(session.csrf_token),
        },
        None => SessionResponse {
            user: None,
            csrf_token: None,
        },
    }))
}

#[utoipa::path(
    post,
    path = "/api/auth/register",
    tag = "Authentication",
    request_body = RegisterInput,
    responses(
        (status = 201, description = "Account and session created", body = SessionResponse),
        (status = 400, body = ErrorResponse),
        (status = 403, body = ErrorResponse),
        (status = 409, body = ErrorResponse),
        (status = 500, body = ErrorResponse)
    )
)]
pub async fn register(
    State(state): State<AppState>,
    cookies: Cookies,
    headers: HeaderMap,
    ApiJson(input): ApiJson<RegisterInput>,
) -> ApiResult<(StatusCode, Json<SessionResponse>)> {
    require_origin(&state, &headers)?;

    let email = normalize_email(&input.email);
    let name = validate_name(&input.name);
    let mut field_errors = serde_json::Map::new();
    if !validate_email(&email) {
        field_errors.insert(
            "email".into(),
            Value::String("Enter a valid email address".into()),
        );
    }
    if name.is_none() {
        field_errors.insert(
            "name".into(),
            Value::String("Name must contain between 1 and 100 characters".into()),
        );
    }
    if !validate_password(&input.password) {
        field_errors.insert(
            "password".into(),
            Value::String("Password must contain between 8 and 128 characters".into()),
        );
    }
    if !field_errors.is_empty() {
        return Err(ApiError::validation(Value::Object(field_errors)));
    }

    let password_hash = hash_password_off_thread(input.password).await?;
    let user_id = Uuid::new_v4();
    let name = name.expect("validated name exists");
    let insert_result = sqlx::query_as::<_, UserRecord>(
        r#"
        INSERT INTO users (id, name, email, password_hash, role)
        VALUES ($1, $2, $3, $4, 'customer')
        RETURNING id, name, email, password_hash, role, created_at
        "#,
    )
    .bind(user_id)
    .bind(name)
    .bind(&email)
    .bind(password_hash)
    .fetch_one(&state.pool)
    .await;

    let user = match insert_result {
        Ok(user) => user,
        Err(sqlx::Error::Database(error)) if error.code().as_deref() == Some("23505") => {
            return Err(ApiError::conflict(
                "email_already_registered",
                "An account with this email already exists",
                json!({ "field": "email" }),
            ));
        }
        Err(error) => return Err(error.into()),
    };

    let created_session = create_session(&state.pool, &state.config, user.id).await?;
    set_session_cookie(&cookies, &state.config, created_session.token);

    Ok((
        StatusCode::CREATED,
        Json(SessionResponse {
            user: Some(user.public()),
            csrf_token: Some(created_session.csrf_token),
        }),
    ))
}

#[utoipa::path(
    post,
    path = "/api/auth/login",
    tag = "Authentication",
    request_body = LoginInput,
    responses(
        (status = 200, description = "Authenticated session", body = SessionResponse),
        (status = 400, body = ErrorResponse),
        (status = 401, body = ErrorResponse),
        (status = 403, body = ErrorResponse),
        (status = 500, body = ErrorResponse)
    )
)]
pub async fn login(
    State(state): State<AppState>,
    cookies: Cookies,
    headers: HeaderMap,
    ApiJson(input): ApiJson<LoginInput>,
) -> ApiResult<Json<SessionResponse>> {
    require_origin(&state, &headers)?;
    let email = normalize_email(&input.email);

    let user = if validate_email(&email) {
        sqlx::query_as::<_, UserRecord>(
            r#"
            SELECT id, name, email, password_hash, role, created_at
            FROM users
            WHERE email = $1
            "#,
        )
        .bind(&email)
        .fetch_optional(&state.pool)
        .await?
    } else {
        None
    };

    let Some(user) = user else {
        verify_dummy_off_thread(input.password).await?;
        return Err(ApiError::invalid_credentials());
    };
    if !verify_password_off_thread(input.password, user.password_hash.clone()).await? {
        return Err(ApiError::invalid_credentials());
    }

    let created_session = create_session(&state.pool, &state.config, user.id).await?;
    set_session_cookie(&cookies, &state.config, created_session.token);

    Ok(Json(SessionResponse {
        user: Some(user.public()),
        csrf_token: Some(created_session.csrf_token),
    }))
}

#[utoipa::path(
    post,
    path = "/api/auth/logout",
    tag = "Authentication",
    responses(
        (status = 200, description = "Session ended", body = MessageResponse),
        (status = 403, body = ErrorResponse),
        (status = 500, body = ErrorResponse)
    )
)]
pub async fn logout(
    State(state): State<AppState>,
    cookies: Cookies,
    headers: HeaderMap,
) -> ApiResult<Json<MessageResponse>> {
    require_origin(&state, &headers)?;
    if let Some(session) = optional_session(&state, &cookies).await? {
        require_csrf(&headers, &session)?;
        sqlx::query("DELETE FROM sessions WHERE id = $1")
            .bind(session.session_id)
            .execute(&state.pool)
            .await?;
    }
    clear_session_cookie(&cookies, &state.config);

    Ok(Json(MessageResponse {
        message: "Logged out".into(),
    }))
}

async fn hash_password_off_thread(password: String) -> ApiResult<String> {
    tokio::task::spawn_blocking(move || hash_password(&password))
        .await
        .map_err(|error| ApiError::internal(anyhow!(error)))?
}

async fn verify_password_off_thread(password: String, hash: String) -> ApiResult<bool> {
    tokio::task::spawn_blocking(move || verify_password(&password, &hash))
        .await
        .map_err(|error| ApiError::internal(anyhow!(error)))
}

async fn verify_dummy_off_thread(password: String) -> ApiResult<()> {
    tokio::task::spawn_blocking(move || verify_dummy_password(&password))
        .await
        .map_err(|error| ApiError::internal(anyhow!(error)))
}
