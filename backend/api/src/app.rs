use std::sync::Arc;
use std::time::Duration;

use axum::http::{header, HeaderName, HeaderValue, Method, StatusCode};
use axum::middleware;
use axum::routing::{get, patch, post};
use axum::Router;
use tower_governor::governor::GovernorConfigBuilder;
use tower_governor::key_extractor::PeerIpKeyExtractor;
use tower_governor::GovernorLayer;
use tower_http::compression::CompressionLayer;
use tower_http::cors::CorsLayer;
use tower_http::limit::RequestBodyLimitLayer;
use tower_http::request_id::{MakeRequestUuid, PropagateRequestIdLayer, SetRequestIdLayer};
use tower_http::timeout::TimeoutLayer;
use tower_http::trace::TraceLayer;

use crate::error::AppError;
use crate::middleware::auth::require_auth_middleware;
use crate::middleware::csrf::{csrf_middleware, verify_optional_origin_middleware};
use crate::middleware::security_headers::security_headers_middleware;
use crate::modules::{
    ai, auth, catalog, categories, health, orders, products, reports, sync, webhooks,
};
use crate::state::AppState;

const MAX_BODY_BYTES: usize = 1024 * 1024;
const REQUEST_TIMEOUT_SECS: u64 = 30;

pub fn build_router(state: AppState) -> Result<Router, AppError> {
    // 5 requests/minute per peer IP (1 token every 12s, burst 5)
    let auth_governor_conf = Arc::new(
        GovernorConfigBuilder::default()
            .per_second(12)
            .burst_size(5)
            .key_extractor(PeerIpKeyExtractor)
            .finish()
            .ok_or(AppError::Internal)?,
    );

    // 20 requests/minute per peer IP (1 token every 3s, burst 20)
    let public_write_governor_conf = Arc::new(
        GovernorConfigBuilder::default()
            .per_second(3)
            .burst_size(20)
            .key_extractor(PeerIpKeyExtractor)
            .finish()
            .ok_or(AppError::Internal)?,
    );

    let auth_rate_limited = Router::new()
        .route("/auth/register", post(auth::handlers::register))
        .route("/auth/login", post(auth::handlers::login))
        .layer(GovernorLayer::new(auth_governor_conf));

    let auth_public = Router::new()
        .route("/auth/refresh", post(auth::handlers::refresh))
        .route("/auth/logout", post(auth::handlers::logout));

    let public_rate_limited = Router::new()
        .route(
            "/public/stores/{slug}/orders",
            post(catalog::handlers::create_order),
        )
        .route(
            "/public/stores/{slug}/ai/chat",
            post(ai::handlers::public_chat),
        )
        .layer(GovernorLayer::new(public_write_governor_conf));

    let public_catalog = Router::new()
        .route("/public/stores/{slug}", get(catalog::handlers::get_store))
        .route(
            "/public/stores/{slug}/categories",
            get(catalog::handlers::list_categories),
        )
        .route(
            "/public/stores/{slug}/products",
            get(catalog::handlers::list_products),
        )
        .merge(public_rate_limited)
        .route_layer(middleware::from_fn_with_state(
            state.clone(),
            verify_optional_origin_middleware,
        ));

    let webhook_routes = Router::new().route(
        "/webhooks/whatsapp",
        get(webhooks::handlers::verify_whatsapp).post(webhooks::handlers::receive_whatsapp),
    );

    let protected = Router::new()
        .route("/auth/me", get(auth::handlers::me))
        .route(
            "/categories",
            get(categories::handlers::list_categories).post(categories::handlers::create_category),
        )
        .route(
            "/products",
            get(products::handlers::list_products).post(products::handlers::create_product),
        )
        .route(
            "/products/{id}",
            get(products::handlers::get_product)
                .patch(products::handlers::update_product)
                .delete(products::handlers::delete_product),
        )
        .route(
            "/products/{id}/stock-adjustments",
            post(products::handlers::adjust_stock),
        )
        .route("/sync/products", get(sync::handlers::sync_products))
        .route(
            "/orders",
            get(orders::handlers::list_orders).post(orders::handlers::create_order),
        )
        .route("/orders/{id}", get(orders::handlers::get_order))
        .route(
            "/orders/{id}/status",
            patch(orders::handlers::update_order_status),
        )
        .route("/orders/{id}/cancel", post(orders::handlers::cancel_order))
        .route("/reports/summary", get(reports::handlers::sales_summary))
        .route("/ai/chat", post(ai::handlers::staff_chat))
        .route_layer(middleware::from_fn_with_state(
            state.clone(),
            require_auth_middleware,
        ));

    let api_v1 = Router::new()
        .route("/health", get(health::health_check))
        .merge(auth_rate_limited)
        .merge(auth_public)
        .merge(public_catalog)
        .merge(webhook_routes)
        .merge(protected);

    let origins: Vec<HeaderValue> = state
        .config
        .allowed_origins
        .iter()
        .filter_map(|o| HeaderValue::from_str(o).ok())
        .collect();

    let cors = CorsLayer::new()
        .allow_origin(origins)
        .allow_credentials(true)
        .allow_methods([
            Method::GET,
            Method::POST,
            Method::PUT,
            Method::PATCH,
            Method::DELETE,
            Method::OPTIONS,
        ])
        .allow_headers([
            header::CONTENT_TYPE,
            HeaderName::from_static("x-csrf-token"),
            HeaderName::from_static("idempotency-key"),
        ]);

    let x_request_id = HeaderName::from_static("x-request-id");

    let router = Router::new()
        .nest("/api/v1", api_v1)
        .layer(middleware::from_fn_with_state(
            state.clone(),
            csrf_middleware,
        ))
        .layer(TimeoutLayer::with_status_code(
            StatusCode::REQUEST_TIMEOUT,
            Duration::from_secs(REQUEST_TIMEOUT_SECS),
        ))
        .layer(RequestBodyLimitLayer::new(MAX_BODY_BYTES))
        .layer(CompressionLayer::new())
        .layer(cors)
        .layer(middleware::from_fn_with_state(
            state.clone(),
            security_headers_middleware,
        ))
        .layer(TraceLayer::new_for_http())
        .layer(PropagateRequestIdLayer::new(x_request_id.clone()))
        .layer(SetRequestIdLayer::new(x_request_id, MakeRequestUuid))
        .with_state(state);

    Ok(router)
}
