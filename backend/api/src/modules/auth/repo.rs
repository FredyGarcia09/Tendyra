use chrono::{DateTime, Utc};
use sea_orm::entity::prelude::IpNetwork;
use sea_orm::{ActiveModelTrait, ColumnTrait, ConnectionTrait, EntityTrait, QueryFilter, Set};
use uuid::Uuid;

use crate::entities::{refresh_token, tenant, user};
use crate::error::AppError;

pub struct NewTenant {
    pub id: Uuid,
    pub slug: String,
    pub name: String,
    pub business_type: String,
    pub settings: serde_json::Value,
}

pub struct NewUser {
    pub id: Uuid,
    pub tenant_id: Uuid,
    pub email: String,
    pub password_hash: String,
    pub full_name: String,
    pub role: String,
}

pub struct NewRefreshToken {
    pub id: Uuid,
    pub user_id: Uuid,
    pub family_id: Uuid,
    pub token_hash: Vec<u8>,
    pub expires_at: DateTime<Utc>,
    pub user_agent: Option<String>,
    pub ip: Option<IpNetwork>,
}

pub async fn insert_tenant<C: ConnectionTrait>(
    conn: &C,
    input: NewTenant,
) -> Result<tenant::Model, AppError> {
    let model = tenant::ActiveModel {
        id: Set(input.id),
        slug: Set(input.slug),
        name: Set(input.name),
        business_type: Set(input.business_type),
        settings: Set(input.settings),
        ..Default::default()
    };
    Ok(model.insert(conn).await?)
}

pub async fn insert_user<C: ConnectionTrait>(
    conn: &C,
    input: NewUser,
) -> Result<user::Model, AppError> {
    let model = user::ActiveModel {
        id: Set(input.id),
        tenant_id: Set(input.tenant_id),
        email: Set(input.email),
        password_hash: Set(input.password_hash),
        full_name: Set(input.full_name),
        role: Set(input.role),
        is_active: Set(true),
        ..Default::default()
    };
    Ok(model.insert(conn).await?)
}

pub async fn insert_refresh_token<C: ConnectionTrait>(
    conn: &C,
    input: NewRefreshToken,
) -> Result<refresh_token::Model, AppError> {
    let model = refresh_token::ActiveModel {
        id: Set(input.id),
        user_id: Set(input.user_id),
        family_id: Set(input.family_id),
        token_hash: Set(input.token_hash),
        expires_at: Set(input.expires_at),
        user_agent: Set(input.user_agent),
        ip: Set(input.ip),
        ..Default::default()
    };
    Ok(model.insert(conn).await?)
}

pub async fn find_user_with_tenant_by_email<C: ConnectionTrait>(
    conn: &C,
    email: &str,
) -> Result<Option<(user::Model, tenant::Model)>, AppError> {
    let found = user::Entity::find()
        .filter(user::Column::Email.eq(email))
        .find_also_related(tenant::Entity)
        .one(conn)
        .await?;

    Ok(found.and_then(|(u, t)| t.map(|tenant_model| (u, tenant_model))))
}

pub async fn find_active_user_with_tenant_by_id<C: ConnectionTrait>(
    conn: &C,
    user_id: Uuid,
    tenant_id: Uuid,
) -> Result<Option<(user::Model, tenant::Model)>, AppError> {
    let found = user::Entity::find()
        .filter(user::Column::Id.eq(user_id))
        .filter(user::Column::TenantId.eq(tenant_id))
        .filter(user::Column::IsActive.eq(true))
        .find_also_related(tenant::Entity)
        .one(conn)
        .await?;

    Ok(found.and_then(|(u, t)| t.map(|tenant_model| (u, tenant_model))))
}

pub async fn touch_last_login<C: ConnectionTrait>(
    conn: &C,
    user_id: Uuid,
    now: DateTime<Utc>,
) -> Result<(), AppError> {
    user::Entity::update_many()
        .col_expr(
            user::Column::LastLoginAt,
            sea_orm::sea_query::Expr::value(now),
        )
        .filter(user::Column::Id.eq(user_id))
        .exec(conn)
        .await?;
    Ok(())
}

pub async fn find_refresh_token_by_hash<C: ConnectionTrait>(
    conn: &C,
    token_hash: &[u8],
) -> Result<Option<refresh_token::Model>, AppError> {
    Ok(refresh_token::Entity::find()
        .filter(refresh_token::Column::TokenHash.eq(token_hash.to_vec()))
        .one(conn)
        .await?)
}

pub async fn mark_refresh_token_replaced<C: ConnectionTrait>(
    conn: &C,
    token_id: Uuid,
    replaced_by: Uuid,
    now: DateTime<Utc>,
) -> Result<u64, AppError> {
    let res = refresh_token::Entity::update_many()
        .col_expr(
            refresh_token::Column::RevokedAt,
            sea_orm::sea_query::Expr::value(now),
        )
        .col_expr(
            refresh_token::Column::ReplacedBy,
            sea_orm::sea_query::Expr::value(replaced_by),
        )
        .filter(refresh_token::Column::Id.eq(token_id))
        .filter(refresh_token::Column::RevokedAt.is_null())
        .filter(refresh_token::Column::ReplacedBy.is_null())
        .exec(conn)
        .await?;
    Ok(res.rows_affected)
}

pub async fn revoke_refresh_family<C: ConnectionTrait>(
    conn: &C,
    family_id: Uuid,
    now: DateTime<Utc>,
) -> Result<(), AppError> {
    refresh_token::Entity::update_many()
        .col_expr(
            refresh_token::Column::RevokedAt,
            sea_orm::sea_query::Expr::value(now),
        )
        .filter(refresh_token::Column::FamilyId.eq(family_id))
        .filter(refresh_token::Column::RevokedAt.is_null())
        .exec(conn)
        .await?;
    Ok(())
}

pub async fn revoke_refresh_token_by_hash<C: ConnectionTrait>(
    conn: &C,
    token_hash: &[u8],
    now: DateTime<Utc>,
) -> Result<(), AppError> {
    refresh_token::Entity::update_many()
        .col_expr(
            refresh_token::Column::RevokedAt,
            sea_orm::sea_query::Expr::value(now),
        )
        .filter(refresh_token::Column::TokenHash.eq(token_hash.to_vec()))
        .filter(refresh_token::Column::RevokedAt.is_null())
        .exec(conn)
        .await?;
    Ok(())
}
