use sea_orm::DatabaseConnection;

use crate::entities::tenant;
use crate::error::AppError;
use crate::modules::auth::service::VALID_BUSINESS_TYPES;
use crate::modules::orders::dto::CreateOrderRequest;
use crate::modules::orders::repo as orders_repo;
use crate::modules::orders::service as orders_service;
use crate::modules::products::repo as products_repo;
use crate::modules::tenants::dto::StoreProfileSettings;
use crate::pagination::{
    decode_cursor, encode_cursor, normalize_limit, Cursor, PageMeta, PagedResponse,
};

use super::dto::{
    PublicCategoryDto, PublicOrderLookupDto, PublicOrderLookupQuery, PublicOrderRequest,
    PublicOrderResponse, PublicProductDto, PublicProductsQuery, PublicStoreDto, PublicStoresQuery,
};
use super::repo::{self, PublicStoreRow};

const PUBLIC_CHANNELS: &[&str] = &["web", "concierge"];

fn store_row_to_dto(row: PublicStoreRow) -> PublicStoreDto {
    PublicStoreDto {
        id: row.id,
        slug: row.slug,
        name: row.name,
        business_type: row.business_type,
        currency: row.currency,
        timezone: row.timezone,
        is_open: row.is_open,
        active_products_count: row.active_products_count,
        estimated_wait_minutes: row.estimated_wait_minutes,
        settings: StoreProfileSettings::from_json(&row.settings),
    }
}

pub fn extract_digits(raw: &str) -> String {
    raw.chars().filter(|c| c.is_ascii_digit()).collect()
}

pub fn phone_digits_match(order_phone: Option<&str>, query_digits: &str) -> bool {
    if query_digits.len() < 4 || !query_digits.bytes().all(|b| b.is_ascii_digit()) {
        return false;
    }
    let Some(raw) = order_phone else {
        return false;
    };
    let order_digits = extract_digits(raw);
    order_digits.len() >= 4 && order_digits.ends_with(query_digits)
}

pub async fn resolve_store(db: &DatabaseConnection, slug: &str) -> Result<tenant::Model, AppError> {
    let normalized = slug.trim().to_ascii_lowercase();
    if normalized.is_empty() {
        return Err(AppError::NotFound("Store not found".to_string()));
    }
    repo::find_tenant_by_slug(db, &normalized)
        .await?
        .ok_or_else(|| AppError::NotFound("Store not found".to_string()))
}

pub async fn list_stores(
    db: &DatabaseConnection,
    query: PublicStoresQuery,
) -> Result<PagedResponse<PublicStoreDto>, AppError> {
    let limit = normalize_limit(query.limit)?;
    let cursor_id = match query.cursor.as_deref() {
        Some(raw) => Some(decode_cursor(raw)?.id),
        None => None,
    };

    let business_type = match query
        .business_type
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        Some(raw) => {
            let lower = raw.to_ascii_lowercase();
            if !VALID_BUSINESS_TYPES.contains(&lower.as_str()) {
                return Err(AppError::validation_field(
                    "business_type",
                    "business_type must be one of: food, retail, apparel, services, other",
                ));
            }
            Some(lower)
        }
        None => None,
    };

    let mut rows = repo::list_listed_stores(
        db,
        cursor_id,
        business_type.as_deref(),
        query.q.as_deref(),
        limit,
    )
    .await?;

    let has_more = rows.len() > limit as usize;
    if has_more {
        rows.truncate(limit as usize);
    }

    let next_cursor = if has_more {
        rows.last()
            .map(|last| {
                encode_cursor(&Cursor {
                    id: last.id,
                    k: None,
                })
            })
            .transpose()?
    } else {
        None
    };

    Ok(PagedResponse {
        data: rows.into_iter().map(store_row_to_dto).collect(),
        page: PageMeta {
            next_cursor,
            has_more,
            limit,
        },
    })
}

pub async fn get_store(db: &DatabaseConnection, slug: &str) -> Result<PublicStoreDto, AppError> {
    let normalized = slug.trim().to_ascii_lowercase();
    if normalized.is_empty() {
        return Err(AppError::NotFound("Store not found".to_string()));
    }
    let row = repo::find_public_store_by_slug(db, &normalized)
        .await?
        .ok_or_else(|| AppError::NotFound("Store not found".to_string()))?;
    Ok(store_row_to_dto(row))
}

pub async fn list_categories(
    db: &DatabaseConnection,
    slug: &str,
) -> Result<Vec<PublicCategoryDto>, AppError> {
    let tenant = resolve_store(db, slug).await?;
    let rows = repo::list_active_categories(db, tenant.id).await?;
    Ok(rows.into_iter().map(PublicCategoryDto::from).collect())
}

pub async fn list_products(
    db: &DatabaseConnection,
    slug: &str,
    query: PublicProductsQuery,
) -> Result<PagedResponse<PublicProductDto>, AppError> {
    let tenant = resolve_store(db, slug).await?;
    let limit = normalize_limit(query.limit)?;
    let cursor_id = match query.cursor.as_deref() {
        Some(raw) => Some(decode_cursor(raw)?.id),
        None => None,
    };

    let mut rows = products_repo::list_products(
        db,
        products_repo::ProductFilter {
            tenant_id: tenant.id,
            cursor_id,
            q: query.q,
            category_id: query.category_id,
            active: Some(true),
            stock_state: None,
            limit,
        },
    )
    .await?;

    let has_more = rows.len() > limit as usize;
    if has_more {
        rows.truncate(limit as usize);
    }

    let next_cursor = if has_more {
        rows.last()
            .map(|last| {
                encode_cursor(&Cursor {
                    id: last.id,
                    k: None,
                })
            })
            .transpose()?
    } else {
        None
    };

    Ok(PagedResponse {
        data: rows.into_iter().map(PublicProductDto::from).collect(),
        page: PageMeta {
            next_cursor,
            has_more,
            limit,
        },
    })
}

pub fn validate_public_delivery_address(
    fulfillment: &str,
    delivery_address: Option<&str>,
) -> Result<(), AppError> {
    if fulfillment == "delivery" {
        let is_empty = delivery_address
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .is_none();
        if is_empty {
            return Err(AppError::unprocessable_field(
                "delivery_address",
                "delivery_address is required for delivery orders",
            ));
        }
    }
    Ok(())
}

pub async fn create_public_order(
    db: &DatabaseConnection,
    slug: &str,
    idempotency_key: String,
    req: PublicOrderRequest,
) -> Result<(PublicOrderResponse, bool), AppError> {
    let tenant = resolve_store(db, slug).await?;
    if !tenant.is_open {
        return Err(AppError::store_closed());
    }

    let channel = req
        .channel
        .as_deref()
        .map(|c| c.trim().to_ascii_lowercase())
        .filter(|c| !c.is_empty())
        .unwrap_or_else(|| "web".to_string());
    if !PUBLIC_CHANNELS.contains(&channel.as_str()) {
        return Err(AppError::validation_field(
            "channel",
            "channel must be one of: web, concierge",
        ));
    }

    let fulfillment = req
        .fulfillment_type
        .as_deref()
        .map(|f| f.trim().to_ascii_lowercase())
        .filter(|f| !f.is_empty())
        .unwrap_or_else(|| "pickup".to_string());

    let profile = StoreProfileSettings::from_json(&tenant.settings);
    if fulfillment == "pickup" && profile.pickup_enabled == Some(false) {
        return Err(AppError::BadRequest(
            "Pickup is disabled for this store".to_string(),
        ));
    }
    if fulfillment == "delivery" && profile.delivery_enabled == Some(false) {
        return Err(AppError::BadRequest(
            "Delivery is disabled for this store".to_string(),
        ));
    }

    validate_public_delivery_address(&fulfillment, req.delivery_address.as_deref())?;

    let order_req = CreateOrderRequest {
        items: req.items,
        channel: Some(channel),
        fulfillment_type: Some(fulfillment),
        delivery_address: req.delivery_address,
        payment_method: req.payment_method,
        initial_status: Some("pending".to_string()),
        customer_name: req.customer_name,
        customer_phone: req.customer_phone,
        notes: req.notes,
        offline: Some(false),
        placed_at: None,
    };
    let (order, created) =
        orders_service::create(db, tenant.id, None, idempotency_key, order_req).await?;
    Ok((PublicOrderResponse::from(order), created))
}

pub async fn lookup_order(
    db: &DatabaseConnection,
    slug: &str,
    query: PublicOrderLookupQuery,
) -> Result<PublicOrderLookupDto, AppError> {
    let number = match query.number {
        Some(n) if n >= 1 => n,
        _ => {
            return Err(AppError::validation_field(
                "number",
                "number must be an integer >= 1",
            ));
        }
    };

    let phone_digits = query
        .phone
        .as_deref()
        .map(extract_digits)
        .unwrap_or_default();
    if phone_digits.len() < 4 {
        return Err(AppError::validation_field(
            "phone",
            "phone must contain at least 4 digits",
        ));
    }

    let tenant = resolve_store(db, slug).await?;
    let order = repo::find_order_by_number(db, tenant.id, number)
        .await?
        .ok_or_else(|| AppError::NotFound("Order not found".to_string()))?;

    if !phone_digits_match(order.customer_phone.as_deref(), &phone_digits) {
        return Err(AppError::NotFound("Order not found".to_string()));
    }

    let items = orders_repo::list_items_for_orders(db, tenant.id, &[order.id]).await?;
    Ok(PublicOrderLookupDto::from_model(order, items))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lookup_phone_digits_matching() {
        assert!(phone_digits_match(Some("55 4123-8910"), "8910"));
        assert!(phone_digits_match(Some("+52 55 4123 8910"), "5541238910"));
        assert!(phone_digits_match(Some("5541238910"), "5541238910"));

        assert!(!phone_digits_match(Some("55 4123-8910"), "8911"));
        assert!(!phone_digits_match(Some("55 4123-8910"), "910"));
        assert!(!phone_digits_match(Some("123"), "123"));
        assert!(!phone_digits_match(None, "8910"));
        assert!(!phone_digits_match(Some("5541238910"), "abcd"));
    }

    #[test]
    fn public_delivery_requires_non_empty_address() {
        use axum::http::StatusCode;
        use axum::response::IntoResponse;

        assert!(validate_public_delivery_address("pickup", None).is_ok());
        assert!(validate_public_delivery_address("delivery", Some("Av. Reforma 100")).is_ok());

        let err = validate_public_delivery_address("delivery", Some("   ")).unwrap_err();
        assert_eq!(
            err.into_response().status(),
            StatusCode::UNPROCESSABLE_ENTITY
        );

        let err_none = validate_public_delivery_address("delivery", None).unwrap_err();
        assert_eq!(
            err_none.into_response().status(),
            StatusCode::UNPROCESSABLE_ENTITY
        );
    }
}
