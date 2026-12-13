use axum::extract::{FromRequestParts, State};
use axum::http::request::Parts;
use axum::http::Request;
use axum::middleware::Next;
use axum::response::Response;
use axum_extra::extract::CookieJar;
use sea_orm::{ColumnTrait, EntityTrait, QueryFilter};
use uuid::Uuid;

use crate::entities::user;
use crate::error::AppError;
use crate::security::jwt::{decode_access_token, Role};
use crate::state::AppState;

pub const ACCESS_COOKIE: &str = "tendyra_at";
pub const REFRESH_COOKIE: &str = "tendyra_rt";
pub const CSRF_COOKIE: &str = "tendyra_csrf";

#[derive(Debug, Clone)]
pub struct AuthUser {
    pub user_id: Uuid,
    pub tenant_id: Uuid,
    pub role: Role,
}

pub fn extract_auth_user(jar: &CookieJar, jwt_secret: &str) -> Result<AuthUser, AppError> {
    let token = jar
        .get(ACCESS_COOKIE)
        .map(|c| c.value())
        .filter(|v| !v.is_empty())
        .ok_or_else(|| AppError::Unauthorized("Authentication required".to_string()))?;

    let claims = decode_access_token(token, jwt_secret)?;
    let role = Role::parse(&claims.role)?;

    Ok(AuthUser {
        user_id: claims.sub,
        tenant_id: claims.tid,
        role,
    })
}

pub fn require_role(auth: &AuthUser, allowed: &[Role]) -> Result<(), AppError> {
    if allowed.contains(&auth.role) {
        Ok(())
    } else {
        Err(AppError::Forbidden(
            "You do not have permission to perform this action".to_string(),
        ))
    }
}

pub async fn require_auth_middleware(
    State(state): State<AppState>,
    mut req: Request<axum::body::Body>,
    next: Next,
) -> Result<Response, AppError> {
    let jar = CookieJar::from_headers(req.headers());
    let auth_user = extract_auth_user(&jar, &state.config.jwt_secret)?;

    let active = user::Entity::find()
        .filter(user::Column::Id.eq(auth_user.user_id))
        .filter(user::Column::TenantId.eq(auth_user.tenant_id))
        .filter(user::Column::IsActive.eq(true))
        .one(&state.db)
        .await?
        .is_some();

    if !active {
        return Err(AppError::Unauthorized("Account inactive".to_string()));
    }

    req.extensions_mut().insert(auth_user);
    Ok(next.run(req).await)
}

impl FromRequestParts<AppState> for AuthUser {
    type Rejection = AppError;

    async fn from_request_parts(
        parts: &mut Parts,
        state: &AppState,
    ) -> Result<Self, Self::Rejection> {
        if let Some(user) = parts.extensions.get::<AuthUser>() {
            return Ok(user.clone());
        }
        let jar = CookieJar::from_headers(&parts.headers);
        extract_auth_user(&jar, &state.config.jwt_secret)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::security::jwt::encode_access_token;

    #[test]
    fn require_role_enforces_permissions() {
        let cashier = AuthUser {
            user_id: Uuid::now_v7(),
            tenant_id: Uuid::now_v7(),
            role: Role::Cashier,
        };
        assert!(require_role(&cashier, &[Role::Owner, Role::Admin, Role::Manager]).is_err());

        let manager = AuthUser {
            role: Role::Manager,
            ..cashier
        };
        assert!(require_role(&manager, &[Role::Owner, Role::Admin, Role::Manager]).is_ok());

        let secret = "0123456789abcdef0123456789abcdef";
        let jwt =
            encode_access_token(cashier.user_id, cashier.tenant_id, Role::Owner, secret).unwrap();
        let jar =
            CookieJar::new().add(axum_extra::extract::cookie::Cookie::new(ACCESS_COOKIE, jwt));
        let extracted = extract_auth_user(&jar, secret).unwrap();
        assert_eq!(extracted.tenant_id, cashier.tenant_id);
        assert_eq!(extracted.role, Role::Owner);
    }
}
