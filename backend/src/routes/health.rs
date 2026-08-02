use axum::{Json, extract::State};

use crate::{
    AppState,
    error::{ApiError, ApiResult, ErrorResponse},
    models::HealthResponse,
};

#[utoipa::path(
    get,
    path = "/api/health",
    tag = "System",
    responses((status = 200, description = "Process is healthy", body = HealthResponse))
)]
pub async fn health() -> Json<HealthResponse> {
    Json(HealthResponse {
        status: "ok".into(),
        service: "switchyard-api".into(),
    })
}

#[utoipa::path(
    get,
    path = "/api/readiness",
    tag = "System",
    responses(
        (status = 200, description = "Database is reachable", body = HealthResponse),
        (status = 503, description = "Database is unavailable", body = ErrorResponse)
    )
)]
pub async fn readiness(State(state): State<AppState>) -> ApiResult<Json<HealthResponse>> {
    sqlx::query_scalar::<_, i32>("SELECT 1")
        .fetch_one(&state.pool)
        .await
        .map_err(|error| {
            tracing::warn!(error = ?error, "readiness database check failed");
            ApiError::service_unavailable("The database is unavailable")
        })?;

    Ok(Json(HealthResponse {
        status: "ready".into(),
        service: "switchyard-api".into(),
    }))
}
