use sea_orm::DatabaseConnection;

use crate::entities::tenant;
use crate::error::AppError;
use crate::modules::orders::dto::{CreateOrderRequest, OrderDto};
use crate::modules::orders::service as orders_service;
use crate::modules::products::repo as products_repo;
use crate::pagination::{
    decode_cursor, encode_cursor, normalize_limit, Cursor, PageMeta, PagedResponse,
};

use super::dto::{
    PublicCategoryDto, PublicOrderRequest, PublicProductDto, PublicProductsQuery, PublicStoreDto,
};
use super::repo;

pub async fn resolve_store(db: &DatabaseConnection, slug: &str) -> Result<tenant::Model, AppError> {
    let normalized = slug.trim().to_ascii_lowercase();
    if normalized.is_empty() {
        return Err(AppError::NotFound("Store not found".to_string()));
    }
    repo::find_tenant_by_slug(db, &normalized)
        .await?
        .ok_or_else(|| AppError::NotFound("Store not found".to_string()))
}

pub async fn get_store(db: &DatabaseConnection, slug: &str) -> Result<PublicStoreDto, AppError> {
    let tenant = resolve_store(db, slug).await?;
    Ok(PublicStoreDto::from(tenant))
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

pub async fn create_public_order(
    db: &DatabaseConnection,
    slug: &str,
    idempotency_key: String,
    req: PublicOrderRequest,
) -> Result<(OrderDto, bool), AppError> {
    let tenant = resolve_store(db, slug).await?;
    let order_req = CreateOrderRequest {
        items: req.items,
        channel: Some("web".to_string()),
        customer_name: req.customer_name,
        customer_phone: req.customer_phone,
        notes: req.notes,
        offline: Some(false),
        placed_at: None,
    };
    orders_service::create(db, tenant.id, None, idempotency_key, order_req).await
}
