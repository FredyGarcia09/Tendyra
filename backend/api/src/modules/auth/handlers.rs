use std::net::SocketAddr;

use axum::extract::{ConnectInfo, State};
use axum::http::{header, HeaderMap, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::Json;
use axum_extra::extract::cookie::{Cookie, SameSite};
use axum_extra::extract::CookieJar;
use validator::Validate;

use crate::error::{AppError, AppJson};
use crate::middleware::auth::{AuthUser, ACCESS_COOKIE, CSRF_COOKIE, REFRESH_COOKIE};
use crate::security::jwt::ACCESS_TOKEN_TTL_SECS;
use crate::security::tokens::REFRESH_TOKEN_TTL_DAYS;
use crate::state::AppState;

use super::dto::{LoginRequest, RegisterRequest, UserResponse};
use super::service::{self, RequestMeta, SessionTokens};

fn attach_session_cookies(mut jar: CookieJar, tokens: SessionTokens, secure: bool) -> CookieJar {
    let at = Cookie::build((ACCESS_COOKIE, tokens.access_jwt))
        .path("/")
        .http_only(true)
        .same_site(SameSite::Strict)
        .secure(secure)
        .max_age(time::Duration::seconds(ACCESS_TOKEN_TTL_SECS))
        .build();

    let rt = Cookie::build((REFRESH_COOKIE, tokens.refresh_token))
        .path("/api/v1/auth")
        .http_only(true)
        .same_site(SameSite::Strict)
        .secure(secure)
        .max_age(time::Duration::days(REFRESH_TOKEN_TTL_DAYS))
        .build();

    let csrf = Cookie::build((CSRF_COOKIE, tokens.csrf_token))
        .path("/")
        .http_only(false)
        .same_site(SameSite::Strict)
        .secure(secure)
        .max_age(time::Duration::days(REFRESH_TOKEN_TTL_DAYS))
        .build();

    jar = jar.add(at).add(rt).add(csrf);
    jar
}

fn clear_session_cookies(jar: CookieJar, secure: bool) -> CookieJar {
    let at = Cookie::build((ACCESS_COOKIE, ""))
        .path("/")
        .http_only(true)
        .same_site(SameSite::Strict)
        .secure(secure)
        .max_age(time::Duration::ZERO)
        .build();

    let rt = Cookie::build((REFRESH_COOKIE, ""))
        .path("/api/v1/auth")
        .http_only(true)
        .same_site(SameSite::Strict)
        .secure(secure)
        .max_age(time::Duration::ZERO)
        .build();

    let csrf = Cookie::build((CSRF_COOKIE, ""))
        .path("/")
        .http_only(false)
        .same_site(SameSite::Strict)
        .secure(secure)
        .max_age(time::Duration::ZERO)
        .build();

    jar.add(at).add(rt).add(csrf)
}

fn extract_meta(headers: &HeaderMap, addr: Option<SocketAddr>) -> RequestMeta {
    let ua = headers
        .get(header::USER_AGENT)
        .and_then(|v| v.to_str().ok())
        .map(ToString::to_string);
    RequestMeta::new(ua, addr.map(|a| a.ip()))
}

pub async fn register(
    State(state): State<AppState>,
    jar: CookieJar,
    headers: HeaderMap,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    AppJson(payload): AppJson<RegisterRequest>,
) -> Result<(StatusCode, CookieJar, Json<UserResponse>), AppError> {
    payload.validate()?;
    let meta = extract_meta(&headers, Some(addr));
    let (user, tokens) = service::register(&state.db, &state.config, payload, meta).await?;
    let jar = attach_session_cookies(jar, tokens, state.config.cookie_secure);
    Ok((StatusCode::CREATED, jar, Json(user)))
}

pub async fn login(
    State(state): State<AppState>,
    jar: CookieJar,
    headers: HeaderMap,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    AppJson(payload): AppJson<LoginRequest>,
) -> Result<(CookieJar, Json<UserResponse>), AppError> {
    payload.validate()?;
    let meta = extract_meta(&headers, Some(addr));
    let (user, tokens) = service::login(&state.db, &state.config, payload, meta).await?;
    let jar = attach_session_cookies(jar, tokens, state.config.cookie_secure);
    Ok((jar, Json(user)))
}

pub async fn refresh(
    State(state): State<AppState>,
    jar: CookieJar,
    headers: HeaderMap,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
) -> Response {
    let raw_rt = match jar.get(REFRESH_COOKIE).map(|c| c.value().to_string()) {
        Some(v) if !v.is_empty() => v,
        _ => return AppError::Unauthorized("Missing refresh token".to_string()).into_response(),
    };

    let meta = extract_meta(&headers, Some(addr));
    match service::refresh(&state.db, &state.config, &raw_rt, meta).await {
        Ok(tokens) => {
            let jar = attach_session_cookies(jar, tokens, state.config.cookie_secure);
            (jar, StatusCode::NO_CONTENT).into_response()
        }
        Err(err) => {
            let jar = clear_session_cookies(jar, state.config.cookie_secure);
            (jar, err).into_response()
        }
    }
}

pub async fn logout(
    State(state): State<AppState>,
    jar: CookieJar,
) -> Result<(CookieJar, StatusCode), AppError> {
    let raw_rt = jar.get(REFRESH_COOKIE).map(|c| c.value().to_string());
    service::logout(&state.db, raw_rt.as_deref()).await?;
    let jar = clear_session_cookies(jar, state.config.cookie_secure);
    Ok((jar, StatusCode::NO_CONTENT))
}

pub async fn me(
    State(state): State<AppState>,
    auth: AuthUser,
) -> Result<Json<UserResponse>, AppError> {
    let user = service::me(&state.db, auth.user_id, auth.tenant_id).await?;
    Ok(Json(user))
}
