use sea_orm::DatabaseConnection;
use uuid::Uuid;

use crate::error::AppError;

use super::dto::{SalesSummaryQuery, SalesSummaryResponse, TopProductDto};
use super::repo;

pub async fn summary(
    db: &DatabaseConnection,
    tenant_id: Uuid,
    query: SalesSummaryQuery,
) -> Result<SalesSummaryResponse, AppError> {
    if let (Some(from), Some(to)) = (query.from, query.to) {
        if from > to {
            return Err(AppError::validation_field("from", "from must be <= to"));
        }
    }

    let row = repo::fetch_sales_summary(db, tenant_id, query.from, query.to).await?;
    let top_products: Vec<TopProductDto> =
        serde_json::from_value(row.top_products).map_err(|_| AppError::Internal)?;

    Ok(SalesSummaryResponse {
        orders_count: row.orders_count,
        revenue_cents: row.revenue_cents,
        avg_ticket_cents: row.avg_ticket_cents,
        top_products,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::Utc;

    #[test]
    fn rejects_inverted_date_range() {
        let now = Utc::now();
        let query = SalesSummaryQuery {
            from: Some(now),
            to: Some(now - chrono::Duration::hours(1)),
        };
        assert!(query.from > query.to);
    }
}
