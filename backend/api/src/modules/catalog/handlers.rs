use axum::extract::{Path, Query, State};
use axum::http::{HeaderMap, StatusCode};
use axum::Json;
use validator::Validate;

use crate::error::{AppError, AppJson};
use crate::modules::orders::dto::OrderDto;
use crate::modules::orders::handlers::IDEMPOTENCY_HEADER;
use crate::modules::orders::service::validate_idempotency_key;
use crate::pagination::PagedResponse;
use crate::state::AppState;

use super::dto::{
    PublicCategoriesResponse, PublicOrderLookupDto, PublicOrderLookupQuery, PublicOrderRequest,
    PublicProductDto, PublicProductsQuery, PublicStoreDto, PublicStoresQuery,
};
use super::service;

pub async fn list_stores(
    State(state): State<AppState>,
    Query(query): Query<PublicStoresQuery>,
) -> Result<Json<PagedResponse<PublicStoreDto>>, AppError> {
    let resp = service::list_stores(&state.db, query).await?;
    Ok(Json(resp))
}

pub async fn get_store(
    State(state): State<AppState>,
    Path(slug): Path<String>,
) -> Result<Json<PublicStoreDto>, AppError> {
    let store = service::get_store(&state.db, &slug).await?;
    Ok(Json(store))
}

pub async fn list_categories(
    State(state): State<AppState>,
    Path(slug): Path<String>,
) -> Result<Json<PublicCategoriesResponse>, AppError> {
    let data = service::list_categories(&state.db, &slug).await?;
    Ok(Json(PublicCategoriesResponse { data }))
}

pub async fn list_products(
    State(state): State<AppState>,
    Path(slug): Path<String>,
    Query(query): Query<PublicProductsQuery>,
) -> Result<Json<PagedResponse<PublicProductDto>>, AppError> {
    let resp = service::list_products(&state.db, &slug, query).await?;
    Ok(Json(resp))
}

pub async fn create_order(
    State(state): State<AppState>,
    Path(slug): Path<String>,
    headers: HeaderMap,
    AppJson(payload): AppJson<PublicOrderRequest>,
) -> Result<(StatusCode, Json<OrderDto>), AppError> {
    let raw_key = headers
        .get(IDEMPOTENCY_HEADER)
        .and_then(|v| v.to_str().ok());
    let idempotency_key = validate_idempotency_key(raw_key)?;
    payload.validate()?;

    let (order, created) =
        service::create_public_order(&state.db, &slug, idempotency_key, payload).await?;
    let status = if created {
        StatusCode::CREATED
    } else {
        StatusCode::OK
    };
    Ok((status, Json(order)))
}

pub async fn lookup_order(
    State(state): State<AppState>,
    Path(slug): Path<String>,
    Query(query): Query<PublicOrderLookupQuery>,
) -> Result<Json<PublicOrderLookupDto>, AppError> {
    let found = service::lookup_order(&state.db, &slug, query).await?;
    Ok(Json(found))
}
