use chrono::{DateTime, Utc};
use sea_orm::sea_query::Expr;
use sea_orm::{
    ActiveModelTrait, ColumnTrait, Condition, ConnectionTrait, EntityTrait, QueryFilter,
    QueryOrder, QuerySelect, Set,
};
use serde_json::Value;
use uuid::Uuid;

use crate::entities::{inventory_movement, product};
use crate::error::AppError;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum StockState {
    Low,
    Out,
    Ok,
}

pub struct ProductFilter {
    pub tenant_id: Uuid,
    pub cursor_id: Option<Uuid>,
    pub q: Option<String>,
    pub category_id: Option<Uuid>,
    pub active: Option<bool>,
    pub stock_state: Option<StockState>,
    pub limit: u64,
}

pub struct NewProduct {
    pub id: Uuid,
    pub tenant_id: Uuid,
    pub category_id: Option<Uuid>,
    pub sku: Option<String>,
    pub name: String,
    pub description: Option<String>,
    pub price_cents: i64,
    pub cost_cents: Option<i64>,
    pub track_stock: bool,
    pub low_stock_threshold: i32,
    pub attributes: Value,
    pub image_url: Option<String>,
    pub is_active: bool,
}

pub fn escape_like_pattern(input: &str) -> String {
    let mut escaped = String::with_capacity(input.len() + 4);
    for ch in input.chars() {
        match ch {
            '\\' | '%' | '_' => {
                escaped.push('\\');
                escaped.push(ch);
            }
            _ => escaped.push(ch),
        }
    }
    escaped
}

pub async fn list_products<C: ConnectionTrait>(
    conn: &C,
    filter: ProductFilter,
) -> Result<Vec<product::Model>, AppError> {
    let mut query = product::Entity::find()
        .filter(product::Column::TenantId.eq(filter.tenant_id))
        .filter(product::Column::DeletedAt.is_null());

    if let Some(cat_id) = filter.category_id {
        query = query.filter(product::Column::CategoryId.eq(cat_id));
    }

    if let Some(is_active) = filter.active {
        query = query.filter(product::Column::IsActive.eq(is_active));
    }

    if let Some(stock_state) = filter.stock_state {
        let cond = match stock_state {
            StockState::Out => Condition::all()
                .add(product::Column::TrackStock.eq(true))
                .add(product::Column::StockQty.lte(0)),
            StockState::Low => Condition::all()
                .add(product::Column::TrackStock.eq(true))
                .add(product::Column::StockQty.gt(0))
                .add(
                    Expr::col(product::Column::StockQty)
                        .lte(Expr::col(product::Column::LowStockThreshold)),
                ),
            StockState::Ok => Condition::any()
                .add(product::Column::TrackStock.eq(false))
                .add(
                    Expr::col(product::Column::StockQty)
                        .gt(Expr::col(product::Column::LowStockThreshold)),
                ),
        };
        query = query.filter(cond);
    }

    if let Some(cursor_id) = filter.cursor_id {
        query = query.filter(product::Column::Id.lt(cursor_id));
    }

    if let Some(q) = filter.q.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        let like_pattern = format!("%{}%", escape_like_pattern(q));
        let search_cond = Condition::any()
            .add(Expr::cust_with_values(
                "search @@ websearch_to_tsquery('simple', $1)",
                [sea_orm::Value::from(q)],
            ))
            .add(Expr::cust_with_values(
                r#"name ILIKE $1 ESCAPE '\'"#,
                [sea_orm::Value::from(like_pattern.clone())],
            ))
            .add(Expr::cust_with_values(
                r#"sku ILIKE $1 ESCAPE '\'"#,
                [sea_orm::Value::from(like_pattern)],
            ));
        query = query.filter(search_cond);
    }

    Ok(query
        .order_by_desc(product::Column::Id)
        .limit(filter.limit + 1)
        .all(conn)
        .await?)
}

pub async fn find_active_by_id_and_tenant<C: ConnectionTrait>(
    conn: &C,
    id: Uuid,
    tenant_id: Uuid,
) -> Result<Option<product::Model>, AppError> {
    Ok(product::Entity::find()
        .filter(product::Column::Id.eq(id))
        .filter(product::Column::TenantId.eq(tenant_id))
        .filter(product::Column::DeletedAt.is_null())
        .one(conn)
        .await?)
}

pub async fn insert_product<C: ConnectionTrait>(
    conn: &C,
    input: NewProduct,
) -> Result<product::Model, AppError> {
    let model = product::ActiveModel {
        id: Set(input.id),
        tenant_id: Set(input.tenant_id),
        category_id: Set(input.category_id),
        sku: Set(input.sku),
        name: Set(input.name),
        description: Set(input.description),
        price_cents: Set(input.price_cents),
        cost_cents: Set(input.cost_cents),
        stock_qty: Set(0),
        track_stock: Set(input.track_stock),
        low_stock_threshold: Set(input.low_stock_threshold),
        attributes: Set(input.attributes),
        image_url: Set(input.image_url),
        is_active: Set(input.is_active),
        ..Default::default()
    };
    Ok(model.insert(conn).await?)
}

pub struct NewMovement {
    pub id: Uuid,
    pub tenant_id: Uuid,
    pub product_id: Uuid,
    pub qty_delta: i32,
    pub reason: String,
    pub note: Option<String>,
    pub actor_user_id: Option<Uuid>,
}

pub async fn insert_movement<C: ConnectionTrait>(
    conn: &C,
    input: NewMovement,
) -> Result<inventory_movement::Model, AppError> {
    let model = inventory_movement::ActiveModel {
        id: Set(input.id),
        tenant_id: Set(input.tenant_id),
        product_id: Set(input.product_id),
        qty_delta: Set(input.qty_delta),
        reason: Set(input.reason),
        order_id: Set(None),
        note: Set(input.note),
        actor_user_id: Set(input.actor_user_id),
        ..Default::default()
    };
    Ok(model.insert(conn).await?)
}

pub async fn soft_delete_product<C: ConnectionTrait>(
    conn: &C,
    id: Uuid,
    tenant_id: Uuid,
    now: DateTime<Utc>,
) -> Result<u64, AppError> {
    let res = product::Entity::update_many()
        .col_expr(product::Column::DeletedAt, Expr::value(now))
        .col_expr(product::Column::IsActive, Expr::value(false))
        .filter(product::Column::Id.eq(id))
        .filter(product::Column::TenantId.eq(tenant_id))
        .filter(product::Column::DeletedAt.is_null())
        .exec(conn)
        .await?;
    Ok(res.rows_affected)
}
