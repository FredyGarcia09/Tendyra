use chrono::{DateTime, Utc};
use sea_orm::sea_query::Expr;
use sea_orm::{
    ActiveModelTrait, ColumnTrait, Condition, ConnectionTrait, DatabaseBackend, EntityTrait,
    FromQueryResult, QueryFilter, QueryOrder, QuerySelect, Set, Statement,
};
use serde_json::Value;
use uuid::Uuid;

use crate::entities::{order, order_item};
use crate::error::AppError;
use crate::modules::products::repo::escape_like_pattern;

use super::dto::OrderStatusCounts;

pub struct PlaceOrderParams {
    pub tenant_id: Uuid,
    pub channel: String,
    pub items_json: Value,
    pub customer_name: Option<String>,
    pub customer_phone: Option<String>,
    pub notes: Option<String>,
    pub actor_user_id: Option<Uuid>,
    pub idempotency_key: String,
    pub offline: bool,
    pub placed_at: Option<DateTime<Utc>>,
    pub fulfillment_type: String,
    pub delivery_address: Option<String>,
    pub payment_method: Option<String>,
    pub initial_status: String,
}

#[derive(FromQueryResult)]
struct OrderIdRow {
    id: Uuid,
}

#[derive(FromQueryResult)]
struct PlacedOrderRow {
    order_id: Uuid,
}

pub async fn place_order<C: ConnectionTrait>(
    conn: &C,
    params: PlaceOrderParams,
) -> Result<(Uuid, bool), AppError> {
    // Acquire the exact same advisory lock as fn_place_order so we can race-freely detect
    // whether this idempotency key already existed (200) vs newly created (201).
    conn.execute(Statement::from_sql_and_values(
        DatabaseBackend::Postgres,
        "SELECT pg_advisory_xact_lock(hashtext($1::text), hashtext($2))",
        [
            params.tenant_id.to_string().into(),
            params.idempotency_key.clone().into(),
        ],
    ))
    .await?;

    let existing = OrderIdRow::find_by_statement(Statement::from_sql_and_values(
        DatabaseBackend::Postgres,
        "SELECT id FROM orders WHERE tenant_id = $1::uuid AND idempotency_key = $2",
        [
            params.tenant_id.into(),
            params.idempotency_key.clone().into(),
        ],
    ))
    .one(conn)
    .await?;

    if let Some(row) = existing {
        return Ok((row.id, false));
    }

    let placed = PlacedOrderRow::find_by_statement(Statement::from_sql_and_values(
        DatabaseBackend::Postgres,
        "SELECT fn_place_order($1::uuid, $2::text, $3::jsonb, $4::text, $5::text, $6::text, $7::uuid, $8::text, $9::boolean, $10::timestamptz, $11::text, $12::text, $13::text, $14::text) AS order_id",
        [
            params.tenant_id.into(),
            params.channel.into(),
            params.items_json.into(),
            params.customer_name.into(),
            params.customer_phone.into(),
            params.notes.into(),
            params.actor_user_id.into(),
            Some(params.idempotency_key).into(),
            params.offline.into(),
            params.placed_at.into(),
            params.fulfillment_type.into(),
            params.delivery_address.into(),
            params.payment_method.into(),
            params.initial_status.into(),
        ],
    ))
    .one(conn)
    .await?
    .ok_or(AppError::Internal)?;

    Ok((placed.order_id, true))
}

pub async fn cancel_order<C: ConnectionTrait>(
    conn: &C,
    tenant_id: Uuid,
    order_id: Uuid,
    actor_user_id: Uuid,
) -> Result<(), AppError> {
    conn.execute(Statement::from_sql_and_values(
        DatabaseBackend::Postgres,
        "CALL sp_cancel_order($1::uuid, $2::uuid, $3::uuid)",
        [
            tenant_id.into(),
            order_id.into(),
            Some(actor_user_id).into(),
        ],
    ))
    .await?;
    Ok(())
}

pub async fn find_by_id_and_tenant<C: ConnectionTrait>(
    conn: &C,
    order_id: Uuid,
    tenant_id: Uuid,
) -> Result<Option<order::Model>, AppError> {
    Ok(order::Entity::find()
        .filter(order::Column::Id.eq(order_id))
        .filter(order::Column::TenantId.eq(tenant_id))
        .one(conn)
        .await?)
}

pub async fn list_items_for_orders<C: ConnectionTrait>(
    conn: &C,
    tenant_id: Uuid,
    order_ids: &[Uuid],
) -> Result<Vec<order_item::Model>, AppError> {
    if order_ids.is_empty() {
        return Ok(Vec::new());
    }
    Ok(order_item::Entity::find()
        .filter(order_item::Column::TenantId.eq(tenant_id))
        .filter(order_item::Column::OrderId.is_in(order_ids.iter().copied()))
        .order_by_asc(order_item::Column::Id)
        .all(conn)
        .await?)
}

pub async fn list_orders<C: ConnectionTrait>(
    conn: &C,
    tenant_id: Uuid,
    status: Option<&str>,
    q: Option<&str>,
    cursor: Option<(DateTime<Utc>, Uuid)>,
    limit: u64,
) -> Result<Vec<order::Model>, AppError> {
    let mut query = order::Entity::find().filter(order::Column::TenantId.eq(tenant_id));

    if let Some(st) = status {
        query = query.filter(order::Column::Status.eq(st));
    }

    if let Some(search) = q.map(str::trim).filter(|s| !s.is_empty()) {
        let like_pattern = format!("%{}%", escape_like_pattern(search));
        let mut search_cond = Condition::any()
            .add(Expr::cust_with_values(
                r#"customer_name ILIKE $1 ESCAPE '\'"#,
                [sea_orm::Value::from(like_pattern.clone())],
            ))
            .add(Expr::cust_with_values(
                r#"customer_phone ILIKE $1 ESCAPE '\'"#,
                [sea_orm::Value::from(like_pattern)],
            ));

        if let Ok(order_num) = search.strip_prefix('#').unwrap_or(search).parse::<i64>() {
            search_cond = search_cond.add(order::Column::Number.eq(order_num));
        }

        query = query.filter(search_cond);
    }

    if let Some((cursor_ts, cursor_id)) = cursor {
        let cond = Condition::any()
            .add(order::Column::CreatedAt.lt(cursor_ts))
            .add(
                Condition::all()
                    .add(order::Column::CreatedAt.eq(cursor_ts))
                    .add(order::Column::Id.lt(cursor_id)),
            );
        query = query.filter(cond);
    }

    Ok(query
        .order_by_desc(order::Column::CreatedAt)
        .order_by_desc(order::Column::Id)
        .limit(limit + 1)
        .all(conn)
        .await?)
}

#[derive(FromQueryResult)]
struct OrderStatusCountsRow {
    pending: i64,
    confirmed: i64,
    preparing: i64,
    ready: i64,
    completed: i64,
    cancelled: i64,
}

pub async fn count_orders_by_status<C: ConnectionTrait>(
    conn: &C,
    tenant_id: Uuid,
) -> Result<OrderStatusCounts, AppError> {
    let row = OrderStatusCountsRow::find_by_statement(Statement::from_sql_and_values(
        DatabaseBackend::Postgres,
        "SELECT
            count(*) FILTER (WHERE status = 'pending')::bigint AS pending,
            count(*) FILTER (WHERE status = 'confirmed')::bigint AS confirmed,
            count(*) FILTER (WHERE status = 'preparing')::bigint AS preparing,
            count(*) FILTER (WHERE status = 'ready')::bigint AS ready,
            count(*) FILTER (WHERE status = 'completed')::bigint AS completed,
            count(*) FILTER (WHERE status = 'cancelled')::bigint AS cancelled
         FROM orders
         WHERE tenant_id = $1::uuid",
        [tenant_id.into()],
    ))
    .one(conn)
    .await?;

    Ok(match row {
        Some(r) => OrderStatusCounts {
            pending: r.pending,
            confirmed: r.confirmed,
            preparing: r.preparing,
            ready: r.ready,
            completed: r.completed,
            cancelled: r.cancelled,
        },
        None => OrderStatusCounts::default(),
    })
}

pub async fn update_status<C: ConnectionTrait>(
    conn: &C,
    model: order::Model,
    new_status: String,
) -> Result<order::Model, AppError> {
    let mut am: order::ActiveModel = model.into();
    am.status = Set(new_status);
    Ok(am.update(conn).await?)
}
