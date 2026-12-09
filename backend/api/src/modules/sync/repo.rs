use chrono::{DateTime, Utc};
use sea_orm::{
    ColumnTrait, Condition, ConnectionTrait, DatabaseBackend, EntityTrait, FromQueryResult,
    QueryFilter, QueryOrder, QuerySelect, Statement,
};
use uuid::Uuid;

use crate::entities::product;
use crate::error::AppError;

#[derive(FromQueryResult)]
struct ServerTimeRow {
    server_time: DateTime<Utc>,
}

pub async fn db_now<C: ConnectionTrait>(conn: &C) -> Result<DateTime<Utc>, AppError> {
    let row = ServerTimeRow::find_by_statement(Statement::from_string(
        DatabaseBackend::Postgres,
        "SELECT now() AS server_time",
    ))
    .one(conn)
    .await?
    .ok_or(AppError::Internal)?;
    Ok(row.server_time)
}

pub async fn list_products_delta<C: ConnectionTrait>(
    conn: &C,
    tenant_id: Uuid,
    since: Option<(DateTime<Utc>, Uuid)>,
    limit: u64,
) -> Result<Vec<product::Model>, AppError> {
    let mut query = product::Entity::find().filter(product::Column::TenantId.eq(tenant_id));

    if let Some((since_ts, since_id)) = since {
        let delta_cond = Condition::any()
            .add(product::Column::UpdatedAt.gt(since_ts))
            .add(
                Condition::all()
                    .add(product::Column::UpdatedAt.eq(since_ts))
                    .add(product::Column::Id.gt(since_id)),
            );
        query = query.filter(delta_cond);
    }

    Ok(query
        .order_by_asc(product::Column::UpdatedAt)
        .order_by_asc(product::Column::Id)
        .limit(limit + 1)
        .all(conn)
        .await?)
}
