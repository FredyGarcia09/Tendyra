use axum::extract::{Path, Query, State};
use axum::http::StatusCode;
use axum::Json;
use uuid::Uuid;
use validator::Validate;

use crate::error::{AppError, AppJson};
use crate::middleware::auth::{require_role, AuthUser};
use crate::pagination::PagedResponse;
use crate::security::jwt::Role;
use crate::state::AppState;

use super::dto::{
    CreateProductRequest, ListProductsQuery, ProductDto, StockAdjustmentRequest,
    StockAdjustmentResponse, UpdateProductRequest,
};
use super::service;

pub async fn list_products(
    State(state): State<AppState>,
    auth: AuthUser,
    Query(query): Query<ListProductsQuery>,
) -> Result<Json<PagedResponse<ProductDto>>, AppError> {
    let resp = service::list(&state.db, auth.tenant_id, query).await?;
    Ok(Json(resp))
}

pub async fn get_product(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
) -> Result<Json<ProductDto>, AppError> {
    let product = service::get(&state.db, auth.tenant_id, id).await?;
    Ok(Json(product))
}

pub async fn create_product(
    State(state): State<AppState>,
    auth: AuthUser,
    AppJson(payload): AppJson<CreateProductRequest>,
) -> Result<(StatusCode, Json<ProductDto>), AppError> {
    require_role(&auth, &[Role::Owner, Role::Admin, Role::Manager])?;
    payload.validate()?;
    let created = service::create(&state.db, auth.tenant_id, auth.user_id, payload).await?;
    Ok((StatusCode::CREATED, Json(created)))
}

pub async fn update_product(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
    AppJson(payload): AppJson<UpdateProductRequest>,
) -> Result<Json<ProductDto>, AppError> {
    require_role(&auth, &[Role::Owner, Role::Admin, Role::Manager])?;
    payload.validate()?;
    let updated = service::update(&state.db, auth.tenant_id, auth.user_id, id, payload).await?;
    Ok(Json(updated))
}

pub async fn delete_product(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
) -> Result<StatusCode, AppError> {
    require_role(&auth, &[Role::Owner, Role::Admin, Role::Manager])?;
    service::delete(&state.db, auth.tenant_id, auth.user_id, id).await?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn adjust_stock(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
    AppJson(payload): AppJson<StockAdjustmentRequest>,
) -> Result<(StatusCode, Json<StockAdjustmentResponse>), AppError> {
    require_role(&auth, &[Role::Owner, Role::Admin, Role::Manager])?;
    payload.validate()?;
    let result =
        service::adjust_stock(&state.db, auth.tenant_id, auth.user_id, id, payload).await?;
    Ok((StatusCode::CREATED, Json(result)))
}
