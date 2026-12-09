use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Debug, Deserialize)]
pub struct SalesSummaryQuery {
    pub from: Option<DateTime<Utc>>,
    pub to: Option<DateTime<Utc>>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct TopProductDto {
    pub product_id: Uuid,
    pub product_name: String,
    pub qty_sold: i64,
    pub revenue_cents: i64,
}

#[derive(Debug, Serialize)]
pub struct SalesSummaryResponse {
    pub orders_count: i64,
    pub revenue_cents: i64,
    pub avg_ticket_cents: i64,
    pub top_products: Vec<TopProductDto>,
}
