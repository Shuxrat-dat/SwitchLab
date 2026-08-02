use std::{borrow::Cow, fmt};

use axum::{
    Json,
    http::StatusCode,
    response::{IntoResponse, Response},
};
use serde::Serialize;
use serde_json::{Value, json};
use tracing::error;
use utoipa::ToSchema;

pub type ApiResult<T> = Result<T, ApiError>;

#[derive(Serialize, ToSchema)]
pub struct ErrorResponse {
    pub code: String,
    pub message: String,
    pub details: Value,
}

pub struct ApiError {
    status: StatusCode,
    code: Cow<'static, str>,
    message: Cow<'static, str>,
    details: Value,
    source: Option<anyhow::Error>,
}

impl ApiError {
    pub fn bad_request(
        code: &'static str,
        message: impl Into<Cow<'static, str>>,
        details: Value,
    ) -> Self {
        Self::new(StatusCode::BAD_REQUEST, code, message, details)
    }

    pub fn validation(details: Value) -> Self {
        Self::bad_request(
            "validation_error",
            "One or more fields are invalid",
            details,
        )
    }

    pub fn unauthorized() -> Self {
        Self::new(
            StatusCode::UNAUTHORIZED,
            "authentication_required",
            "Authentication is required",
            Value::Null,
        )
    }

    pub fn invalid_credentials() -> Self {
        Self::new(
            StatusCode::UNAUTHORIZED,
            "invalid_credentials",
            "Invalid email or password",
            Value::Null,
        )
    }

    pub fn forbidden(code: &'static str, message: &'static str) -> Self {
        Self::new(StatusCode::FORBIDDEN, code, message, Value::Null)
    }

    pub fn not_found(resource: &'static str) -> Self {
        Self::new(
            StatusCode::NOT_FOUND,
            "not_found",
            format!("{resource} was not found"),
            json!({ "resource": resource }),
        )
    }

    pub fn method_not_allowed() -> Self {
        Self::new(
            StatusCode::METHOD_NOT_ALLOWED,
            "method_not_allowed",
            "The HTTP method is not allowed for this route",
            Value::Null,
        )
    }

    pub fn conflict(
        code: &'static str,
        message: impl Into<Cow<'static, str>>,
        details: Value,
    ) -> Self {
        Self::new(StatusCode::CONFLICT, code, message, details)
    }

    pub fn service_unavailable(message: &'static str) -> Self {
        Self::new(
            StatusCode::SERVICE_UNAVAILABLE,
            "service_unavailable",
            message,
            Value::Null,
        )
    }

    pub fn internal(error: impl Into<anyhow::Error>) -> Self {
        Self {
            status: StatusCode::INTERNAL_SERVER_ERROR,
            code: "internal_error".into(),
            message: "An unexpected error occurred".into(),
            details: Value::Null,
            source: Some(error.into()),
        }
    }

    fn new(
        status: StatusCode,
        code: impl Into<Cow<'static, str>>,
        message: impl Into<Cow<'static, str>>,
        details: Value,
    ) -> Self {
        Self {
            status,
            code: code.into(),
            message: message.into(),
            details,
            source: None,
        }
    }
}

impl fmt::Debug for ApiError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter
            .debug_struct("ApiError")
            .field("status", &self.status)
            .field("code", &self.code)
            .field("message", &self.message)
            .field("details", &self.details)
            .field("source", &self.source)
            .finish()
    }
}

impl fmt::Display for ApiError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(formatter, "{}: {}", self.code, self.message)
    }
}

impl std::error::Error for ApiError {}

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        if let Some(source) = &self.source {
            error!(error = ?source, code = %self.code, "request failed");
        }

        let body = ErrorResponse {
            code: self.code.into_owned(),
            message: self.message.into_owned(),
            details: self.details,
        };
        (self.status, Json(body)).into_response()
    }
}

impl From<sqlx::Error> for ApiError {
    fn from(error: sqlx::Error) -> Self {
        if let sqlx::Error::Database(database_error) = &error {
            match database_error.code().as_deref() {
                Some("23505") => {
                    return Self::conflict(
                        "resource_conflict",
                        "A resource with those values already exists",
                        Value::Null,
                    );
                }
                Some("23503") => {
                    return Self::conflict(
                        "resource_in_use",
                        "This resource is referenced by another record",
                        Value::Null,
                    );
                }
                Some("23514") | Some("22001") | Some("22P02") => {
                    return Self::bad_request(
                        "invalid_data",
                        "The supplied data could not be stored",
                        Value::Null,
                    );
                }
                _ => {}
            }
        }

        Self::internal(error)
    }
}
