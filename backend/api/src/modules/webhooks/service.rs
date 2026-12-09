use hmac::{Hmac, Mac};
use sea_orm::DatabaseConnection;
use sha2::Sha256;
use subtle::ConstantTimeEq;

use crate::config::Config;
use crate::error::AppError;
use crate::security::tokens::constant_time_eq;

use super::dto::{WhatsAppVerifyQuery, WhatsAppWebhookPayload};
use super::repo;

type HmacSha256 = Hmac<Sha256>;

pub fn verify_challenge(
    query: &WhatsAppVerifyQuery,
    expected_verify_token: Option<&str>,
) -> Result<String, AppError> {
    let expected = expected_verify_token
        .filter(|s| !s.is_empty())
        .ok_or_else(|| AppError::Forbidden("Webhook verification not configured".to_string()))?;

    let mode = query.mode.as_deref();
    let token = query.verify_token.as_deref().unwrap_or("");
    let challenge = query
        .challenge
        .as_deref()
        .filter(|s| !s.is_empty())
        .ok_or_else(|| AppError::Forbidden("Missing hub.challenge".to_string()))?;

    if mode != Some("subscribe") || !constant_time_eq(token, expected) {
        return Err(AppError::Forbidden("Verification failed".to_string()));
    }

    Ok(challenge.to_string())
}

pub fn verify_signature(
    app_secret: Option<&str>,
    signature_header: Option<&str>,
    raw_body: &[u8],
) -> Result<(), AppError> {
    let secret = app_secret
        .filter(|s| !s.is_empty())
        .ok_or_else(|| AppError::Unauthorized("Webhook secret not configured".to_string()))?;

    let header_val = signature_header
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .ok_or_else(|| AppError::Unauthorized("Missing webhook signature".to_string()))?;

    let hex_sig = header_val
        .strip_prefix("sha256=")
        .ok_or_else(|| AppError::Unauthorized("Invalid webhook signature format".to_string()))?;

    let provided_mac = hex::decode(hex_sig)
        .map_err(|_| AppError::Unauthorized("Invalid webhook signature".to_string()))?;

    let mut mac = HmacSha256::new_from_slice(secret.as_bytes()).map_err(|_| AppError::Internal)?;
    mac.update(raw_body);
    let expected_mac = mac.finalize().into_bytes();

    if provided_mac.len() != expected_mac.len()
        || !bool::from(provided_mac.as_slice().ct_eq(expected_mac.as_slice()))
    {
        return Err(AppError::Unauthorized(
            "Invalid webhook signature".to_string(),
        ));
    }

    Ok(())
}

pub async fn handle_whatsapp_event(
    db: &DatabaseConnection,
    config: &Config,
    signature_header: Option<&str>,
    raw_body: &[u8],
) -> Result<(), AppError> {
    verify_signature(
        config.whatsapp_app_secret.as_deref(),
        signature_header,
        raw_body,
    )?;

    let payload: WhatsAppWebhookPayload = serde_json::from_slice(raw_body)
        .map_err(|_| AppError::BadRequest("Invalid webhook JSON payload".to_string()))?;

    let mut matched_tenants = 0usize;
    let mut change_count = 0usize;

    for entry in &payload.entry {
        for change in &entry.changes {
            change_count += 1;
            let phone_number_id = change
                .value
                .as_ref()
                .and_then(|v| v.metadata.as_ref())
                .and_then(|m| m.phone_number_id.as_deref())
                .map(str::trim)
                .filter(|s| !s.is_empty());

            if let Some(pid) = phone_number_id {
                if let Some(tenant) = repo::find_tenant_by_whatsapp_phone_number_id(db, pid).await?
                {
                    matched_tenants += 1;
                    tracing::info!(tenant_id = %tenant.id, "whatsapp webhook event received");
                }
            }
        }
    }

    if matched_tenants == 0 {
        tracing::info!(
            change_count,
            "whatsapp webhook event received (no tenant matched)"
        );
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn verifies_valid_and_rejects_invalid_hmac_signature() {
        let secret = "test-whatsapp-secret-123";
        let body =
            br#"{"entry":[{"changes":[{"value":{"metadata":{"phone_number_id":"12345"}}}]}]}"#;

        let mut mac = HmacSha256::new_from_slice(secret.as_bytes()).unwrap();
        mac.update(body);
        let sig_hex = hex::encode(mac.finalize().into_bytes());
        let valid_header = format!("sha256={sig_hex}");

        assert!(verify_signature(Some(secret), Some(&valid_header), body).is_ok());

        // Tampered body
        assert!(verify_signature(Some(secret), Some(&valid_header), b"{}").is_err());

        // Wrong signature
        let wrong_header = format!("sha256={}", "0".repeat(64));
        assert!(verify_signature(Some(secret), Some(&wrong_header), body).is_err());

        // Missing prefix or header
        assert!(verify_signature(Some(secret), Some(&sig_hex), body).is_err());
        assert!(verify_signature(Some(secret), None, body).is_err());
        assert!(verify_signature(None, Some(&valid_header), body).is_err());
    }

    #[test]
    fn verifies_webhook_challenge() {
        let q = WhatsAppVerifyQuery {
            mode: Some("subscribe".to_string()),
            verify_token: Some("my-token".to_string()),
            challenge: Some("123456".to_string()),
        };
        assert_eq!(verify_challenge(&q, Some("my-token")).unwrap(), "123456");
        assert!(verify_challenge(&q, Some("other-token")).is_err());

        let bad_mode = WhatsAppVerifyQuery {
            mode: Some("unsubscribe".to_string()),
            ..q
        };
        assert!(verify_challenge(&bad_mode, Some("my-token")).is_err());
    }
}
