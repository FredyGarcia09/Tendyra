use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::Json;
use uuid::Uuid;
use validator::Validate;

use crate::error::{AppError, AppJson};
use crate::middleware::auth::{require_role, AuthUser};
use crate::security::jwt::Role;
use crate::state::AppState;

use super::dto::{
    CreateStaffUserRequest, StaffUserDto, StaffUsersListResponse, UpdateStaffUserRequest,
};
use super::service;

pub async fn list_users(
    State(state): State<AppState>,
    auth: AuthUser,
) -> Result<Json<StaffUsersListResponse>, AppError> {
    require_role(&auth, &[Role::Owner, Role::Admin, Role::Manager])?;
    let data = service::list(&state.db, auth.tenant_id).await?;
    Ok(Json(StaffUsersListResponse { data }))
}

pub async fn create_user(
    State(state): State<AppState>,
    auth: AuthUser,
    AppJson(payload): AppJson<CreateStaffUserRequest>,
) -> Result<(StatusCode, Json<StaffUserDto>), AppError> {
    require_role(&auth, &[Role::Owner, Role::Admin])?;
    payload.validate()?;
    let created =
        service::create(&state.db, auth.tenant_id, auth.user_id, auth.role, payload).await?;
    Ok((StatusCode::CREATED, Json(created)))
}

pub async fn update_user(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
    AppJson(payload): AppJson<UpdateStaffUserRequest>,
) -> Result<Json<StaffUserDto>, AppError> {
    require_role(&auth, &[Role::Owner, Role::Admin])?;
    payload.validate()?;
    let updated = service::update(
        &state.db,
        auth.tenant_id,
        auth.user_id,
        auth.role,
        id,
        payload,
    )
    .await?;
    Ok(Json(updated))
}
