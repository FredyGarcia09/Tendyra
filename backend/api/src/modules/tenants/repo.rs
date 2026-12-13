use sea_orm::{ConnectionTrait, EntityTrait};
use uuid::Uuid;

use crate::entities::tenant;
use crate::error::AppError;

pub async fn find_by_id<C: ConnectionTrait>(
    conn: &C,
    tenant_id: Uuid,
) -> Result<Option<tenant::Model>, AppError> {
    Ok(tenant::Entity::find_by_id(tenant_id).one(conn).await?)
}
