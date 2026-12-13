use chrono::Utc;
use sea_orm::{ActiveModelTrait, DatabaseConnection, Set};
use serde_json::{json, Value};
use uuid::Uuid;

use crate::db::with_actor_txn;
use crate::entities::product;
use crate::error::AppError;
use crate::modules::categories::repo as categories_repo;
use crate::pagination::{
    decode_cursor, encode_cursor, normalize_limit, Cursor, PageMeta, PagedResponse,
};

use super::dto::{
    CreateProductRequest, ListProductsQuery, ProductDto, StockAdjustmentRequest,
    StockAdjustmentResponse, UpdateProductRequest,
};
use super::repo;

const ALLOWED_ADJUSTMENT_REASONS: &[&str] = &["purchase", "adjustment", "return"];

fn normalize_optional_text(s: Option<String>) -> Option<String> {
    s.map(|v| v.trim().to_string()).filter(|v| !v.is_empty())
}

fn validate_attributes(attrs: Value) -> Result<Value, AppError> {
    if !attrs.is_object() {
        return Err(AppError::validation_field(
            "attributes",
            "attributes must be a JSON object",
        ));
    }
    Ok(attrs)
}

pub async fn list(
    db: &DatabaseConnection,
    tenant_id: Uuid,
    query: ListProductsQuery,
) -> Result<PagedResponse<ProductDto>, AppError> {
    let limit = normalize_limit(query.limit)?;
    let cursor_id = match query.cursor.as_deref() {
        Some(raw) => Some(decode_cursor(raw)?.id),
        None => None,
    };

    let stock_state = match query
        .stock_state
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        Some(raw) => match raw.to_ascii_lowercase().as_str() {
            "low" => Some(repo::StockState::Low),
            "out" => Some(repo::StockState::Out),
            "ok" => Some(repo::StockState::Ok),
            _ => {
                return Err(AppError::validation_field(
                    "stock_state",
                    "stock_state must be one of: low, out, ok",
                ));
            }
        },
        None => None,
    };

    let mut rows = repo::list_products(
        db,
        repo::ProductFilter {
            tenant_id,
            cursor_id,
            q: query.q,
            category_id: query.category_id,
            active: query.active,
            stock_state,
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
        data: rows.into_iter().map(ProductDto::from).collect(),
        page: PageMeta {
            next_cursor,
            has_more,
            limit,
        },
    })
}

pub async fn get(
    db: &DatabaseConnection,
    tenant_id: Uuid,
    product_id: Uuid,
) -> Result<ProductDto, AppError> {
    let model = repo::find_active_by_id_and_tenant(db, product_id, tenant_id)
        .await?
        .ok_or_else(|| AppError::NotFound("Product not found".to_string()))?;
    Ok(ProductDto::from(model))
}

pub async fn create(
    db: &DatabaseConnection,
    tenant_id: Uuid,
    actor_user_id: Uuid,
    req: CreateProductRequest,
) -> Result<ProductDto, AppError> {
    let name = req.name.trim().to_string();
    if name.is_empty() {
        return Err(AppError::validation_field("name", "name cannot be blank"));
    }

    let attributes = validate_attributes(req.attributes.unwrap_or_else(|| json!({})))?;
    let initial_stock = req.stock_qty.unwrap_or(0);
    let track_stock = req.track_stock.unwrap_or(true);
    let low_stock_threshold = req.low_stock_threshold.unwrap_or(5);
    let is_active = req.is_active.unwrap_or(true);
    let sku = normalize_optional_text(req.sku);
    let description = normalize_optional_text(req.description);
    let image_url = normalize_optional_text(req.image_url);
    let product_id = Uuid::now_v7();

    let created = with_actor_txn(db, Some(actor_user_id), move |txn| {
        Box::pin(async move {
            if let Some(cat_id) = req.category_id {
                let exists = categories_repo::find_by_id_and_tenant(txn, cat_id, tenant_id)
                    .await?
                    .is_some();
                if !exists {
                    return Err(AppError::NotFound("Category not found".to_string()));
                }
            }

            let inserted = repo::insert_product(
                txn,
                repo::NewProduct {
                    id: product_id,
                    tenant_id,
                    category_id: req.category_id,
                    sku,
                    name,
                    description,
                    price_cents: req.price_cents,
                    cost_cents: req.cost_cents,
                    track_stock,
                    low_stock_threshold,
                    attributes,
                    image_url,
                    is_active,
                },
            )
            .await?;

            if initial_stock > 0 {
                repo::insert_movement(
                    txn,
                    repo::NewMovement {
                        id: Uuid::now_v7(),
                        tenant_id,
                        product_id,
                        qty_delta: initial_stock,
                        reason: "purchase".to_string(),
                        note: Some("Initial stock".to_string()),
                        actor_user_id: Some(actor_user_id),
                    },
                )
                .await?;

                let refreshed = repo::find_active_by_id_and_tenant(txn, product_id, tenant_id)
                    .await?
                    .ok_or(AppError::Internal)?;
                Ok(refreshed)
            } else {
                Ok(inserted)
            }
        })
    })
    .await?;

    Ok(ProductDto::from(created))
}

pub async fn update(
    db: &DatabaseConnection,
    tenant_id: Uuid,
    actor_user_id: Uuid,
    product_id: Uuid,
    req: UpdateProductRequest,
) -> Result<ProductDto, AppError> {
    if let Some(Some(cost)) = req.cost_cents {
        if cost < 0 {
            return Err(AppError::validation_field(
                "cost_cents",
                "cost_cents must be >= 0",
            ));
        }
    }
    if let Some(ref attrs) = req.attributes {
        if !attrs.is_object() {
            return Err(AppError::validation_field(
                "attributes",
                "attributes must be a JSON object",
            ));
        }
    }
    if let Some(ref name) = req.name {
        if name.trim().is_empty() {
            return Err(AppError::validation_field("name", "name cannot be blank"));
        }
    }

    let updated = with_actor_txn(db, Some(actor_user_id), move |txn| {
        Box::pin(async move {
            let existing = repo::find_active_by_id_and_tenant(txn, product_id, tenant_id)
                .await?
                .ok_or_else(|| AppError::NotFound("Product not found".to_string()))?;

            if let Some(Some(cat_id)) = req.category_id {
                let exists = categories_repo::find_by_id_and_tenant(txn, cat_id, tenant_id)
                    .await?
                    .is_some();
                if !exists {
                    return Err(AppError::NotFound("Category not found".to_string()));
                }
            }

            let mut am: product::ActiveModel = existing.into();

            if let Some(cat_opt) = req.category_id {
                am.category_id = Set(cat_opt);
            }
            if let Some(sku_opt) = req.sku {
                am.sku = Set(normalize_optional_text(sku_opt));
            }
            if let Some(name) = req.name {
                am.name = Set(name.trim().to_string());
            }
            if let Some(desc_opt) = req.description {
                am.description = Set(normalize_optional_text(desc_opt));
            }
            if let Some(price_cents) = req.price_cents {
                am.price_cents = Set(price_cents);
            }
            if let Some(cost_opt) = req.cost_cents {
                am.cost_cents = Set(cost_opt);
            }
            if let Some(track_stock) = req.track_stock {
                am.track_stock = Set(track_stock);
            }
            if let Some(low_stock_threshold) = req.low_stock_threshold {
                am.low_stock_threshold = Set(low_stock_threshold);
            }
            if let Some(attributes) = req.attributes {
                am.attributes = Set(attributes);
            }
            if let Some(image_opt) = req.image_url {
                am.image_url = Set(normalize_optional_text(image_opt));
            }
            if let Some(is_active) = req.is_active {
                am.is_active = Set(is_active);
            }

            Ok(am.update(txn).await?)
        })
    })
    .await?;

    Ok(ProductDto::from(updated))
}

pub async fn delete(
    db: &DatabaseConnection,
    tenant_id: Uuid,
    actor_user_id: Uuid,
    product_id: Uuid,
) -> Result<(), AppError> {
    let now = Utc::now();
    let rows = with_actor_txn(db, Some(actor_user_id), move |txn| {
        Box::pin(async move { repo::soft_delete_product(txn, product_id, tenant_id, now).await })
    })
    .await?;

    if rows == 0 {
        return Err(AppError::NotFound("Product not found".to_string()));
    }
    Ok(())
}

pub async fn adjust_stock(
    db: &DatabaseConnection,
    tenant_id: Uuid,
    actor_user_id: Uuid,
    product_id: Uuid,
    req: StockAdjustmentRequest,
) -> Result<StockAdjustmentResponse, AppError> {
    if req.qty_delta == 0 {
        return Err(AppError::validation_field(
            "qty_delta",
            "qty_delta must not be 0",
        ));
    }

    let reason = req.reason.trim().to_ascii_lowercase();
    if !ALLOWED_ADJUSTMENT_REASONS.contains(&reason.as_str()) {
        return Err(AppError::validation_field(
            "reason",
            "reason must be one of: purchase, adjustment, return",
        ));
    }

    let note = normalize_optional_text(req.note);
    let movement_id = Uuid::now_v7();

    let (movement, stock_qty) = with_actor_txn(db, Some(actor_user_id), move |txn| {
        Box::pin(async move {
            let exists = repo::find_active_by_id_and_tenant(txn, product_id, tenant_id)
                .await?
                .is_some();
            if !exists {
                return Err(AppError::NotFound("Product not found".to_string()));
            }

            let mv = repo::insert_movement(
                txn,
                repo::NewMovement {
                    id: movement_id,
                    tenant_id,
                    product_id,
                    qty_delta: req.qty_delta,
                    reason,
                    note,
                    actor_user_id: Some(actor_user_id),
                },
            )
            .await?;

            let updated = repo::find_active_by_id_and_tenant(txn, product_id, tenant_id)
                .await?
                .ok_or(AppError::Internal)?;

            Ok((mv, updated.stock_qty))
        })
    })
    .await?;

    Ok(StockAdjustmentResponse::from_models(movement, stock_qty))
}
