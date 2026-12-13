use axum::extract::{Path, State};
use axum::Json;
use validator::Validate;

use crate::error::{AppError, AppJson};
use crate::middleware::auth::AuthUser;
use crate::state::AppState;

use super::dto::{AiChatRequest, AiChatResponse};
use super::service;

pub async fn staff_chat(
    State(state): State<AppState>,
    auth: AuthUser,
    AppJson(payload): AppJson<AiChatRequest>,
) -> Result<Json<AiChatResponse>, AppError> {
    payload.validate()?;
    let resp = service::chat_for_tenant(
        &state.db,
        state.ai_provider.as_ref(),
        auth.tenant_id,
        Some(auth.user_id),
        Some(auth.role),
        "staff",
        payload,
    )
    .await?;
    Ok(Json(resp))
}

pub async fn public_chat(
    State(state): State<AppState>,
    Path(slug): Path<String>,
    AppJson(payload): AppJson<AiChatRequest>,
) -> Result<Json<AiChatResponse>, AppError> {
    payload.validate()?;
    let resp =
        service::chat_for_public_store(&state.db, state.ai_provider.as_ref(), &slug, payload)
            .await?;
    Ok(Json(resp))
}
