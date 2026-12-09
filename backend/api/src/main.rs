mod app;
mod config;
mod db;
mod entities;
mod error;
mod middleware;
mod modules;
mod pagination;
mod security;
mod seed;
mod state;

use std::net::SocketAddr;
use std::process::ExitCode;

use tracing_subscriber::EnvFilter;

use crate::config::Config;
use crate::state::AppState;

#[tokio::main]
async fn main() -> ExitCode {
    let config = match Config::from_env() {
        Ok(c) => c,
        Err(err) => {
            eprintln!("configuration error: {err}");
            return ExitCode::FAILURE;
        }
    };

    init_tracing(&config.rust_log);

    let db = match db::connect_and_migrate(&config).await {
        Ok(conn) => conn,
        Err(err) => {
            tracing::error!(error = ?err, "failed to connect or migrate database");
            return ExitCode::FAILURE;
        }
    };

    let cmd = std::env::args().nth(1);
    if matches!(cmd.as_deref(), Some("seed")) {
        if let Err(err) = seed::run_seed(&db, &config).await {
            tracing::error!(error = ?err, "seed command failed");
            return ExitCode::FAILURE;
        }
        return ExitCode::SUCCESS;
    }

    let bind_addr = config.bind_addr;
    let state = AppState::new(db, config);
    let router = match app::build_router(state) {
        Ok(r) => r,
        Err(err) => {
            tracing::error!(error = ?err, "failed to build router");
            return ExitCode::FAILURE;
        }
    };

    let listener = match tokio::net::TcpListener::bind(bind_addr).await {
        Ok(l) => l,
        Err(err) => {
            tracing::error!(error = ?err, %bind_addr, "failed to bind TCP listener");
            return ExitCode::FAILURE;
        }
    };

    tracing::info!(%bind_addr, "Tendyra API listening");

    if let Err(err) = axum::serve(
        listener,
        router.into_make_service_with_connect_info::<SocketAddr>(),
    )
    .with_graceful_shutdown(shutdown_signal())
    .await
    {
        tracing::error!(error = ?err, "server error");
        return ExitCode::FAILURE;
    }

    ExitCode::SUCCESS
}

fn init_tracing(rust_log: &str) {
    let filter = EnvFilter::try_new(rust_log).unwrap_or_else(|_| EnvFilter::new("info"));
    tracing_subscriber::fmt()
        .json()
        .with_env_filter(filter)
        .with_target(false)
        .init();
}

async fn shutdown_signal() {
    let ctrl_c = async {
        let _ = tokio::signal::ctrl_c().await;
    };

    #[cfg(unix)]
    let terminate = async {
        if let Ok(mut sig) =
            tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate())
        {
            sig.recv().await;
        }
    };

    #[cfg(not(unix))]
    let terminate = std::future::pending::<()>();

    tokio::select! {
        _ = ctrl_c => {},
        _ = terminate => {},
    }
    tracing::info!("shutdown signal received");
}
