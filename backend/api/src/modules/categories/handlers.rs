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
    CategoriesListResponse, CategoryDto, CreateCategoryRequest, UpdateCategoryRequest,
};
use super::service;

pub async fn list_categories(
    State(state): State<AppState>,
    auth: AuthUser,
) -> Result<Json<CategoriesListResponse>, AppError> {
    let data = service::list(&state.db, auth.tenant_id).await?;
    Ok(Json(CategoriesListResponse { data }))
}

pub async fn create_category(
    State(state): State<AppState>,
    auth: AuthUser,
    AppJson(payload): AppJson<CreateCategoryRequest>,
) -> Result<(StatusCode, Json<CategoryDto>), AppError> {
    require_role(&auth, &[Role::Owner, Role::Admin, Role::Manager])?;
    payload.validate()?;
    let created = service::create(&state.db, auth.tenant_id, auth.user_id, payload).await?;
    Ok((StatusCode::CREATED, Json(created)))
}

pub async fn update_category(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
    AppJson(payload): AppJson<UpdateCategoryRequest>,
) -> Result<Json<CategoryDto>, AppError> {
    require_role(&auth, &[Role::Owner, Role::Admin, Role::Manager])?;
    payload.validate()?;
    let updated = service::update(&state.db, auth.tenant_id, auth.user_id, id, payload).await?;
    Ok(Json(updated))
}

pub async fn delete_category(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
) -> Result<StatusCode, AppError> {
    require_role(&auth, &[Role::Owner, Role::Admin, Role::Manager])?;
    service::delete(&state.db, auth.tenant_id, auth.user_id, id).await?;
    Ok(StatusCode::NO_CONTENT)
}
