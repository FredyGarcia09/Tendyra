use sea_orm::DatabaseConnection;
use uuid::Uuid;

use crate::db::with_actor_txn;
use crate::error::AppError;

use super::dto::{CategoryDto, CreateCategoryRequest};
use super::repo;

pub fn is_valid_category_slug(slug: &str) -> bool {
    (1..=60).contains(&slug.len())
        && slug
            .bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
}

pub fn slugify_category_name(name: &str) -> String {
    let mut out = String::with_capacity(name.len().min(60));
    let mut prev_hyphen = true;
    for ch in name.chars() {
        let lower = ch.to_ascii_lowercase();
        if lower.is_ascii_lowercase() || lower.is_ascii_digit() {
            out.push(lower);
            prev_hyphen = false;
        } else if !prev_hyphen && !out.is_empty() {
            out.push('-');
            prev_hyphen = true;
        }
        if out.len() >= 60 {
            break;
        }
    }
    while out.ends_with('-') {
        out.pop();
    }
    if out.is_empty() {
        format!("cat-{}", &Uuid::now_v7().simple().to_string()[..6])
    } else {
        out
    }
}

pub async fn list(db: &DatabaseConnection, tenant_id: Uuid) -> Result<Vec<CategoryDto>, AppError> {
    let rows = repo::list_by_tenant(db, tenant_id).await?;
    Ok(rows.into_iter().map(CategoryDto::from).collect())
}

pub async fn create(
    db: &DatabaseConnection,
    tenant_id: Uuid,
    actor_user_id: Uuid,
    req: CreateCategoryRequest,
) -> Result<CategoryDto, AppError> {
    let name = req.name.trim().to_string();
    if name.is_empty() {
        return Err(AppError::validation_field("name", "name cannot be blank"));
    }

    let slug = match req.slug {
        Some(raw) => {
            let trimmed = raw.trim().to_ascii_lowercase();
            if !is_valid_category_slug(&trimmed) {
                return Err(AppError::validation_field(
                    "slug",
                    "slug must contain lowercase letters, digits, or hyphens (1..=60)",
                ));
            }
            trimmed
        }
        None => slugify_category_name(&name),
    };

    let position = req.position.unwrap_or(0);
    let is_active = req.is_active.unwrap_or(true);
    let id = Uuid::now_v7();

    let created = with_actor_txn(db, Some(actor_user_id), move |txn| {
        Box::pin(
            async move { repo::insert(txn, id, tenant_id, name, slug, position, is_active).await },
        )
    })
    .await?;

    Ok(CategoryDto::from(created))
}
