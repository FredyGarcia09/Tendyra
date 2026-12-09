use chrono::{DateTime, Utc};
use sea_orm::{ConnectionTrait, DatabaseBackend, FromQueryResult, Statement};
use serde_json::Value;
use uuid::Uuid;

use crate::error::AppError;

#[derive(Debug, FromQueryResult)]
pub struct SalesSummaryRow {
    pub orders_count: i64,
    pub revenue_cents: i64,
    pub avg_ticket_cents: i64,
    pub top_products: Value,
}

pub async fn fetch_sales_summary<C: ConnectionTrait>(
    conn: &C,
    tenant_id: Uuid,
    from: Option<DateTime<Utc>>,
    to: Option<DateTime<Utc>>,
) -> Result<SalesSummaryRow, AppError> {
    let row = SalesSummaryRow::find_by_statement(Statement::from_sql_and_values(
        DatabaseBackend::Postgres,
        "SELECT orders_count, revenue_cents, avg_ticket_cents, top_products FROM fn_sales_summary($1::uuid, $2::timestamptz, $3::timestamptz)",
        [tenant_id.into(), from.into(), to.into()],
    ))
    .one(conn)
    .await?
    .ok_or(AppError::Internal)?;

    Ok(row)
}
