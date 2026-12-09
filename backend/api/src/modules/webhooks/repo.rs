use sea_orm::sea_query::Expr;
use sea_orm::{ConnectionTrait, EntityTrait, QueryFilter};

use crate::entities::tenant;
use crate::error::AppError;

pub async fn find_tenant_by_whatsapp_phone_number_id<C: ConnectionTrait>(
    conn: &C,
    phone_number_id: &str,
) -> Result<Option<tenant::Model>, AppError> {
    Ok(tenant::Entity::find()
        .filter(Expr::cust_with_values(
            "settings->>'whatsapp_phone_number_id' = $1",
            [sea_orm::Value::from(phone_number_id)],
        ))
        .one(conn)
        .await?)
}
