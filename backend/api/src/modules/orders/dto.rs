use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;
use validator::Validate;

use crate::entities::{order, order_item};
use crate::pagination::PageMeta;

#[derive(Debug, Deserialize)]
pub struct ListOrdersQuery {
    pub cursor: Option<String>,
    pub limit: Option<u64>,
    pub status: Option<String>,
    pub q: Option<String>,
}

#[derive(Debug, Deserialize, Serialize, Validate)]
pub struct OrderItemInput {
    pub product_id: Uuid,
    #[validate(range(min = 1, max = 10_000))]
    pub quantity: i32,
    #[validate(length(max = 500))]
    pub notes: Option<String>,
}

#[derive(Debug, Deserialize, Validate)]
pub struct CreateOrderRequest {
    #[validate(length(min = 1, max = 200), nested)]
    pub items: Vec<OrderItemInput>,
    pub channel: Option<String>,
    pub fulfillment_type: Option<String>,
    #[validate(length(max = 300))]
    pub delivery_address: Option<String>,
    pub payment_method: Option<String>,
    pub initial_status: Option<String>,
    #[validate(length(max = 120))]
    pub customer_name: Option<String>,
    #[validate(length(max = 40))]
    pub customer_phone: Option<String>,
    #[validate(length(max = 1000))]
    pub notes: Option<String>,
    pub offline: Option<bool>,
    pub placed_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Deserialize, Validate)]
pub struct UpdateOrderStatusRequest {
    #[validate(length(min = 1, max = 32))]
    pub status: String,
}

#[derive(Debug, Serialize)]
pub struct OrderItemDto {
    pub id: Uuid,
    pub product_id: Uuid,
    pub product_name: String,
    pub unit_price_cents: i64,
    pub quantity: i32,
    pub line_total_cents: i64,
    pub notes: Option<String>,
}

impl From<order_item::Model> for OrderItemDto {
    fn from(m: order_item::Model) -> Self {
        Self {
            id: m.id,
            product_id: m.product_id,
            product_name: m.product_name,
            unit_price_cents: m.unit_price_cents,
            quantity: m.quantity,
            line_total_cents: m.line_total_cents,
            notes: m.notes,
        }
    }
}

#[derive(Debug, Serialize)]
pub struct OrderDto {
    pub id: Uuid,
    pub number: i64,
    pub channel: String,
    pub status: String,
    pub fulfillment_type: String,
    pub delivery_address: Option<String>,
    pub delivery_fee_cents: i64,
    pub payment_method: Option<String>,
    pub estimated_minutes: i32,
    pub subtotal_cents: i64,
    pub discount_cents: i64,
    pub tax_cents: i64,
    pub total_cents: i64,
    pub customer_name: Option<String>,
    pub customer_phone: Option<String>,
    pub notes: Option<String>,
    pub needs_review: bool,
    pub placed_at: DateTime<Utc>,
    pub confirmed_at: Option<DateTime<Utc>>,
    pub preparing_at: Option<DateTime<Utc>>,
    pub ready_at: Option<DateTime<Utc>>,
    pub completed_at: Option<DateTime<Utc>>,
    pub cancelled_at: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
    pub items: Vec<OrderItemDto>,
}

impl OrderDto {
    pub fn from_model(m: order::Model, items: Vec<order_item::Model>) -> Self {
        Self {
            id: m.id,
            number: m.number,
            channel: m.channel,
            status: m.status,
            fulfillment_type: m.fulfillment_type,
            delivery_address: m.delivery_address,
            delivery_fee_cents: m.delivery_fee_cents,
            payment_method: m.payment_method,
            estimated_minutes: m.estimated_minutes,
            subtotal_cents: m.subtotal_cents,
            discount_cents: m.discount_cents,
            tax_cents: m.tax_cents,
            total_cents: m.total_cents,
            customer_name: m.customer_name,
            customer_phone: m.customer_phone,
            notes: m.notes,
            needs_review: m.needs_review,
            placed_at: m.placed_at,
            confirmed_at: m.confirmed_at,
            preparing_at: m.preparing_at,
            ready_at: m.ready_at,
            completed_at: m.completed_at,
            cancelled_at: m.cancelled_at,
            created_at: m.created_at,
            items: items.into_iter().map(OrderItemDto::from).collect(),
        }
    }
}

#[derive(Debug, Clone, Default, Serialize)]
pub struct OrderStatusCounts {
    pub pending: i64,
    pub confirmed: i64,
    pub preparing: i64,
    pub ready: i64,
    pub completed: i64,
    pub cancelled: i64,
}

#[derive(Debug, Serialize)]
pub struct OrdersListResponse {
    pub data: Vec<OrderDto>,
    pub page: PageMeta,
    pub counts: OrderStatusCounts,
}
