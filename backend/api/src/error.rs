use std::collections::HashMap;

use axum::extract::rejection::JsonRejection;
use axum::extract::{FromRequest, Request};
use axum::http::{header, HeaderValue, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::Json;
use sea_orm::{DbErr, RuntimeErr, SqlErr};
use serde::de::DeserializeOwned;
use serde::Serialize;

const PROBLEM_BASE: &str = "https://tendyra.dev/problems/";

#[derive(Debug, Serialize)]
pub struct ProblemDetails {
    #[serde(rename = "type")]
    pub kind: String,
    pub title: &'static str,
    pub status: u16,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub detail: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub errors: Option<HashMap<String, Vec<String>>>,
}

#[derive(Debug)]
pub enum AppError {
    Validation(HashMap<String, Vec<String>>),
    Unprocessable(HashMap<String, Vec<String>>),
    BadRequest(String),
    Unauthorized(String),
    Forbidden(String),
    NotFound(String),
    Conflict {
        code: &'static str,
        title: &'static str,
        detail: String,
    },
    ServiceUnavailable(String),
    Internal,
}

impl AppError {
    pub fn insufficient_stock() -> Self {
        Self::Conflict {
            code: "insufficient_stock",
            title: "Insufficient stock",
            detail: "Insufficient stock for the requested operation".to_string(),
        }
    }

    pub fn store_closed() -> Self {
        Self::Conflict {
            code: "store_closed",
            title: "Store closed",
            detail: "This store is not accepting orders right now".to_string(),
        }
    }

    pub fn conflict(detail: impl Into<String>) -> Self {
        Self::Conflict {
            code: "conflict",
            title: "Conflict",
            detail: detail.into(),
        }
    }

    pub fn validation_field(field: impl Into<String>, msg: impl Into<String>) -> Self {
        let mut map = HashMap::new();
        map.insert(field.into(), vec![msg.into()]);
        Self::Validation(map)
    }

    pub fn unprocessable_field(field: impl Into<String>, msg: impl Into<String>) -> Self {
        let mut map = HashMap::new();
        map.insert(field.into(), vec![msg.into()]);
        Self::Unprocessable(map)
    }

    fn status_and_body(&self) -> (StatusCode, ProblemDetails) {
        match self {
            Self::Validation(errors) => (
                StatusCode::BAD_REQUEST,
                ProblemDetails {
                    kind: format!("{PROBLEM_BASE}validation_error"),
                    title: "Validation failed",
                    status: 400,
                    detail: Some("One or more fields are invalid".to_string()),
                    errors: Some(errors.clone()),
                },
            ),
            Self::Unprocessable(errors) => (
                StatusCode::UNPROCESSABLE_ENTITY,
                ProblemDetails {
                    kind: format!("{PROBLEM_BASE}unprocessable_entity"),
                    title: "Unprocessable entity",
                    status: 422,
                    detail: Some("One or more fields are invalid".to_string()),
                    errors: Some(errors.clone()),
                },
            ),
            Self::BadRequest(detail) => (
                StatusCode::BAD_REQUEST,
                ProblemDetails {
                    kind: format!("{PROBLEM_BASE}bad_request"),
                    title: "Bad request",
                    status: 400,
                    detail: Some(detail.clone()),
                    errors: None,
                },
            ),
            Self::Unauthorized(detail) => (
                StatusCode::UNAUTHORIZED,
                ProblemDetails {
                    kind: format!("{PROBLEM_BASE}unauthorized"),
                    title: "Unauthorized",
                    status: 401,
                    detail: Some(detail.clone()),
                    errors: None,
                },
            ),
            Self::Forbidden(detail) => (
                StatusCode::FORBIDDEN,
                ProblemDetails {
                    kind: format!("{PROBLEM_BASE}forbidden"),
                    title: "Forbidden",
                    status: 403,
                    detail: Some(detail.clone()),
                    errors: None,
                },
            ),
            Self::NotFound(detail) => (
                StatusCode::NOT_FOUND,
                ProblemDetails {
                    kind: format!("{PROBLEM_BASE}not_found"),
                    title: "Not found",
                    status: 404,
                    detail: Some(detail.clone()),
                    errors: None,
                },
            ),
            Self::Conflict {
                code,
                title,
                detail,
            } => (
                StatusCode::CONFLICT,
                ProblemDetails {
                    kind: format!("{PROBLEM_BASE}{code}"),
                    title,
                    status: 409,
                    detail: Some(detail.clone()),
                    errors: None,
                },
            ),
            Self::ServiceUnavailable(detail) => (
                StatusCode::SERVICE_UNAVAILABLE,
                ProblemDetails {
                    kind: format!("{PROBLEM_BASE}service_unavailable"),
                    title: "Service unavailable",
                    status: 503,
                    detail: Some(detail.clone()),
                    errors: None,
                },
            ),
            Self::Internal => (
                StatusCode::INTERNAL_SERVER_ERROR,
                ProblemDetails {
                    kind: format!("{PROBLEM_BASE}internal_error"),
                    title: "Internal server error",
                    status: 500,
                    detail: Some("An unexpected error occurred".to_string()),
                    errors: None,
                },
            ),
        }
    }
}

impl IntoResponse for AppError {
    fn into_response(self) -> Response {
        let (status, body) = self.status_and_body();
        let mut resp = (status, Json(body)).into_response();
        resp.headers_mut().insert(
            header::CONTENT_TYPE,
            HeaderValue::from_static("application/problem+json"),
        );
        resp
    }
}

pub fn map_sqlstate(sqlstate: Option<&str>) -> Option<AppError> {
    match sqlstate {
        Some("TD001") => Some(AppError::insufficient_stock()),
        Some("TD002") => Some(AppError::NotFound("Resource not found".to_string())),
        Some("TD003") => Some(AppError::Conflict {
            code: "order_cannot_be_cancelled",
            title: "Order cannot be cancelled",
            detail: "Order is in a status that cannot be cancelled".to_string(),
        }),
        Some("22023") => Some(AppError::BadRequest("Invalid order parameters".to_string())),
        Some("23505") => Some(AppError::conflict(
            "A record with the same unique value already exists",
        )),
        Some("23503") => Some(AppError::BadRequest(
            "Referenced resource does not exist".to_string(),
        )),
        Some("23514") => Some(AppError::BadRequest(
            "Value violates a domain constraint".to_string(),
        )),
        _ => None,
    }
}

impl From<DbErr> for AppError {
    fn from(err: DbErr) -> Self {
        if let Some(sql_err) = err.sql_err() {
            match sql_err {
                SqlErr::UniqueConstraintViolation(_) => {
                    return Self::conflict("A record with the same unique value already exists");
                }
                SqlErr::ForeignKeyConstraintViolation(_) => {
                    return Self::BadRequest("Referenced resource does not exist".to_string());
                }
                _ => {}
            }
        }

        let sqlx_code = match &err {
            DbErr::Exec(RuntimeErr::SqlxError(e)) | DbErr::Query(RuntimeErr::SqlxError(e)) => e
                .as_database_error()
                .and_then(|d| d.code())
                .map(|c| c.into_owned()),
            _ => None,
        };

        if let Some(mapped) = map_sqlstate(sqlx_code.as_deref()) {
            return mapped;
        }

        tracing::error!(sqlstate = ?sqlx_code, "database error");
        Self::Internal
    }
}

impl From<validator::ValidationErrors> for AppError {
    fn from(errs: validator::ValidationErrors) -> Self {
        let mut map = HashMap::new();
        for (field, field_errors) in errs.field_errors() {
            let messages = field_errors
                .iter()
                .map(|e| {
                    e.message
                        .as_ref()
                        .map(|m| m.to_string())
                        .unwrap_or_else(|| format!("Invalid value for {field}"))
                })
                .collect();
            map.insert(field.to_string(), messages);
        }
        Self::Validation(map)
    }
}

/// JSON extractor that converts deserialization rejections into RFC 7807 `AppError`.
pub struct AppJson<T>(pub T);

impl<S, T> FromRequest<S> for AppJson<T>
where
    T: DeserializeOwned,
    S: Send + Sync,
{
    type Rejection = AppError;

    async fn from_request(req: Request, state: &S) -> Result<Self, Self::Rejection> {
        match Json::<T>::from_request(req, state).await {
            Ok(Json(val)) => Ok(Self(val)),
            Err(rejection) => {
                let msg = match rejection {
                    JsonRejection::MissingJsonContentType(_) => {
                        "Content-Type must be application/json".to_string()
                    }
                    _ => "Invalid JSON payload".to_string(),
                };
                Err(AppError::BadRequest(msg))
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::body::to_bytes;

    #[tokio::test]
    async fn maps_td001_and_unique_to_409_problem_json() {
        let stock_err = map_sqlstate(Some("TD001")).unwrap();
        let resp = stock_err.into_response();
        assert_eq!(resp.status(), StatusCode::CONFLICT);
        assert_eq!(
            resp.headers().get(header::CONTENT_TYPE).unwrap(),
            "application/problem+json"
        );
        let bytes = to_bytes(resp.into_body(), 16 * 1024).await.unwrap();
        let json: serde_json::Value = serde_json::from_slice(&bytes).unwrap();
        assert_eq!(
            json["type"],
            "https://tendyra.dev/problems/insufficient_stock"
        );
        assert_eq!(json["status"], 409);

        let uniq_err = map_sqlstate(Some("23505")).unwrap();
        assert_eq!(uniq_err.into_response().status(), StatusCode::CONFLICT);
    }

    #[tokio::test]
    async fn internal_error_hides_details() {
        let resp = AppError::Internal.into_response();
        assert_eq!(resp.status(), StatusCode::INTERNAL_SERVER_ERROR);
        let bytes = to_bytes(resp.into_body(), 16 * 1024).await.unwrap();
        let text = String::from_utf8(bytes.to_vec()).unwrap();
        assert!(!text.contains("SELECT"));
        assert!(!text.contains("sqlx"));
    }
}
