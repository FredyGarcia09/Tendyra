use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use uuid::Uuid;
use validator::Validate;

use crate::entities::{category, order, order_item, product};
use crate::modules::orders::dto::{OrderDto, OrderItemDto, OrderItemInput};
use crate::modules::tenants::dto::StoreProfileSettings;

#[derive(Debug, Deserialize)]
pub struct PublicStoresQuery {
    pub cursor: Option<String>,
    pub limit: Option<u64>,
    pub q: Option<String>,
    pub business_type: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct PublicStoreDto {
    pub id: Uuid,
    pub slug: String,
    pub name: String,
    pub business_type: String,
    pub currency: String,
    pub timezone: String,
    pub is_open: bool,
    pub active_products_count: i64,
    pub estimated_wait_minutes: i32,
    pub settings: StoreProfileSettings,
}

#[derive(Debug, Serialize)]
pub struct PublicCategoryDto {
    pub id: Uuid,
    pub name: String,
    pub slug: String,
    pub description: Option<String>,
    pub position: i32,
}

impl From<category::Model> for PublicCategoryDto {
    fn from(m: category::Model) -> Self {
        Self {
            id: m.id,
            name: m.name,
            slug: m.slug,
            description: m.description,
            position: m.position,
        }
    }
}

#[derive(Debug, Serialize)]
pub struct PublicCategoriesResponse {
    pub data: Vec<PublicCategoryDto>,
}

#[derive(Debug, Deserialize)]
pub struct PublicProductsQuery {
    pub cursor: Option<String>,
    pub limit: Option<u64>,
    pub q: Option<String>,
    pub category_id: Option<Uuid>,
}

#[derive(Debug, Serialize)]
pub struct PublicProductDto {
    pub id: Uuid,
    pub category_id: Option<Uuid>,
    pub sku: Option<String>,
    pub name: String,
    pub description: Option<String>,
    pub price_cents: i64,
    pub in_stock: bool,
    pub attributes: Value,
    pub image_url: Option<String>,
}

impl From<product::Model> for PublicProductDto {
    fn from(m: product::Model) -> Self {
        let in_stock = !m.track_stock || m.stock_qty > 0;
        Self {
            id: m.id,
            category_id: m.category_id,
            sku: m.sku,
            name: m.name,
            description: m.description,
            price_cents: m.price_cents,
            in_stock,
            attributes: m.attributes,
            image_url: m.image_url,
        }
    }
}

#[derive(Debug, Deserialize, Validate)]
pub struct PublicOrderRequest {
    #[validate(length(min = 1, max = 100), nested)]
    pub items: Vec<OrderItemInput>,
    pub channel: Option<String>,
    pub fulfillment_type: Option<String>,
    #[validate(length(max = 300))]
    pub delivery_address: Option<String>,
    pub payment_method: Option<String>,
    #[validate(length(max = 120))]
    pub customer_name: Option<String>,
    #[validate(length(max = 40))]
    pub customer_phone: Option<String>,
    #[validate(length(max = 1000))]
    pub notes: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct PublicOrderResponse {
    pub id: Uuid,
    pub number: i64,
    pub channel: String,
    pub status: String,
    pub fulfillment_type: String,
    pub delivery_fee_cents: i64,
    pub payment_method: Option<String>,
    pub estimated_minutes: i32,
    pub subtotal_cents: i64,
    pub total_cents: i64,
    pub placed_at: DateTime<Utc>,
    pub confirmed_at: Option<DateTime<Utc>>,
    pub preparing_at: Option<DateTime<Utc>>,
    pub ready_at: Option<DateTime<Utc>>,
    pub completed_at: Option<DateTime<Utc>>,
    pub cancelled_at: Option<DateTime<Utc>>,
    pub items: Vec<OrderItemDto>,
}

impl From<OrderDto> for PublicOrderResponse {
    fn from(o: OrderDto) -> Self {
        Self {
            id: o.id,
            number: o.number,
            channel: o.channel,
            status: o.status,
            fulfillment_type: o.fulfillment_type,
            delivery_fee_cents: o.delivery_fee_cents,
            payment_method: o.payment_method,
            estimated_minutes: o.estimated_minutes,
            subtotal_cents: o.subtotal_cents,
            total_cents: o.total_cents,
            placed_at: o.placed_at,
            confirmed_at: o.confirmed_at,
            preparing_at: o.preparing_at,
            ready_at: o.ready_at,
            completed_at: o.completed_at,
            cancelled_at: o.cancelled_at,
            items: o.items,
        }
    }
}

#[derive(Debug, Deserialize)]
pub struct PublicOrderLookupQuery {
    pub number: Option<i64>,
    pub phone: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct PublicOrderLookupDto {
    pub number: i64,
    pub status: String,
    pub fulfillment_type: String,
    pub delivery_fee_cents: i64,
    pub subtotal_cents: i64,
    pub total_cents: i64,
    pub estimated_minutes: i32,
    pub items: Vec<OrderItemDto>,
    pub placed_at: DateTime<Utc>,
    pub confirmed_at: Option<DateTime<Utc>>,
    pub preparing_at: Option<DateTime<Utc>>,
    pub ready_at: Option<DateTime<Utc>>,
    pub completed_at: Option<DateTime<Utc>>,
    pub cancelled_at: Option<DateTime<Utc>>,
}

impl PublicOrderLookupDto {
    pub fn from_model(m: order::Model, items: Vec<order_item::Model>) -> Self {
        Self {
            number: m.number,
            status: m.status,
            fulfillment_type: m.fulfillment_type,
            delivery_fee_cents: m.delivery_fee_cents,
            subtotal_cents: m.subtotal_cents,
            total_cents: m.total_cents,
            estimated_minutes: m.estimated_minutes,
            items: items.into_iter().map(OrderItemDto::from).collect(),
            placed_at: m.placed_at,
            confirmed_at: m.confirmed_at,
            preparing_at: m.preparing_at,
            ready_at: m.ready_at,
            completed_at: m.completed_at,
            cancelled_at: m.cancelled_at,
        }
    }
}
