use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use uuid::Uuid;
use validator::Validate;

use crate::entities::{inventory_movement, product};

mod double_option {
    use serde::{Deserialize, Deserializer};

    pub fn deserialize<'de, T, D>(deserializer: D) -> Result<Option<Option<T>>, D::Error>
    where
        T: Deserialize<'de>,
        D: Deserializer<'de>,
    {
        Deserialize::deserialize(deserializer).map(Some)
    }
}

#[derive(Debug, Deserialize)]
pub struct ListProductsQuery {
    pub cursor: Option<String>,
    pub limit: Option<u64>,
    pub q: Option<String>,
    pub category_id: Option<Uuid>,
    pub active: Option<bool>,
    pub stock_state: Option<String>,
}

#[derive(Debug, Deserialize, Validate)]
pub struct CreateProductRequest {
    pub category_id: Option<Uuid>,
    #[validate(length(max = 64))]
    pub sku: Option<String>,
    #[validate(length(min = 1, max = 200))]
    pub name: String,
    #[validate(length(max = 2000))]
    pub description: Option<String>,
    #[validate(range(min = 0))]
    pub price_cents: i64,
    #[validate(range(min = 0))]
    pub cost_cents: Option<i64>,
    #[validate(range(min = 0))]
    pub stock_qty: Option<i32>,
    pub track_stock: Option<bool>,
    #[validate(range(min = 0))]
    pub low_stock_threshold: Option<i32>,
    pub attributes: Option<Value>,
    #[validate(length(max = 1024))]
    pub image_url: Option<String>,
    pub is_active: Option<bool>,
}

#[derive(Debug, Deserialize, Validate)]
pub struct UpdateProductRequest {
    #[serde(default, with = "double_option")]
    pub category_id: Option<Option<Uuid>>,
    #[serde(default, with = "double_option")]
    pub sku: Option<Option<String>>,
    #[validate(length(min = 1, max = 200))]
    pub name: Option<String>,
    #[serde(default, with = "double_option")]
    pub description: Option<Option<String>>,
    #[validate(range(min = 0))]
    pub price_cents: Option<i64>,
    #[serde(default, with = "double_option")]
    pub cost_cents: Option<Option<i64>>,
    pub track_stock: Option<bool>,
    #[validate(range(min = 0))]
    pub low_stock_threshold: Option<i32>,
    pub attributes: Option<Value>,
    #[serde(default, with = "double_option")]
    pub image_url: Option<Option<String>>,
    pub is_active: Option<bool>,
}

#[derive(Debug, Deserialize, Validate)]
pub struct StockAdjustmentRequest {
    pub qty_delta: i32,
    pub reason: String,
    #[validate(length(max = 500))]
    pub note: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct ProductDto {
    pub id: Uuid,
    pub category_id: Option<Uuid>,
    pub sku: Option<String>,
    pub name: String,
    pub description: Option<String>,
    pub price_cents: i64,
    pub cost_cents: Option<i64>,
    pub stock_qty: i32,
    pub track_stock: bool,
    pub low_stock_threshold: i32,
    pub attributes: Value,
    pub image_url: Option<String>,
    pub is_active: bool,
    pub deleted_at: Option<DateTime<Utc>>,
    pub updated_at: DateTime<Utc>,
}

impl From<product::Model> for ProductDto {
    fn from(m: product::Model) -> Self {
        Self {
            id: m.id,
            category_id: m.category_id,
            sku: m.sku,
            name: m.name,
            description: m.description,
            price_cents: m.price_cents,
            cost_cents: m.cost_cents,
            stock_qty: m.stock_qty,
            track_stock: m.track_stock,
            low_stock_threshold: m.low_stock_threshold,
            attributes: m.attributes,
            image_url: m.image_url,
            is_active: m.is_active,
            deleted_at: m.deleted_at,
            updated_at: m.updated_at,
        }
    }
}

#[derive(Debug, Serialize)]
pub struct StockAdjustmentResponse {
    pub id: Uuid,
    pub product_id: Uuid,
    pub qty_delta: i32,
    pub reason: String,
    pub note: Option<String>,
    pub stock_qty: i32,
    pub created_at: DateTime<Utc>,
}

impl StockAdjustmentResponse {
    pub fn from_models(m: inventory_movement::Model, stock_qty: i32) -> Self {
        Self {
            id: m.id,
            product_id: m.product_id,
            qty_delta: m.qty_delta,
            reason: m.reason,
            note: m.note,
            stock_qty,
            created_at: m.created_at,
        }
    }
}
