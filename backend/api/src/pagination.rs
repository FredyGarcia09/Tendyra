use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::error::AppError;

pub const DEFAULT_LIMIT: u64 = 20;
pub const MAX_LIMIT: u64 = 100;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Cursor {
    pub id: Uuid,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub k: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct PageMeta {
    pub next_cursor: Option<String>,
    pub has_more: bool,
    pub limit: u64,
}

#[derive(Debug, Clone, Serialize)]
pub struct PagedResponse<T> {
    pub data: Vec<T>,
    pub page: PageMeta,
}

pub fn normalize_limit(limit: Option<u64>) -> Result<u64, AppError> {
    match limit {
        None => Ok(DEFAULT_LIMIT),
        Some(n) if (1..=MAX_LIMIT).contains(&n) => Ok(n),
        Some(_) => Err(AppError::validation_field(
            "limit",
            format!("limit must be between 1 and {MAX_LIMIT}"),
        )),
    }
}

pub fn encode_cursor(cursor: &Cursor) -> Result<String, AppError> {
    let json = serde_json::to_vec(cursor).map_err(|_| AppError::Internal)?;
    Ok(URL_SAFE_NO_PAD.encode(json))
}

pub fn decode_cursor(raw: &str) -> Result<Cursor, AppError> {
    if raw.is_empty() || raw.len() > 512 {
        return Err(AppError::BadRequest(
            "Invalid pagination cursor".to_string(),
        ));
    }
    let bytes = URL_SAFE_NO_PAD
        .decode(raw)
        .map_err(|_| AppError::BadRequest("Invalid pagination cursor".to_string()))?;
    serde_json::from_slice::<Cursor>(&bytes)
        .map_err(|_| AppError::BadRequest("Invalid pagination cursor".to_string()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cursor_roundtrip() {
        let c = Cursor {
            id: Uuid::now_v7(),
            k: Some("2026-12-09T20:00:00.123456Z".to_string()),
        };
        let encoded = encode_cursor(&c).unwrap();
        assert!(!encoded.contains('='));
        let decoded = decode_cursor(&encoded).unwrap();
        assert_eq!(c, decoded);
    }

    #[test]
    fn rejects_invalid_cursor_and_limit() {
        assert!(decode_cursor("not-valid-json!").is_err());
        assert!(decode_cursor("").is_err());
        assert_eq!(normalize_limit(None).unwrap(), 20);
        assert_eq!(normalize_limit(Some(100)).unwrap(), 100);
        assert!(normalize_limit(Some(0)).is_err());
        assert!(normalize_limit(Some(101)).is_err());
    }
}
