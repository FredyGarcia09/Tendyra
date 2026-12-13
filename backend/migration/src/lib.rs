//! SQL-first migrations: each step embeds `sql/NNNN_name.sql` (up) and `.down.sql` (down).
use sea_orm_migration::prelude::*;

struct SqlMigration {
    name: &'static str,
    up: &'static str,
    down: &'static str,
}

impl MigrationName for SqlMigration {
    fn name(&self) -> &str {
        self.name
    }
}

#[async_trait::async_trait]
impl MigrationTrait for SqlMigration {
    async fn up(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager.get_connection().execute_unprepared(self.up).await?;
        Ok(())
    }

    async fn down(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .get_connection()
            .execute_unprepared(self.down)
            .await?;
        Ok(())
    }
}

macro_rules! sql_migration {
    ($name:literal) => {
        Box::new(SqlMigration {
            name: concat!("m", $name),
            up: include_str!(concat!("../sql/", $name, ".sql")),
            down: include_str!(concat!("../sql/", $name, ".down.sql")),
        }) as Box<dyn MigrationTrait>
    };
}

pub struct Migrator;

impl MigratorTrait for Migrator {
    fn migrations() -> Vec<Box<dyn MigrationTrait>> {
        vec![
            sql_migration!("0001_extensions"),
            sql_migration!("0002_core_tables"),
            sql_migration!("0003_triggers_audit"),
            sql_migration!("0004_indexes"),
            sql_migration!("0005_order_functions"),
            sql_migration!("0006_orders_pagination_indexes"),
            sql_migration!("0007_sprint2_storefront_and_orders"),
        ]
    }
}
