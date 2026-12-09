use std::sync::Arc;

use sea_orm::DatabaseConnection;

use crate::config::Config;
use crate::modules::ai::provider::{build_provider, LlmProvider};

#[derive(Clone)]
pub struct AppState {
    pub db: DatabaseConnection,
    pub config: Arc<Config>,
    pub ai_provider: Arc<dyn LlmProvider>,
}

impl AppState {
    pub fn new(db: DatabaseConnection, config: Config) -> Self {
        let ai_provider = build_provider(&config);
        Self {
            db,
            config: Arc::new(config),
            ai_provider,
        }
    }
}
