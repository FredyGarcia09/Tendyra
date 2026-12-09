use axum::extract::State;
use axum::http::{header, Method, Request};
use axum::middleware::Next;
use axum::response::Response;
use axum_extra::extract::CookieJar;

use crate::config::Config;
use crate::error::AppError;
use crate::middleware::auth::{ACCESS_COOKIE, CSRF_COOKIE, REFRESH_COOKIE};
use crate::security::tokens::constant_time_eq;
use crate::state::AppState;

pub const CSRF_HEADER: &str = "x-csrf-token";

pub fn is_mutating_method(method: &Method) -> bool {
    matches!(
        *method,
        Method::POST | Method::PUT | Method::PATCH | Method::DELETE
    )
}

pub fn validate_csrf_parts(
    cookie_csrf: Option<&str>,
    header_csrf: Option<&str>,
    origin: Option<&str>,
    config: &Config,
) -> Result<(), AppError> {
    let origin = origin
        .filter(|o| !o.trim().is_empty())
        .ok_or_else(|| AppError::Forbidden("Missing Origin header".to_string()))?;

    if !config.is_origin_allowed(origin) {
        return Err(AppError::Forbidden("Origin not allowed".to_string()));
    }

    let cookie_val = cookie_csrf
        .filter(|v| !v.is_empty())
        .ok_or_else(|| AppError::Forbidden("Missing CSRF cookie".to_string()))?;

    let header_val = header_csrf
        .filter(|v| !v.is_empty())
        .ok_or_else(|| AppError::Forbidden("Missing X-CSRF-Token header".to_string()))?;

    if !constant_time_eq(cookie_val, header_val) {
        return Err(AppError::Forbidden("Invalid CSRF token".to_string()));
    }

    Ok(())
}

pub async fn csrf_middleware(
    State(state): State<AppState>,
    req: Request<axum::body::Body>,
    next: Next,
) -> Result<Response, AppError> {
    if !is_mutating_method(req.method()) {
        return Ok(next.run(req).await);
    }

    let jar = CookieJar::from_headers(req.headers());
    let has_auth_cookie = jar.get(ACCESS_COOKIE).is_some() || jar.get(REFRESH_COOKIE).is_some();

    if !has_auth_cookie {
        return Ok(next.run(req).await);
    }

    let cookie_csrf = jar.get(CSRF_COOKIE).map(|c| c.value());
    let header_csrf = req.headers().get(CSRF_HEADER).and_then(|v| v.to_str().ok());
    let origin = req
        .headers()
        .get(header::ORIGIN)
        .and_then(|v| v.to_str().ok());

    validate_csrf_parts(cookie_csrf, header_csrf, origin, &state.config)?;

    Ok(next.run(req).await)
}

pub async fn verify_optional_origin_middleware(
    State(state): State<AppState>,
    req: Request<axum::body::Body>,
    next: Next,
) -> Result<Response, AppError> {
    if let Some(origin_val) = req.headers().get(header::ORIGIN) {
        let origin = origin_val
            .to_str()
            .map_err(|_| AppError::Forbidden("Invalid Origin header".to_string()))?;
        if !state.config.is_origin_allowed(origin) {
            return Err(AppError::Forbidden("Origin not allowed".to_string()));
        }
    }
    Ok(next.run(req).await)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashMap;

    fn test_config() -> Config {
        let env = HashMap::from([
            ("DATABASE_URL", "postgres://u:p@localhost:5432/db"),
            ("JWT_SECRET", "0123456789abcdef0123456789abcdef"),
            ("ALLOWED_ORIGINS", "http://localhost:5174"),
        ]);
        Config::from_lookup(|k| env.get(k).map(|s| (*s).to_string())).unwrap()
    }

    #[test]
    fn accepts_matching_csrf_and_allowed_origin() {
        let cfg = test_config();
        assert!(validate_csrf_parts(
            Some("token-123"),
            Some("token-123"),
            Some("http://localhost:5174"),
            &cfg
        )
        .is_ok());
    }

    #[test]
    fn rejects_missing_or_mismatched_csrf_or_bad_origin() {
        let cfg = test_config();
        assert!(
            validate_csrf_parts(None, Some("token-123"), Some("http://localhost:5174"), &cfg)
                .is_err()
        );
        assert!(
            validate_csrf_parts(Some("token-123"), None, Some("http://localhost:5174"), &cfg)
                .is_err()
        );
        assert!(validate_csrf_parts(
            Some("token-123"),
            Some("wrong-token"),
            Some("http://localhost:5174"),
            &cfg
        )
        .is_err());
        assert!(validate_csrf_parts(
            Some("token-123"),
            Some("token-123"),
            Some("https://evil.example"),
            &cfg
        )
        .is_err());
        assert!(validate_csrf_parts(Some("token-123"), Some("token-123"), None, &cfg).is_err());
    }
}
