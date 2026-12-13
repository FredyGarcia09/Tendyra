use axum::extract::State;
use axum::Json;
use validator::Validate;

use crate::error::{AppError, AppJson};
use crate::middleware::auth::{require_role, AuthUser};
use crate::security::jwt::Role;
use crate::state::AppState;

use super::dto::{TenantDto, UpdateTenantRequest};
use super::service;

pub async fn get_tenant(
    State(state): State<AppState>,
    auth: AuthUser,
) -> Result<Json<TenantDto>, AppError> {
    let tenant = service::get(&state.db, auth.tenant_id).await?;
    Ok(Json(tenant))
}

pub async fn update_tenant(
    State(state): State<AppState>,
    auth: AuthUser,
    AppJson(payload): AppJson<UpdateTenantRequest>,
) -> Result<Json<TenantDto>, AppError> {
    require_role(&auth, &[Role::Owner, Role::Admin, Role::Manager])?;
    payload.validate()?;
    let updated = service::update(&state.db, auth.tenant_id, auth.user_id, payload).await?;
    Ok(Json(updated))
}
