use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::modules::orders::dto::OrderStatusCounts;

#[derive(Debug, Deserialize)]
pub struct SalesSummaryQuery {
    pub from: Option<DateTime<Utc>>,
    pub to: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SeriesPointDto {
    pub bucket: String,
    pub orders_count: i64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub revenue_cents: Option<i64>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct TopProductDto {
    pub product_id: Uuid,
    pub product_name: String,
    pub qty_sold: i64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub revenue_cents: Option<i64>,
}

#[derive(Debug, Serialize)]
pub struct SalesSummaryResponse {
    pub orders_count: i64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub revenue_cents: Option<i64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub avg_ticket_cents: Option<i64>,
    pub items_sold: i64,
    pub counts: OrderStatusCounts,
    pub low_stock_count: i64,
    pub out_of_stock_count: i64,
    pub estimated_wait_minutes: i32,
    pub series: Vec<SeriesPointDto>,
    pub top_products: Vec<TopProductDto>,
}
