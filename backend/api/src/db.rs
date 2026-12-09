use std::future::Future;
use std::pin::Pin;
use std::time::Duration;

use sea_orm::{
    ConnectOptions, ConnectionTrait, Database, DatabaseBackend, DatabaseConnection,
    DatabaseTransaction, DbErr, Statement, TransactionTrait,
};
use uuid::Uuid;

use crate::config::Config;
use crate::error::AppError;

pub async fn connect_and_migrate(config: &Config) -> Result<DatabaseConnection, DbErr> {
    let mut opts = ConnectOptions::new(config.database_url.clone());
    opts.max_connections(20)
        .min_connections(2)
        .connect_timeout(Duration::from_secs(10))
        .acquire_timeout(Duration::from_secs(10))
        .idle_timeout(Duration::from_secs(300))
        .sqlx_logging(false);

    let db = Database::connect(opts).await?;

    if config.run_migrations {
        run_migrations(&db).await?;
    }

    Ok(db)
}

#[cfg(feature = "run-migrations")]
async fn run_migrations(db: &DatabaseConnection) -> Result<(), DbErr> {
    use sea_orm_migration::MigratorTrait;
    tracing::info!("running database migrations");
    migration::Migrator::up(db, None).await?;
    Ok(())
}

#[cfg(not(feature = "run-migrations"))]
async fn run_migrations(_db: &DatabaseConnection) -> Result<(), DbErr> {
    tracing::warn!("RUN_MIGRATIONS=true but run-migrations feature is disabled");
    Ok(())
}

pub async fn with_actor_txn<F, T>(
    db: &DatabaseConnection,
    actor_user_id: Option<Uuid>,
    f: F,
) -> Result<T, AppError>
where
    F: for<'c> FnOnce(
            &'c DatabaseTransaction,
        ) -> Pin<Box<dyn Future<Output = Result<T, AppError>> + Send + 'c>>
        + Send,
    T: Send,
{
    let txn = db.begin().await?;
    let actor = actor_user_id.map(|id| id.to_string()).unwrap_or_default();
    txn.execute(Statement::from_sql_and_values(
        DatabaseBackend::Postgres,
        "SELECT set_config('app.user_id', $1, true)",
        [actor.into()],
    ))
    .await?;

    match f(&txn).await {
        Ok(val) => {
            txn.commit().await?;
            Ok(val)
        }
        Err(err) => {
            if let Err(rb_err) = txn.rollback().await {
                tracing::error!(error = ?rb_err, "failed to rollback transaction");
            }
            Err(err)
        }
    }
}
