use migration::Migrator;
use sea_orm_migration::prelude::*;
use sea_orm_migration::sea_orm::Database;

#[tokio::main]
async fn main() {
    let cmd = std::env::args().nth(1).unwrap_or_default();
    let Ok(url) = std::env::var("DATABASE_URL") else {
        eprintln!("DATABASE_URL is not set");
        std::process::exit(2);
    };
    let db = match Database::connect(&url).await {
        Ok(db) => db,
        Err(_) => {
            eprintln!("could not connect to the database");
            std::process::exit(1);
        }
    };
    let result = match cmd.as_str() {
        "up" => Migrator::up(&db, None).await,
        "down" => Migrator::down(&db, None).await,
        "status" => Migrator::status(&db).await,
        _ => {
            eprintln!("usage: migration <up|down|status>  (down reverts all)");
            std::process::exit(2);
        }
    };
    if let Err(e) = result {
        eprintln!("migration failed: {e}");
        std::process::exit(1);
    }
}
