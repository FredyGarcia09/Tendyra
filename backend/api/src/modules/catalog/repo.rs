use sea_orm::{ColumnTrait, ConnectionTrait, EntityTrait, QueryFilter, QueryOrder, QuerySelect};
use uuid::Uuid;

use crate::entities::{category, tenant};
use crate::error::AppError;

pub async fn find_tenant_by_slug<C: ConnectionTrait>(
    conn: &C,
    slug: &str,
) -> Result<Option<tenant::Model>, AppError> {
    Ok(tenant::Entity::find()
        .filter(tenant::Column::Slug.eq(slug))
        .one(conn)
        .await?)
}

pub async fn list_active_categories<C: ConnectionTrait>(
    conn: &C,
    tenant_id: Uuid,
) -> Result<Vec<category::Model>, AppError> {
    Ok(category::Entity::find()
        .filter(category::Column::TenantId.eq(tenant_id))
        .filter(category::Column::IsActive.eq(true))
        .order_by_asc(category::Column::Position)
        .order_by_asc(category::Column::Name)
        .limit(200)
        .all(conn)
        .await?)
}
