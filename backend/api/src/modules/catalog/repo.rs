use sea_orm::{
    ColumnTrait, ConnectionTrait, DatabaseBackend, EntityTrait, FromQueryResult, QueryFilter,
    QueryOrder, QuerySelect, Statement,
};
use serde_json::Value;
use uuid::Uuid;

use crate::entities::{category, order, tenant};
use crate::error::AppError;
use crate::modules::products::repo::escape_like_pattern;

#[derive(Debug, FromQueryResult)]
pub struct PublicStoreRow {
    pub id: Uuid,
    pub slug: String,
    pub name: String,
    pub business_type: String,
    pub currency: String,
    pub timezone: String,
    pub is_open: bool,
    pub settings: Value,
    pub active_products_count: i64,
    pub estimated_wait_minutes: i32,
}

const PUBLIC_STORE_SELECT: &str = "
    SELECT
        t.id,
        t.slug::text AS slug,
        t.name,
        t.business_type,
        t.currency::text AS currency,
        t.timezone,
        t.is_open,
        t.settings,
        (
            SELECT count(*)::bigint
              FROM products p
             WHERE p.tenant_id = t.id
               AND p.deleted_at IS NULL
               AND p.is_active = true
        ) AS active_products_count,
        greatest(
            1,
            coalesce(nullif(t.settings ->> 'prep_base_minutes', '')::integer, 15)
            + coalesce(nullif(t.settings ->> 'prep_minutes_per_order', '')::integer, 4)
              * (
                  SELECT count(*)::integer
                    FROM orders o
                   WHERE o.tenant_id = t.id
                     AND o.status IN ('pending', 'confirmed', 'preparing')
              )
        )::integer AS estimated_wait_minutes
    FROM tenants t
";

pub async fn list_listed_stores<C: ConnectionTrait>(
    conn: &C,
    cursor_id: Option<Uuid>,
    business_type: Option<&str>,
    q: Option<&str>,
    limit: u64,
) -> Result<Vec<PublicStoreRow>, AppError> {
    let like_pattern = q
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| format!("%{}%", escape_like_pattern(s)));

    let sql = format!(
        "{PUBLIC_STORE_SELECT}
         WHERE t.is_listed = true
           AND ($1::uuid IS NULL OR t.id < $1::uuid)
           AND ($2::text IS NULL OR t.business_type = $2)
           AND (
               $3::text IS NULL
               OR t.name ILIKE $3 ESCAPE '\\'
               OR t.slug::text ILIKE $3 ESCAPE '\\'
               OR coalesce(t.settings ->> 'tagline', '') ILIKE $3 ESCAPE '\\'
               OR coalesce(t.settings ->> 'short_name', '') ILIKE $3 ESCAPE '\\'
           )
         ORDER BY t.id DESC
         LIMIT $4"
    );

    let limit_plus_one = i64::try_from(limit + 1).unwrap_or(101);
    Ok(
        PublicStoreRow::find_by_statement(Statement::from_sql_and_values(
            DatabaseBackend::Postgres,
            sql,
            [
                cursor_id.into(),
                business_type.map(ToString::to_string).into(),
                like_pattern.into(),
                limit_plus_one.into(),
            ],
        ))
        .all(conn)
        .await?,
    )
}

pub async fn find_public_store_by_slug<C: ConnectionTrait>(
    conn: &C,
    slug: &str,
) -> Result<Option<PublicStoreRow>, AppError> {
    let sql = format!("{PUBLIC_STORE_SELECT} WHERE t.slug = $1");
    Ok(
        PublicStoreRow::find_by_statement(Statement::from_sql_and_values(
            DatabaseBackend::Postgres,
            sql,
            [slug.into()],
        ))
        .one(conn)
        .await?,
    )
}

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

pub async fn find_order_by_number<C: ConnectionTrait>(
    conn: &C,
    tenant_id: Uuid,
    number: i64,
) -> Result<Option<order::Model>, AppError> {
    Ok(order::Entity::find()
        .filter(order::Column::TenantId.eq(tenant_id))
        .filter(order::Column::Number.eq(number))
        .one(conn)
        .await?)
}
