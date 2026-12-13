use std::collections::HashMap;

use chrono::{DateTime, SecondsFormat, Utc};
use sea_orm::DatabaseConnection;
use uuid::Uuid;

use crate::db::with_actor_txn;
use crate::entities::order_item;
use crate::error::AppError;
use crate::pagination::{decode_cursor, encode_cursor, normalize_limit, Cursor, PageMeta};

use super::dto::{CreateOrderRequest, ListOrdersQuery, OrderDto, OrdersListResponse};
use super::repo;

const VALID_CHANNELS: &[&str] = &["pos", "web", "whatsapp", "voice", "app", "concierge"];
const VALID_FULFILLMENT_TYPES: &[&str] = &["pickup", "delivery"];
const VALID_PAYMENT_METHODS: &[&str] = &["cash", "card", "transfer"];
const VALID_INITIAL_STATUSES: &[&str] = &["pending", "completed"];
const VALID_FILTER_STATUSES: &[&str] = &[
    "pending",
    "confirmed",
    "preparing",
    "ready",
    "completed",
    "cancelled",
];
const VALID_MUTABLE_STATUSES: &[&str] =
    &["pending", "confirmed", "preparing", "ready", "completed"];

fn parse_orders_cursor(raw: &str) -> Result<(DateTime<Utc>, Uuid), AppError> {
    let cursor = decode_cursor(raw)?;
    let ts_str = cursor
        .k
        .ok_or_else(|| AppError::BadRequest("Invalid pagination cursor".to_string()))?;
    let ts = DateTime::parse_from_rfc3339(&ts_str)
        .map_err(|_| AppError::BadRequest("Invalid pagination cursor".to_string()))?
        .with_timezone(&Utc);
    Ok((ts, cursor.id))
}

fn normalize_opt(s: Option<String>) -> Option<String> {
    s.map(|v| v.trim().to_string()).filter(|v| !v.is_empty())
}

pub fn validate_idempotency_key(raw: Option<&str>) -> Result<String, AppError> {
    let key = raw
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .ok_or_else(|| AppError::BadRequest("Idempotency-Key header is required".to_string()))?;
    if key.len() > 128 {
        return Err(AppError::BadRequest(
            "Idempotency-Key must not exceed 128 characters".to_string(),
        ));
    }
    Ok(key.to_string())
}

pub async fn list(
    db: &DatabaseConnection,
    tenant_id: Uuid,
    query: ListOrdersQuery,
) -> Result<OrdersListResponse, AppError> {
    let limit = normalize_limit(query.limit)?;
    let cursor = query
        .cursor
        .as_deref()
        .map(parse_orders_cursor)
        .transpose()?;

    let status_filter = match query
        .status
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        Some(st) => {
            let lower = st.to_ascii_lowercase();
            if !VALID_FILTER_STATUSES.contains(&lower.as_str()) {
                return Err(AppError::validation_field("status", "Invalid order status"));
            }
            Some(lower)
        }
        None => None,
    };

    let q_filter = query
        .q
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(ToString::to_string);

    let (mut rows, counts) = tokio::try_join!(
        repo::list_orders(
            db,
            tenant_id,
            status_filter.as_deref(),
            q_filter.as_deref(),
            cursor,
            limit,
        ),
        repo::count_orders_by_status(db, tenant_id),
    )?;

    let has_more = rows.len() > limit as usize;
    if has_more {
        rows.truncate(limit as usize);
    }

    let next_cursor = if has_more {
        rows.last()
            .map(|last| {
                encode_cursor(&Cursor {
                    id: last.id,
                    k: Some(last.created_at.to_rfc3339_opts(SecondsFormat::Micros, true)),
                })
            })
            .transpose()?
    } else {
        None
    };

    let order_ids: Vec<Uuid> = rows.iter().map(|o| o.id).collect();
    let all_items = repo::list_items_for_orders(db, tenant_id, &order_ids).await?;
    let mut items_by_order: HashMap<Uuid, Vec<order_item::Model>> = HashMap::new();
    for item in all_items {
        items_by_order.entry(item.order_id).or_default().push(item);
    }

    let data = rows
        .into_iter()
        .map(|o| {
            let items = items_by_order.remove(&o.id).unwrap_or_default();
            OrderDto::from_model(o, items)
        })
        .collect();

    Ok(OrdersListResponse {
        data,
        page: PageMeta {
            next_cursor,
            has_more,
            limit,
        },
        counts,
    })
}

pub async fn get(
    db: &DatabaseConnection,
    tenant_id: Uuid,
    order_id: Uuid,
) -> Result<OrderDto, AppError> {
    let order = repo::find_by_id_and_tenant(db, order_id, tenant_id)
        .await?
        .ok_or_else(|| AppError::NotFound("Order not found".to_string()))?;
    let items = repo::list_items_for_orders(db, tenant_id, &[order.id]).await?;
    Ok(OrderDto::from_model(order, items))
}

pub async fn create(
    db: &DatabaseConnection,
    tenant_id: Uuid,
    actor_user_id: Option<Uuid>,
    idempotency_key: String,
    req: CreateOrderRequest,
) -> Result<(OrderDto, bool), AppError> {
    let channel = req
        .channel
        .as_deref()
        .map(|c| c.trim().to_ascii_lowercase())
        .unwrap_or_else(|| "pos".to_string());
    if !VALID_CHANNELS.contains(&channel.as_str()) {
        return Err(AppError::validation_field(
            "channel",
            "channel must be one of: pos, web, whatsapp, voice, app, concierge",
        ));
    }

    let fulfillment_type = req
        .fulfillment_type
        .as_deref()
        .map(|f| f.trim().to_ascii_lowercase())
        .filter(|f| !f.is_empty())
        .unwrap_or_else(|| "pickup".to_string());
    if !VALID_FULFILLMENT_TYPES.contains(&fulfillment_type.as_str()) {
        return Err(AppError::validation_field(
            "fulfillment_type",
            "fulfillment_type must be one of: pickup, delivery",
        ));
    }

    let payment_method = match normalize_opt(req.payment_method) {
        Some(pm) => {
            let lower = pm.to_ascii_lowercase();
            if !VALID_PAYMENT_METHODS.contains(&lower.as_str()) {
                return Err(AppError::validation_field(
                    "payment_method",
                    "payment_method must be one of: cash, card, transfer",
                ));
            }
            Some(lower)
        }
        None => None,
    };

    let initial_status = match normalize_opt(req.initial_status) {
        Some(st) => {
            let lower = st.to_ascii_lowercase();
            if !VALID_INITIAL_STATUSES.contains(&lower.as_str()) {
                return Err(AppError::validation_field(
                    "initial_status",
                    "initial_status must be one of: pending, completed",
                ));
            }
            lower
        }
        None => {
            if channel == "pos" {
                "completed".to_string()
            } else {
                "pending".to_string()
            }
        }
    };

    let items_json = serde_json::to_value(&req.items).map_err(|_| AppError::Internal)?;
    let delivery_address = normalize_opt(req.delivery_address);
    let customer_name = normalize_opt(req.customer_name);
    let customer_phone = normalize_opt(req.customer_phone);
    let notes = normalize_opt(req.notes);
    let offline = req.offline.unwrap_or(false);
    let placed_at = req.placed_at;

    let (order_model, items, created) = with_actor_txn(db, actor_user_id, move |txn| {
        Box::pin(async move {
            let (order_id, created) = repo::place_order(
                txn,
                repo::PlaceOrderParams {
                    tenant_id,
                    channel,
                    items_json,
                    customer_name,
                    customer_phone,
                    notes,
                    actor_user_id,
                    idempotency_key,
                    offline,
                    placed_at,
                    fulfillment_type,
                    delivery_address,
                    payment_method,
                    initial_status,
                },
            )
            .await?;

            let order_model = repo::find_by_id_and_tenant(txn, order_id, tenant_id)
                .await?
                .ok_or(AppError::Internal)?;
            let items = repo::list_items_for_orders(txn, tenant_id, &[order_id]).await?;
            Ok((order_model, items, created))
        })
    })
    .await?;

    Ok((OrderDto::from_model(order_model, items), created))
}

pub async fn update_status(
    db: &DatabaseConnection,
    tenant_id: Uuid,
    actor_user_id: Uuid,
    order_id: Uuid,
    new_status: String,
) -> Result<OrderDto, AppError> {
    let normalized = new_status.trim().to_ascii_lowercase();
    if normalized == "cancelled" {
        return Err(AppError::BadRequest(
            "Use POST /orders/{id}/cancel to cancel an order".to_string(),
        ));
    }
    if !VALID_MUTABLE_STATUSES.contains(&normalized.as_str()) {
        return Err(AppError::validation_field(
            "status",
            "status must be one of: pending, confirmed, preparing, ready, completed",
        ));
    }

    let (updated, items) = with_actor_txn(db, Some(actor_user_id), move |txn| {
        Box::pin(async move {
            let existing = repo::find_by_id_and_tenant(txn, order_id, tenant_id)
                .await?
                .ok_or_else(|| AppError::NotFound("Order not found".to_string()))?;

            if existing.status == "cancelled" || existing.status == "completed" {
                return Err(AppError::conflict(
                    "Cannot change status of a completed or cancelled order",
                ));
            }

            let updated = repo::update_status(txn, existing, normalized).await?;
            let items = repo::list_items_for_orders(txn, tenant_id, &[order_id]).await?;
            Ok((updated, items))
        })
    })
    .await?;

    Ok(OrderDto::from_model(updated, items))
}

pub async fn cancel(
    db: &DatabaseConnection,
    tenant_id: Uuid,
    actor_user_id: Uuid,
    order_id: Uuid,
) -> Result<OrderDto, AppError> {
    let (order_model, items) = with_actor_txn(db, Some(actor_user_id), move |txn| {
        Box::pin(async move {
            repo::cancel_order(txn, tenant_id, order_id, actor_user_id).await?;
            let order_model = repo::find_by_id_and_tenant(txn, order_id, tenant_id)
                .await?
                .ok_or(AppError::Internal)?;
            let items = repo::list_items_for_orders(txn, tenant_id, &[order_id]).await?;
            Ok((order_model, items))
        })
    })
    .await?;

    Ok(OrderDto::from_model(order_model, items))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::modules::orders::dto::OrderItemInput;
    use validator::Validate;

    #[test]
    fn idempotency_key_validation() {
        assert!(validate_idempotency_key(None).is_err());
        assert!(validate_idempotency_key(Some("   ")).is_err());
        assert!(validate_idempotency_key(Some(&"a".repeat(129))).is_err());
        assert_eq!(
            validate_idempotency_key(Some(" key-123 ")).unwrap(),
            "key-123"
        );
    }

    #[test]
    fn validates_nested_order_items() {
        let bad = CreateOrderRequest {
            items: vec![OrderItemInput {
                product_id: Uuid::now_v7(),
                quantity: 0,
                notes: None,
            }],
            channel: None,
            fulfillment_type: None,
            delivery_address: None,
            payment_method: None,
            initial_status: None,
            customer_name: None,
            customer_phone: None,
            notes: None,
            offline: None,
            placed_at: None,
        };
        assert!(bad.validate().is_err());

        let empty = CreateOrderRequest {
            items: vec![],
            ..bad
        };
        assert!(empty.validate().is_err());
    }
}
