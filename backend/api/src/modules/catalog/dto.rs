use serde::{Deserialize, Serialize};
use serde_json::Value;
use uuid::Uuid;
use validator::Validate;

use crate::entities::{category, product, tenant};
use crate::modules::orders::dto::OrderItemInput;

#[derive(Debug, Serialize)]
pub struct PublicStoreDto {
    pub id: Uuid,
    pub slug: String,
    pub name: String,
    pub business_type: String,
    pub currency: String,
    pub timezone: String,
}

impl From<tenant::Model> for PublicStoreDto {
    fn from(m: tenant::Model) -> Self {
        Self {
            id: m.id,
            slug: m.slug,
            name: m.name,
            business_type: m.business_type,
            currency: m.currency,
            timezone: m.timezone,
        }
    }
}

#[derive(Debug, Serialize)]
pub struct PublicCategoryDto {
    pub id: Uuid,
    pub name: String,
    pub slug: String,
    pub position: i32,
}

impl From<category::Model> for PublicCategoryDto {
    fn from(m: category::Model) -> Self {
        Self {
            id: m.id,
            name: m.name,
            slug: m.slug,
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
    #[validate(length(max = 120))]
    pub customer_name: Option<String>,
    #[validate(length(max = 40))]
    pub customer_phone: Option<String>,
    #[validate(length(max = 1000))]
    pub notes: Option<String>,
}
