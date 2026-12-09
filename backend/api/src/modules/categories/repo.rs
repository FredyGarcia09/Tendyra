use sea_orm::{
    ActiveModelTrait, ColumnTrait, ConnectionTrait, EntityTrait, QueryFilter, QueryOrder,
    QuerySelect, Set,
};
use uuid::Uuid;

use crate::entities::category;
use crate::error::AppError;

pub async fn list_by_tenant<C: ConnectionTrait>(
    conn: &C,
    tenant_id: Uuid,
) -> Result<Vec<category::Model>, AppError> {
    Ok(category::Entity::find()
        .filter(category::Column::TenantId.eq(tenant_id))
        .order_by_asc(category::Column::Position)
        .order_by_asc(category::Column::Name)
        .limit(200)
        .all(conn)
        .await?)
}

pub async fn find_by_id_and_tenant<C: ConnectionTrait>(
    conn: &C,
    id: Uuid,
    tenant_id: Uuid,
) -> Result<Option<category::Model>, AppError> {
    Ok(category::Entity::find()
        .filter(category::Column::Id.eq(id))
        .filter(category::Column::TenantId.eq(tenant_id))
        .one(conn)
        .await?)
}

pub async fn insert<C: ConnectionTrait>(
    conn: &C,
    id: Uuid,
    tenant_id: Uuid,
    name: String,
    slug: String,
    position: i32,
    is_active: bool,
) -> Result<category::Model, AppError> {
    let model = category::ActiveModel {
        id: Set(id),
        tenant_id: Set(tenant_id),
        name: Set(name),
        slug: Set(slug),
        position: Set(position),
        is_active: Set(is_active),
        ..Default::default()
    };
    Ok(model.insert(conn).await?)
}
