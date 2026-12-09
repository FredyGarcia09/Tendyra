use axum::extract::{Query, State};
use axum::Json;

use crate::error::AppError;
use crate::middleware::auth::AuthUser;
use crate::state::AppState;

use super::dto::{SyncProductsQuery, SyncProductsResponse};
use super::service;

pub async fn sync_products(
    State(state): State<AppState>,
    auth: AuthUser,
    Query(query): Query<SyncProductsQuery>,
) -> Result<Json<SyncProductsResponse>, AppError> {
    let resp = service::sync_products(&state.db, auth.tenant_id, query).await?;
    Ok(Json(resp))
}
