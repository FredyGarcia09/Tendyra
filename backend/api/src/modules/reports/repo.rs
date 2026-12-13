use chrono::{DateTime, Utc};
use sea_orm::{ConnectionTrait, DatabaseBackend, FromQueryResult, Statement};
use serde_json::Value;
use uuid::Uuid;

use crate::error::AppError;

#[derive(Debug, FromQueryResult)]
pub struct DashboardMetricsRow {
    pub orders_count: i64,
    pub revenue_cents: i64,
    pub avg_ticket_cents: i64,
    pub items_sold: i64,
    pub pending_count: i64,
    pub confirmed_count: i64,
    pub preparing_count: i64,
    pub ready_count: i64,
    pub completed_count: i64,
    pub cancelled_count: i64,
    pub low_stock_count: i64,
    pub out_of_stock_count: i64,
    pub estimated_wait_minutes: i32,
    pub series: Value,
    pub top_products: Value,
}

pub async fn fetch_dashboard_metrics<C: ConnectionTrait>(
    conn: &C,
    tenant_id: Uuid,
    from: Option<DateTime<Utc>>,
    to: Option<DateTime<Utc>>,
) -> Result<DashboardMetricsRow, AppError> {
    let row = DashboardMetricsRow::find_by_statement(Statement::from_sql_and_values(
        DatabaseBackend::Postgres,
        "SELECT
            orders_count,
            revenue_cents,
            avg_ticket_cents,
            items_sold,
            pending_count,
            confirmed_count,
            preparing_count,
            ready_count,
            completed_count,
            cancelled_count,
            low_stock_count,
            out_of_stock_count,
            estimated_wait_minutes,
            series,
            top_products
         FROM fn_dashboard_metrics($1::uuid, $2::timestamptz, $3::timestamptz)",
        [tenant_id.into(), from.into(), to.into()],
    ))
    .one(conn)
    .await?
    .ok_or(AppError::Internal)?;

    Ok(row)
}
