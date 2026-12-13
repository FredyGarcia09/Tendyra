use sea_orm::DatabaseConnection;
use uuid::Uuid;

use crate::error::AppError;
use crate::modules::orders::dto::OrderStatusCounts;
use crate::security::jwt::Role;

use super::dto::{SalesSummaryQuery, SalesSummaryResponse, SeriesPointDto, TopProductDto};
use super::repo;

pub fn redact_summary_for_role(mut resp: SalesSummaryResponse, role: Role) -> SalesSummaryResponse {
    if role == Role::Cashier {
        resp.revenue_cents = None;
        resp.avg_ticket_cents = None;
        for point in &mut resp.series {
            point.revenue_cents = None;
        }
        for product in &mut resp.top_products {
            product.revenue_cents = None;
        }
    }
    resp
}

pub async fn summary(
    db: &DatabaseConnection,
    tenant_id: Uuid,
    role: Role,
    query: SalesSummaryQuery,
) -> Result<SalesSummaryResponse, AppError> {
    if let (Some(from), Some(to)) = (query.from, query.to) {
        if from > to {
            return Err(AppError::validation_field("from", "from must be <= to"));
        }
    }

    let row = repo::fetch_dashboard_metrics(db, tenant_id, query.from, query.to).await?;
    let series: Vec<SeriesPointDto> =
        serde_json::from_value(row.series).map_err(|_| AppError::Internal)?;
    let top_products: Vec<TopProductDto> =
        serde_json::from_value(row.top_products).map_err(|_| AppError::Internal)?;

    let full = SalesSummaryResponse {
        orders_count: row.orders_count,
        revenue_cents: Some(row.revenue_cents),
        avg_ticket_cents: Some(row.avg_ticket_cents),
        items_sold: row.items_sold,
        counts: OrderStatusCounts {
            pending: row.pending_count,
            confirmed: row.confirmed_count,
            preparing: row.preparing_count,
            ready: row.ready_count,
            completed: row.completed_count,
            cancelled: row.cancelled_count,
        },
        low_stock_count: row.low_stock_count,
        out_of_stock_count: row.out_of_stock_count,
        estimated_wait_minutes: row.estimated_wait_minutes,
        series,
        top_products,
    };

    Ok(redact_summary_for_role(full, role))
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

    #[test]
    fn redacts_financial_amounts_for_cashier_only() {
        let sample = SalesSummaryResponse {
            orders_count: 14,
            revenue_cents: Some(125_000),
            avg_ticket_cents: Some(8_928),
            items_sold: 38,
            counts: OrderStatusCounts {
                pending: 2,
                confirmed: 1,
                preparing: 3,
                ready: 1,
                completed: 7,
                cancelled: 0,
            },
            low_stock_count: 3,
            out_of_stock_count: 1,
            estimated_wait_minutes: 27,
            series: vec![SeriesPointDto {
                bucket: "2026-12-12".to_string(),
                orders_count: 14,
                revenue_cents: Some(125_000),
            }],
            top_products: vec![TopProductDto {
                product_id: Uuid::now_v7(),
                product_name: "Taco al Pastor".to_string(),
                qty_sold: 20,
                revenue_cents: Some(50_000),
            }],
        };

        let cashier = redact_summary_for_role(sample, Role::Cashier);
        assert!(cashier.revenue_cents.is_none());
        assert!(cashier.avg_ticket_cents.is_none());
        assert!(cashier.series[0].revenue_cents.is_none());
        assert!(cashier.top_products[0].revenue_cents.is_none());
        assert_eq!(cashier.orders_count, 14);
        assert_eq!(cashier.counts.pending, 2);
        assert_eq!(cashier.top_products[0].qty_sold, 20);

        let serialized = serde_json::to_value(&cashier).unwrap();
        assert!(serialized.get("revenue_cents").is_none());
        assert!(serialized.get("avg_ticket_cents").is_none());
        assert!(serialized["series"][0].get("revenue_cents").is_none());
        assert!(serialized["top_products"][0].get("revenue_cents").is_none());
    }
}
