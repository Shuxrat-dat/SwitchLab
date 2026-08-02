use std::sync::LazyLock;

use anyhow::anyhow;
use argon2::{
    Argon2, PasswordHash, PasswordHasher, PasswordVerifier,
    password_hash::{SaltString, rand_core::OsRng},
};
use axum::http::{HeaderMap, header::ORIGIN};
use base64::{Engine, engine::general_purpose::URL_SAFE_NO_PAD};
use chrono::{Duration, Utc};
use rand::random;
use sha2::{Digest, Sha256};
use sqlx::PgPool;
use tower_cookies::{
    Cookie, Cookies,
    cookie::{SameSite, time::Duration as CookieDuration},
};
use uuid::Uuid;

use crate::{
    AppState,
    config::Config,
    error::{ApiError, ApiResult},
    models::SessionRecord,
};

pub const SESSION_COOKIE: &str = "switchyard_session";
pub const CSRF_HEADER: &str = "x-csrf-token";

static DUMMY_PASSWORD_HASH: LazyLock<String> =
    LazyLock::new(|| hash_password("not-a-real-password").expect("dummy password must hash"));

pub(crate) struct CreatedSession {
    pub token: String,
    pub csrf_token: String,
}

pub fn normalize_email(email: &str) -> String {
    email.trim().to_ascii_lowercase()
}

pub fn validate_email(email: &str) -> bool {
    let Some((local, domain)) = email.split_once('@') else {
        return false;
    };
    !local.is_empty()
        && domain.contains('.')
        && !domain.starts_with('.')
        && !domain.ends_with('.')
        && email.len() <= 254
        && email.is_ascii()
        && !email.chars().any(char::is_whitespace)
}

pub fn validate_name(name: &str) -> Option<String> {
    let normalized = name.split_whitespace().collect::<Vec<_>>().join(" ");
    if normalized.is_empty() || normalized.chars().count() > 100 {
        None
    } else {
        Some(normalized)
    }
}

pub fn validate_password(password: &str) -> bool {
    (8..=128).contains(&password.chars().count())
}

pub fn validate_slug(slug: &str) -> bool {
    !slug.is_empty()
        && slug.len() <= 120
        && !slug.starts_with('-')
        && !slug.ends_with('-')
        && !slug.contains("--")
        && slug
            .bytes()
            .all(|byte| byte.is_ascii_lowercase() || byte.is_ascii_digit() || byte == b'-')
}

pub fn hash_password(password: &str) -> ApiResult<String> {
    let salt = SaltString::generate(&mut OsRng);
    Argon2::default()
        .hash_password(password.as_bytes(), &salt)
        .map(|hash| hash.to_string())
        .map_err(|error| ApiError::internal(anyhow!(error.to_string())))
}

pub fn verify_password(password: &str, encoded_hash: &str) -> bool {
    let Ok(hash) = PasswordHash::new(encoded_hash) else {
        return false;
    };
    Argon2::default()
        .verify_password(password.as_bytes(), &hash)
        .is_ok()
}

pub fn verify_dummy_password(password: &str) {
    let _ = verify_password(password, &DUMMY_PASSWORD_HASH);
}

pub(crate) async fn create_session(
    pool: &PgPool,
    config: &Config,
    user_id: Uuid,
) -> ApiResult<CreatedSession> {
    let token = random_token();
    let csrf_token = random_token();
    let token_hash = hash_token(&token);
    let expires_at = Utc::now() + Duration::hours(config.session_ttl_hours);

    sqlx::query("DELETE FROM sessions WHERE expires_at <= now()")
        .execute(pool)
        .await?;

    sqlx::query(
        r#"
        INSERT INTO sessions (id, user_id, token_hash, csrf_token, expires_at)
        VALUES ($1, $2, $3, $4, $5)
        "#,
    )
    .bind(Uuid::new_v4())
    .bind(user_id)
    .bind(token_hash)
    .bind(&csrf_token)
    .bind(expires_at)
    .execute(pool)
    .await?;

    Ok(CreatedSession { token, csrf_token })
}

pub(crate) fn set_session_cookie(cookies: &Cookies, config: &Config, token: String) {
    let cookie = Cookie::build((SESSION_COOKIE, token))
        .path("/")
        .http_only(true)
        .same_site(SameSite::Lax)
        .secure(config.session_cookie_secure)
        .max_age(CookieDuration::hours(config.session_ttl_hours))
        .build();
    cookies.add(cookie);
}

pub(crate) fn clear_session_cookie(cookies: &Cookies, config: &Config) {
    let cookie = Cookie::build((SESSION_COOKIE, ""))
        .path("/")
        .http_only(true)
        .same_site(SameSite::Lax)
        .secure(config.session_cookie_secure)
        .max_age(CookieDuration::seconds(0))
        .build();
    cookies.remove(cookie);
}

pub(crate) async fn optional_session(
    state: &AppState,
    cookies: &Cookies,
) -> ApiResult<Option<SessionRecord>> {
    let Some(cookie) = cookies.get(SESSION_COOKIE) else {
        return Ok(None);
    };
    let token_hash = hash_token(cookie.value());

    let session = sqlx::query_as::<_, SessionRecord>(
        r#"
        SELECT
            s.id AS session_id,
            s.user_id,
            s.csrf_token,
            u.name,
            u.email,
            u.role,
            u.created_at AS user_created_at
        FROM sessions s
        JOIN users u ON u.id = s.user_id
        WHERE s.token_hash = $1 AND s.expires_at > now()
        "#,
    )
    .bind(token_hash)
    .fetch_optional(&state.pool)
    .await?;

    if session.is_none() {
        clear_session_cookie(cookies, &state.config);
    }
    Ok(session)
}

pub(crate) async fn require_session(
    state: &AppState,
    cookies: &Cookies,
) -> ApiResult<SessionRecord> {
    optional_session(state, cookies)
        .await?
        .ok_or_else(ApiError::unauthorized)
}

pub(crate) async fn require_admin(state: &AppState, cookies: &Cookies) -> ApiResult<SessionRecord> {
    let session = require_session(state, cookies).await?;
    if session.role != "admin" {
        return Err(ApiError::forbidden(
            "admin_required",
            "Administrator access is required",
        ));
    }
    Ok(session)
}

pub(crate) fn require_origin(state: &AppState, headers: &HeaderMap) -> ApiResult<()> {
    let origin = headers
        .get(ORIGIN)
        .and_then(|value| value.to_str().ok())
        .ok_or_else(|| {
            ApiError::forbidden("invalid_origin", "A trusted Origin header is required")
        })?;

    if !constant_time_eq(origin.as_bytes(), state.config.frontend_origin.as_bytes()) {
        return Err(ApiError::forbidden(
            "invalid_origin",
            "The request origin is not allowed",
        ));
    }
    Ok(())
}

pub(crate) fn require_csrf(headers: &HeaderMap, session: &SessionRecord) -> ApiResult<()> {
    let supplied = headers
        .get(CSRF_HEADER)
        .and_then(|value| value.to_str().ok())
        .ok_or_else(|| ApiError::forbidden("csrf_required", "A valid CSRF token is required"))?;

    if !constant_time_eq(supplied.as_bytes(), session.csrf_token.as_bytes()) {
        return Err(ApiError::forbidden(
            "invalid_csrf_token",
            "The CSRF token is invalid",
        ));
    }
    Ok(())
}

pub fn hash_token(token: &str) -> String {
    hex::encode(Sha256::digest(token.as_bytes()))
}

fn random_token() -> String {
    let bytes: [u8; 32] = random();
    URL_SAFE_NO_PAD.encode(bytes)
}

fn constant_time_eq(left: &[u8], right: &[u8]) -> bool {
    let mut difference = left.len() ^ right.len();
    let max_len = left.len().max(right.len());
    for index in 0..max_len {
        let left_byte = left.get(index).copied().unwrap_or_default();
        let right_byte = right.get(index).copied().unwrap_or_default();
        difference |= usize::from(left_byte ^ right_byte);
    }
    difference == 0
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn email_normalization_and_validation() {
        assert_eq!(
            normalize_email(" Demo@Switchyard.dev "),
            "demo@switchyard.dev"
        );
        assert!(validate_email("demo@switchyard.dev"));
        assert!(!validate_email("not-an-email"));
    }

    #[test]
    fn password_hashes_round_trip() {
        let hash = hash_password("demo12345").expect("password should hash");
        assert!(verify_password("demo12345", &hash));
        assert!(!verify_password("wrong-password", &hash));
    }

    #[test]
    fn constant_time_comparison_handles_lengths() {
        assert!(constant_time_eq(b"same", b"same"));
        assert!(!constant_time_eq(b"same", b"different"));
        assert!(!constant_time_eq(b"short", b"shorter"));
    }
}
