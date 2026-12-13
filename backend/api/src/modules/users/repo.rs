use chrono::{DateTime, Utc};
use sea_orm::sea_query::Expr;
use sea_orm::{
    ActiveModelTrait, ColumnTrait, ConnectionTrait, EntityTrait, QueryFilter, QueryOrder, Set,
};
use uuid::Uuid;

use crate::entities::{refresh_token, user};
use crate::error::AppError;

pub struct NewStaffUser {
    pub id: Uuid,
    pub tenant_id: Uuid,
    pub email: String,
    pub password_hash: String,
    pub full_name: String,
    pub role: String,
    pub is_active: bool,
}

pub async fn list_by_tenant<C: ConnectionTrait>(
    conn: &C,
    tenant_id: Uuid,
) -> Result<Vec<user::Model>, AppError> {
    Ok(user::Entity::find()
        .filter(user::Column::TenantId.eq(tenant_id))
        .order_by_asc(user::Column::CreatedAt)
        .order_by_asc(user::Column::Id)
        .all(conn)
        .await?)
}

pub async fn find_by_id_and_tenant<C: ConnectionTrait>(
    conn: &C,
    user_id: Uuid,
    tenant_id: Uuid,
) -> Result<Option<user::Model>, AppError> {
    Ok(user::Entity::find()
        .filter(user::Column::Id.eq(user_id))
        .filter(user::Column::TenantId.eq(tenant_id))
        .one(conn)
        .await?)
}

pub async fn insert_user<C: ConnectionTrait>(
    conn: &C,
    input: NewStaffUser,
) -> Result<user::Model, AppError> {
    let model = user::ActiveModel {
        id: Set(input.id),
        tenant_id: Set(input.tenant_id),
        email: Set(input.email),
        password_hash: Set(input.password_hash),
        full_name: Set(input.full_name),
        role: Set(input.role),
        is_active: Set(input.is_active),
        ..Default::default()
    };
    Ok(model.insert(conn).await?)
}

pub async fn revoke_all_refresh_tokens_for_user<C: ConnectionTrait>(
    conn: &C,
    user_id: Uuid,
    now: DateTime<Utc>,
) -> Result<(), AppError> {
    refresh_token::Entity::update_many()
        .col_expr(refresh_token::Column::RevokedAt, Expr::value(now))
        .filter(refresh_token::Column::UserId.eq(user_id))
        .filter(refresh_token::Column::RevokedAt.is_null())
        .exec(conn)
        .await?;
    Ok(())
}
