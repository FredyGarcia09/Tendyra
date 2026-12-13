use sea_orm::{ActiveModelTrait, DatabaseConnection, Set};
use uuid::Uuid;

use crate::db::with_actor_txn;
use crate::entities::category;
use crate::error::AppError;

use super::dto::{CategoryDto, CreateCategoryRequest, UpdateCategoryRequest};
use super::repo;

fn normalize_optional_description(desc: Option<String>) -> Result<Option<String>, AppError> {
    match desc {
        Some(raw) => {
            let trimmed = raw.trim().to_string();
            if trimmed.is_empty() {
                Ok(None)
            } else if trimmed.chars().count() > 500 {
                Err(AppError::validation_field(
                    "description",
                    "description must be at most 500 characters",
                ))
            } else {
                Ok(Some(trimmed))
            }
        }
        None => Ok(None),
    }
}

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

    let description = normalize_optional_description(req.description)?;
    let position = req.position.unwrap_or(0);
    let is_active = req.is_active.unwrap_or(true);
    let id = Uuid::now_v7();

    let created = with_actor_txn(db, Some(actor_user_id), move |txn| {
        Box::pin(async move {
            repo::insert(
                txn,
                repo::NewCategory {
                    id,
                    tenant_id,
                    name,
                    slug,
                    description,
                    position,
                    is_active,
                },
            )
            .await
        })
    })
    .await?;

    Ok(CategoryDto::from(created))
}

pub async fn update(
    db: &DatabaseConnection,
    tenant_id: Uuid,
    actor_user_id: Uuid,
    category_id: Uuid,
    req: UpdateCategoryRequest,
) -> Result<CategoryDto, AppError> {
    let normalized_name = match req.name {
        Some(raw) => {
            let trimmed = raw.trim().to_string();
            if trimmed.is_empty() {
                return Err(AppError::validation_field("name", "name cannot be blank"));
            }
            Some(trimmed)
        }
        None => None,
    };

    let normalized_slug = match req.slug {
        Some(raw) => {
            let trimmed = raw.trim().to_ascii_lowercase();
            if !is_valid_category_slug(&trimmed) {
                return Err(AppError::validation_field(
                    "slug",
                    "slug must contain lowercase letters, digits, or hyphens (1..=60)",
                ));
            }
            Some(trimmed)
        }
        None => None,
    };

    let normalized_description = match req.description {
        Some(inner) => Some(normalize_optional_description(inner)?),
        None => None,
    };

    let updated = with_actor_txn(db, Some(actor_user_id), move |txn| {
        Box::pin(async move {
            let existing = repo::find_by_id_and_tenant(txn, category_id, tenant_id)
                .await?
                .ok_or_else(|| AppError::NotFound("Category not found".to_string()))?;

            let mut am: category::ActiveModel = existing.into();

            if let Some(name) = normalized_name {
                am.name = Set(name);
            }
            if let Some(slug) = normalized_slug {
                am.slug = Set(slug);
            }
            if let Some(desc) = normalized_description {
                am.description = Set(desc);
            }
            if let Some(position) = req.position {
                am.position = Set(position);
            }
            if let Some(is_active) = req.is_active {
                am.is_active = Set(is_active);
            }

            Ok(am.update(txn).await?)
        })
    })
    .await?;

    Ok(CategoryDto::from(updated))
}

pub async fn delete(
    db: &DatabaseConnection,
    tenant_id: Uuid,
    actor_user_id: Uuid,
    category_id: Uuid,
) -> Result<(), AppError> {
    let rows = with_actor_txn(db, Some(actor_user_id), move |txn| {
        Box::pin(async move { repo::delete_by_id_and_tenant(txn, category_id, tenant_id).await })
    })
    .await?;

    if rows == 0 {
        return Err(AppError::NotFound("Category not found".to_string()));
    }
    Ok(())
}
