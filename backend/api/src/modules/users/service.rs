use chrono::Utc;
use sea_orm::{ActiveModelTrait, DatabaseConnection, Set};
use uuid::Uuid;

use crate::db::with_actor_txn;
use crate::entities::user;
use crate::error::AppError;
use crate::security::jwt::Role;
use crate::security::password::hash_password;

use super::dto::{CreateStaffUserRequest, StaffUserDto, UpdateStaffUserRequest};
use super::repo;

fn parse_staff_role(raw: &str) -> Result<Role, AppError> {
    match raw.trim().to_ascii_lowercase().as_str() {
        "owner" => Ok(Role::Owner),
        "admin" => Ok(Role::Admin),
        "manager" => Ok(Role::Manager),
        "cashier" => Ok(Role::Cashier),
        _ => Err(AppError::validation_field(
            "role",
            "role must be one of: admin, manager, cashier",
        )),
    }
}

pub fn authorize_user_create(actor_role: Role, target_role: Role) -> Result<(), AppError> {
    if !matches!(actor_role, Role::Owner | Role::Admin) {
        return Err(AppError::Forbidden(
            "You do not have permission to create users".to_string(),
        ));
    }
    if target_role == Role::Owner {
        return Err(AppError::Forbidden(
            "Cannot create another owner account".to_string(),
        ));
    }
    if target_role == Role::Admin && actor_role != Role::Owner {
        return Err(AppError::Forbidden(
            "Only owner can create admin users".to_string(),
        ));
    }
    Ok(())
}

pub fn authorize_user_update(
    actor_id: Uuid,
    actor_role: Role,
    target_id: Uuid,
    target_current_role: Role,
    requested_role: Option<Role>,
    requested_is_active: Option<bool>,
) -> Result<(), AppError> {
    if !matches!(actor_role, Role::Owner | Role::Admin) {
        return Err(AppError::Forbidden(
            "You do not have permission to update users".to_string(),
        ));
    }

    if actor_role == Role::Admin && target_current_role == Role::Owner {
        return Err(AppError::Forbidden(
            "Admin cannot modify an owner account".to_string(),
        ));
    }

    if actor_id == target_id {
        if requested_is_active == Some(false) {
            return Err(AppError::Forbidden(
                "Cannot deactivate your own account".to_string(),
            ));
        }
        if let Some(new_role) = requested_role {
            if new_role != target_current_role {
                return Err(AppError::Forbidden(
                    "Cannot change your own role".to_string(),
                ));
            }
        }
    }

    if let Some(new_role) = requested_role {
        if new_role != target_current_role {
            if new_role == Role::Owner || target_current_role == Role::Owner {
                return Err(AppError::Forbidden(
                    "Cannot assign or revoke owner role".to_string(),
                ));
            }
            if new_role == Role::Admin && actor_role != Role::Owner {
                return Err(AppError::Forbidden(
                    "Only owner can promote a user to admin".to_string(),
                ));
            }
        }
    }

    Ok(())
}

pub fn should_revoke_refresh_tokens(
    requested_is_active: Option<bool>,
    password_changed: bool,
) -> bool {
    requested_is_active == Some(false) || password_changed
}

pub async fn list(db: &DatabaseConnection, tenant_id: Uuid) -> Result<Vec<StaffUserDto>, AppError> {
    let rows = repo::list_by_tenant(db, tenant_id).await?;
    Ok(rows.into_iter().map(StaffUserDto::from).collect())
}

pub async fn create(
    db: &DatabaseConnection,
    tenant_id: Uuid,
    actor_user_id: Uuid,
    actor_role: Role,
    req: CreateStaffUserRequest,
) -> Result<StaffUserDto, AppError> {
    let target_role = parse_staff_role(&req.role)?;
    authorize_user_create(actor_role, target_role)?;

    let full_name = req.full_name.trim().to_string();
    if full_name.chars().count() < 2 {
        return Err(AppError::validation_field(
            "full_name",
            "full_name must be at least 2 characters",
        ));
    }

    let email = req.email.trim().to_ascii_lowercase();
    let password_hash = hash_password(&req.password)?;
    let user_id = Uuid::now_v7();
    let is_active = req.is_active.unwrap_or(true);

    let created = with_actor_txn(db, Some(actor_user_id), move |txn| {
        Box::pin(async move {
            repo::insert_user(
                txn,
                repo::NewStaffUser {
                    id: user_id,
                    tenant_id,
                    email,
                    password_hash,
                    full_name,
                    role: target_role.as_str().to_string(),
                    is_active,
                },
            )
            .await
        })
    })
    .await?;

    Ok(StaffUserDto::from(created))
}

pub async fn update(
    db: &DatabaseConnection,
    tenant_id: Uuid,
    actor_user_id: Uuid,
    actor_role: Role,
    target_user_id: Uuid,
    req: UpdateStaffUserRequest,
) -> Result<StaffUserDto, AppError> {
    let requested_role = req.role.as_deref().map(parse_staff_role).transpose()?;

    let normalized_name = match req.full_name {
        Some(raw) => {
            let trimmed = raw.trim().to_string();
            if trimmed.chars().count() < 2 {
                return Err(AppError::validation_field(
                    "full_name",
                    "full_name must be at least 2 characters",
                ));
            }
            Some(trimmed)
        }
        None => None,
    };

    let new_password_hash = req.password.as_deref().map(hash_password).transpose()?;

    let updated = with_actor_txn(db, Some(actor_user_id), move |txn| {
        Box::pin(async move {
            let existing = repo::find_by_id_and_tenant(txn, target_user_id, tenant_id)
                .await?
                .ok_or_else(|| AppError::NotFound("User not found".to_string()))?;

            let current_role = Role::parse(&existing.role)?;
            authorize_user_update(
                actor_user_id,
                actor_role,
                existing.id,
                current_role,
                requested_role,
                req.is_active,
            )?;

            let mut am: user::ActiveModel = existing.into();

            if let Some(name) = normalized_name {
                am.full_name = Set(name);
            }
            if let Some(role) = requested_role {
                am.role = Set(role.as_str().to_string());
            }
            if let Some(is_active) = req.is_active {
                am.is_active = Set(is_active);
            }
            let password_changed = new_password_hash.is_some();
            if let Some(hash) = new_password_hash {
                am.password_hash = Set(hash);
            }

            let saved = am.update(txn).await?;

            if should_revoke_refresh_tokens(req.is_active, password_changed) {
                repo::revoke_all_refresh_tokens_for_user(txn, target_user_id, Utc::now()).await?;
            }

            Ok(saved)
        })
    })
    .await?;

    Ok(StaffUserDto::from(updated))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn create_role_rules() {
        assert!(authorize_user_create(Role::Owner, Role::Admin).is_ok());
        assert!(authorize_user_create(Role::Owner, Role::Manager).is_ok());
        assert!(authorize_user_create(Role::Owner, Role::Cashier).is_ok());
        assert!(authorize_user_create(Role::Owner, Role::Owner).is_err());

        assert!(authorize_user_create(Role::Admin, Role::Manager).is_ok());
        assert!(authorize_user_create(Role::Admin, Role::Cashier).is_ok());
        assert!(authorize_user_create(Role::Admin, Role::Admin).is_err());
        assert!(authorize_user_create(Role::Admin, Role::Owner).is_err());

        assert!(authorize_user_create(Role::Manager, Role::Cashier).is_err());
        assert!(authorize_user_create(Role::Cashier, Role::Cashier).is_err());
    }

    #[test]
    fn update_role_and_self_rules() {
        let actor_id = Uuid::now_v7();
        let other_id = Uuid::now_v7();

        // Self-deactivation and self-role-change are forbidden
        assert!(authorize_user_update(
            actor_id,
            Role::Owner,
            actor_id,
            Role::Owner,
            None,
            Some(false)
        )
        .is_err());
        assert!(authorize_user_update(
            actor_id,
            Role::Admin,
            actor_id,
            Role::Admin,
            Some(Role::Manager),
            None
        )
        .is_err());
        // Updating own name/password while keeping role/active is allowed
        assert!(authorize_user_update(
            actor_id,
            Role::Owner,
            actor_id,
            Role::Owner,
            Some(Role::Owner),
            Some(true)
        )
        .is_ok());

        // Admin cannot modify owner or promote to admin
        assert!(authorize_user_update(
            actor_id,
            Role::Admin,
            other_id,
            Role::Owner,
            None,
            Some(false)
        )
        .is_err());
        assert!(authorize_user_update(
            actor_id,
            Role::Admin,
            other_id,
            Role::Manager,
            Some(Role::Admin),
            None
        )
        .is_err());

        // Owner can promote manager to admin and deactivate cashier
        assert!(authorize_user_update(
            actor_id,
            Role::Owner,
            other_id,
            Role::Manager,
            Some(Role::Admin),
            None
        )
        .is_ok());
        assert!(authorize_user_update(
            actor_id,
            Role::Owner,
            other_id,
            Role::Cashier,
            None,
            Some(false)
        )
        .is_ok());

        // Nobody can assign owner role
        assert!(authorize_user_update(
            actor_id,
            Role::Owner,
            other_id,
            Role::Admin,
            Some(Role::Owner),
            None
        )
        .is_err());

        assert!(should_revoke_refresh_tokens(Some(false), false));
        assert!(should_revoke_refresh_tokens(None, true));
        assert!(should_revoke_refresh_tokens(Some(true), true));
        assert!(!should_revoke_refresh_tokens(Some(true), false));
        assert!(!should_revoke_refresh_tokens(None, false));
    }
}
