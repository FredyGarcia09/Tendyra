use axum::extract::{Path, Query, State};
use axum::http::{HeaderMap, StatusCode};
use axum::Json;
use uuid::Uuid;
use validator::Validate;

use crate::error::{AppError, AppJson};
use crate::middleware::auth::AuthUser;
use crate::pagination::PagedResponse;
use crate::state::AppState;

use super::dto::{CreateOrderRequest, ListOrdersQuery, OrderDto, UpdateOrderStatusRequest};
use super::service;

pub const IDEMPOTENCY_HEADER: &str = "idempotency-key";

pub async fn list_orders(
    State(state): State<AppState>,
    auth: AuthUser,
    Query(query): Query<ListOrdersQuery>,
) -> Result<Json<PagedResponse<OrderDto>>, AppError> {
    let resp = service::list(&state.db, auth.tenant_id, query).await?;
    Ok(Json(resp))
}

pub async fn create_order(
    State(state): State<AppState>,
    auth: AuthUser,
    headers: HeaderMap,
    AppJson(payload): AppJson<CreateOrderRequest>,
) -> Result<(StatusCode, Json<OrderDto>), AppError> {
    let raw_key = headers
        .get(IDEMPOTENCY_HEADER)
        .and_then(|v| v.to_str().ok());
    let idempotency_key = service::validate_idempotency_key(raw_key)?;
    payload.validate()?;

    let (order, created) = service::create(
        &state.db,
        auth.tenant_id,
        Some(auth.user_id),
        idempotency_key,
        payload,
    )
    .await?;

    let status = if created {
        StatusCode::CREATED
    } else {
        StatusCode::OK
    };
    Ok((status, Json(order)))
}

pub async fn get_order(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
) -> Result<Json<OrderDto>, AppError> {
    let order = service::get(&state.db, auth.tenant_id, id).await?;
    Ok(Json(order))
}

pub async fn update_order_status(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
    AppJson(payload): AppJson<UpdateOrderStatusRequest>,
) -> Result<Json<OrderDto>, AppError> {
    payload.validate()?;
    let order =
        service::update_status(&state.db, auth.tenant_id, auth.user_id, id, payload.status).await?;
    Ok(Json(order))
}

pub async fn cancel_order(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
) -> Result<Json<OrderDto>, AppError> {
    let order = service::cancel(&state.db, auth.tenant_id, auth.user_id, id).await?;
    Ok(Json(order))
}
