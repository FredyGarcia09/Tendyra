use axum::body::Bytes;
use axum::extract::{Query, State};
use axum::http::HeaderMap;
use axum::Json;

use crate::error::AppError;
use crate::state::AppState;

use super::dto::{WebhookAckResponse, WhatsAppVerifyQuery};
use super::service;

const SIGNATURE_HEADER: &str = "x-hub-signature-256";

pub async fn verify_whatsapp(
    State(state): State<AppState>,
    Query(query): Query<WhatsAppVerifyQuery>,
) -> Result<String, AppError> {
    service::verify_challenge(&query, state.config.whatsapp_verify_token.as_deref())
}

pub async fn receive_whatsapp(
    State(state): State<AppState>,
    headers: HeaderMap,
    body: Bytes,
) -> Result<Json<WebhookAckResponse>, AppError> {
    let sig = headers.get(SIGNATURE_HEADER).and_then(|v| v.to_str().ok());
    service::handle_whatsapp_event(&state.db, &state.config, sig, &body).await?;
    Ok(Json(WebhookAckResponse { status: "ok" }))
}
