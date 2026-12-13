use axum::extract::{Query, State};
use axum::Json;

use crate::error::AppError;
use crate::middleware::auth::{require_role, AuthUser};
use crate::security::jwt::Role;
use crate::state::AppState;

use super::dto::{SalesSummaryQuery, SalesSummaryResponse};
use super::service;

pub async fn sales_summary(
    State(state): State<AppState>,
    auth: AuthUser,
    Query(query): Query<SalesSummaryQuery>,
) -> Result<Json<SalesSummaryResponse>, AppError> {
    require_role(
        &auth,
        &[Role::Owner, Role::Admin, Role::Manager, Role::Cashier],
    )?;
    let resp = service::summary(&state.db, auth.tenant_id, auth.role, query).await?;
    Ok(Json(resp))
}
