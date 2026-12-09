use serde::{Deserialize, Serialize};

#[derive(Debug, Deserialize)]
pub struct WhatsAppVerifyQuery {
    #[serde(rename = "hub.mode")]
    pub mode: Option<String>,
    #[serde(rename = "hub.verify_token")]
    pub verify_token: Option<String>,
    #[serde(rename = "hub.challenge")]
    pub challenge: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct WebhookAckResponse {
    pub status: &'static str,
}

#[derive(Debug, Deserialize)]
pub struct WhatsAppWebhookPayload {
    #[serde(default)]
    pub entry: Vec<WhatsAppEntry>,
}

#[derive(Debug, Deserialize)]
pub struct WhatsAppEntry {
    #[serde(default)]
    pub changes: Vec<WhatsAppChange>,
}

#[derive(Debug, Deserialize)]
pub struct WhatsAppChange {
    pub value: Option<WhatsAppChangeValue>,
}

#[derive(Debug, Deserialize)]
pub struct WhatsAppChangeValue {
    pub metadata: Option<WhatsAppMetadata>,
}

#[derive(Debug, Deserialize)]
pub struct WhatsAppMetadata {
    pub phone_number_id: Option<String>,
}
