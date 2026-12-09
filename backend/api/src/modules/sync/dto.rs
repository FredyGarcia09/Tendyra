use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

use crate::modules::products::dto::ProductDto;
use crate::pagination::PageMeta;

#[derive(Debug, Deserialize)]
pub struct SyncProductsQuery {
    pub since: Option<String>,
    pub limit: Option<u64>,
}

#[derive(Debug, Serialize)]
pub struct SyncProductsResponse {
    pub data: Vec<ProductDto>,
    pub page: PageMeta,
    pub server_time: DateTime<Utc>,
}
