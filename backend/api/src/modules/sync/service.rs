use chrono::{DateTime, SecondsFormat, Utc};
use sea_orm::DatabaseConnection;
use uuid::Uuid;

use crate::error::AppError;
use crate::modules::products::dto::ProductDto;
use crate::pagination::{decode_cursor, encode_cursor, normalize_limit, Cursor, PageMeta};

use super::dto::{SyncProductsQuery, SyncProductsResponse};
use super::repo;

fn parse_since_cursor(raw: &str) -> Result<(DateTime<Utc>, Uuid), AppError> {
    let cursor = decode_cursor(raw)?;
    let ts_str = cursor
        .k
        .ok_or_else(|| AppError::BadRequest("Invalid sync cursor".to_string()))?;
    let ts = DateTime::parse_from_rfc3339(&ts_str)
        .map_err(|_| AppError::BadRequest("Invalid sync cursor".to_string()))?
        .with_timezone(&Utc);
    Ok((ts, cursor.id))
}

pub async fn sync_products(
    db: &DatabaseConnection,
    tenant_id: Uuid,
    query: SyncProductsQuery,
) -> Result<SyncProductsResponse, AppError> {
    let limit = normalize_limit(query.limit)?;
    let since = query.since.as_deref().map(parse_since_cursor).transpose()?;

    let server_time = repo::db_now(db).await?;
    let mut rows = repo::list_products_delta(db, tenant_id, since, limit).await?;

    let has_more = rows.len() > limit as usize;
    if has_more {
        rows.truncate(limit as usize);
    }

    let next_cursor = rows
        .last()
        .map(|last| {
            encode_cursor(&Cursor {
                id: last.id,
                k: Some(last.updated_at.to_rfc3339_opts(SecondsFormat::Micros, true)),
            })
        })
        .transpose()?;

    Ok(SyncProductsResponse {
        data: rows.into_iter().map(ProductDto::from).collect(),
        page: PageMeta {
            next_cursor,
            has_more,
            limit,
        },
        server_time,
    })
}
