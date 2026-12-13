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

pub struct NewCategory {
    pub id: Uuid,
    pub tenant_id: Uuid,
    pub name: String,
    pub slug: String,
    pub description: Option<String>,
    pub position: i32,
    pub is_active: bool,
}

pub async fn insert<C: ConnectionTrait>(
    conn: &C,
    input: NewCategory,
) -> Result<category::Model, AppError> {
    let model = category::ActiveModel {
        id: Set(input.id),
        tenant_id: Set(input.tenant_id),
        name: Set(input.name),
        slug: Set(input.slug),
        description: Set(input.description),
        position: Set(input.position),
        is_active: Set(input.is_active),
        ..Default::default()
    };
    Ok(model.insert(conn).await?)
}

pub async fn delete_by_id_and_tenant<C: ConnectionTrait>(
    conn: &C,
    id: Uuid,
    tenant_id: Uuid,
) -> Result<u64, AppError> {
    let res = category::Entity::delete_many()
        .filter(category::Column::Id.eq(id))
        .filter(category::Column::TenantId.eq(tenant_id))
        .exec(conn)
        .await?;
    Ok(res.rows_affected)
}
