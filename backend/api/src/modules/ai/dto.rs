use serde::{Deserialize, Serialize};
use uuid::Uuid;
use validator::Validate;

#[derive(Debug, Deserialize, Validate)]
pub struct AiChatRequest {
    #[validate(length(min = 1, max = 2000))]
    pub message: String,
    pub conversation_id: Option<Uuid>,
}

#[derive(Debug, Serialize)]
pub struct AiChatResponse {
    pub conversation_id: Uuid,
    pub reply: String,
}
