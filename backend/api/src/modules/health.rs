use axum::extract::State;
use axum::Json;
use sea_orm::{ConnectionTrait, DatabaseBackend, Statement};
use serde::Serialize;

use crate::error::AppError;
use crate::state::AppState;

#[derive(Serialize)]
pub struct HealthResponse {
    pub status: &'static str,
    pub db: &'static str,
}

pub async fn health_check(State(state): State<AppState>) -> Result<Json<HealthResponse>, AppError> {
    state
        .db
        .execute(Statement::from_string(
            DatabaseBackend::Postgres,
            "SELECT 1",
        ))
        .await
        .map_err(|_| AppError::ServiceUnavailable("Database unavailable".to_string()))?;

    Ok(Json(HealthResponse {
        status: "ok",
        db: "ok",
    }))
}
