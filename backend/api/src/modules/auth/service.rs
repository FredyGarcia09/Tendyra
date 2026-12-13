use std::net::IpAddr;

use chrono::{Duration, Utc};
use sea_orm::entity::prelude::IpNetwork;
use sea_orm::{DatabaseConnection, EntityTrait};
use uuid::Uuid;

use crate::config::Config;
use crate::db::with_actor_txn;
use crate::entities::{tenant, user};
use crate::error::AppError;
use crate::modules::tenants::dto::StoreProfileSettings;
use crate::security::jwt::{encode_access_token, Role};
use crate::security::password::{dummy_verify, hash_password, verify_password};
use crate::security::tokens::{generate_opaque_token, hash_refresh_token, REFRESH_TOKEN_TTL_DAYS};

use super::dto::{LoginRequest, RegisterRequest, TenantDto, UserResponse};
use super::repo;

pub struct SessionTokens {
    pub access_jwt: String,
    pub refresh_token: String,
    pub csrf_token: String,
}

pub struct RequestMeta {
    pub user_agent: Option<String>,
    pub ip: Option<IpNetwork>,
}

impl RequestMeta {
    pub fn new(user_agent: Option<String>, ip: Option<IpAddr>) -> Self {
        let sanitized_ua = user_agent
            .map(|ua| ua.chars().take(512).collect::<String>())
            .filter(|s| !s.is_empty());
        Self {
            user_agent: sanitized_ua,
            ip: ip.map(IpNetwork::from),
        }
    }
}

pub const VALID_BUSINESS_TYPES: &[&str] = &["food", "retail", "apparel", "services", "other"];

pub fn is_valid_slug(slug: &str) -> bool {
    (3..=40).contains(&slug.len())
        && slug
            .bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
}

pub fn slugify_tenant_name(name: &str) -> String {
    let mut out = String::with_capacity(name.len().min(40));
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
        if out.len() >= 40 {
            break;
        }
    }
    while out.ends_with('-') {
        out.pop();
    }
    if out.len() < 3 {
        let suffix = &Uuid::now_v7().simple().to_string()[..6];
        if out.is_empty() {
            format!("store-{suffix}")
        } else {
            format!("{out}-{suffix}")
        }
    } else {
        out
    }
}

fn to_user_response(u: user::Model, t: tenant::Model) -> UserResponse {
    UserResponse {
        id: u.id,
        tenant_id: u.tenant_id,
        email: u.email,
        full_name: u.full_name,
        role: u.role,
        is_active: u.is_active,
        tenant: TenantDto::from(t),
    }
}

fn build_tokens(
    user_id: Uuid,
    tenant_id: Uuid,
    role: Role,
    config: &Config,
) -> Result<(SessionTokens, Vec<u8>), AppError> {
    let access_jwt = encode_access_token(user_id, tenant_id, role, &config.jwt_secret)?;
    let refresh_token = generate_opaque_token();
    let refresh_hash = hash_refresh_token(&refresh_token);
    let csrf_token = generate_opaque_token();
    Ok((
        SessionTokens {
            access_jwt,
            refresh_token,
            csrf_token,
        },
        refresh_hash,
    ))
}

pub async fn register(
    db: &DatabaseConnection,
    config: &Config,
    req: RegisterRequest,
    meta: RequestMeta,
) -> Result<(UserResponse, SessionTokens), AppError> {
    let business_type = req.business_type.trim().to_ascii_lowercase();
    if !VALID_BUSINESS_TYPES.contains(&business_type.as_str()) {
        return Err(AppError::validation_field(
            "business_type",
            "business_type must be one of: food, retail, apparel, services, other",
        ));
    }

    let slug = match req.slug {
        Some(raw) => {
            let trimmed = raw.trim().to_ascii_lowercase();
            if !is_valid_slug(&trimmed) {
                return Err(AppError::validation_field(
                    "slug",
                    "slug must match ^[a-z0-9-]{3,40}$",
                ));
            }
            trimmed
        }
        None => slugify_tenant_name(&req.tenant_name),
    };

    let email = req.email.trim().to_ascii_lowercase();
    let password_hash = hash_password(&req.password)?;
    let tenant_id = Uuid::now_v7();
    let user_id = Uuid::now_v7();
    let family_id = Uuid::now_v7();
    let rt_id = Uuid::now_v7();
    let now = Utc::now();
    let expires_at = now + Duration::days(REFRESH_TOKEN_TTL_DAYS);

    let (tokens, rt_hash) = build_tokens(user_id, tenant_id, Role::Owner, config)?;
    let tenant_name = req.tenant_name.trim().to_string();
    let full_name = req.full_name.trim().to_string();

    let mut initial_profile = StoreProfileSettings {
        tagline: req.tagline,
        address: req.address,
        phone: req.phone,
        hours: req.hours,
        ..Default::default()
    };
    initial_profile.normalize_and_validate()?;
    let initial_settings =
        serde_json::to_value(&initial_profile).map_err(|_| AppError::Internal)?;

    let (created_user, created_tenant) = with_actor_txn(db, Some(user_id), move |txn| {
        Box::pin(async move {
            let t = repo::insert_tenant(
                txn,
                repo::NewTenant {
                    id: tenant_id,
                    slug,
                    name: tenant_name,
                    business_type,
                    settings: initial_settings,
                },
            )
            .await?;

            let u = repo::insert_user(
                txn,
                repo::NewUser {
                    id: user_id,
                    tenant_id,
                    email,
                    password_hash,
                    full_name,
                    role: Role::Owner.as_str().to_string(),
                },
            )
            .await?;

            repo::insert_refresh_token(
                txn,
                repo::NewRefreshToken {
                    id: rt_id,
                    user_id,
                    family_id,
                    token_hash: rt_hash,
                    expires_at,
                    user_agent: meta.user_agent,
                    ip: meta.ip,
                },
            )
            .await?;

            Ok((u, t))
        })
    })
    .await?;

    Ok((to_user_response(created_user, created_tenant), tokens))
}

pub async fn login(
    db: &DatabaseConnection,
    config: &Config,
    req: LoginRequest,
    meta: RequestMeta,
) -> Result<(UserResponse, SessionTokens), AppError> {
    let email = req.email.trim().to_ascii_lowercase();
    let found = repo::find_user_with_tenant_by_email(db, &email).await?;

    let (u, t) = match found {
        Some((u, t)) => {
            if !verify_password(&req.password, &u.password_hash) || !u.is_active {
                return Err(AppError::Unauthorized("Invalid credentials".to_string()));
            }
            (u, t)
        }
        None => {
            dummy_verify(&req.password);
            return Err(AppError::Unauthorized("Invalid credentials".to_string()));
        }
    };

    let role = Role::parse(&u.role)?;
    let (tokens, rt_hash) = build_tokens(u.id, u.tenant_id, role, config)?;
    let now = Utc::now();
    let expires_at = now + Duration::days(REFRESH_TOKEN_TTL_DAYS);
    let user_id = u.id;
    let family_id = Uuid::now_v7();
    let rt_id = Uuid::now_v7();

    with_actor_txn(db, Some(user_id), move |txn| {
        Box::pin(async move {
            repo::touch_last_login(txn, user_id, now).await?;
            repo::insert_refresh_token(
                txn,
                repo::NewRefreshToken {
                    id: rt_id,
                    user_id,
                    family_id,
                    token_hash: rt_hash,
                    expires_at,
                    user_agent: meta.user_agent,
                    ip: meta.ip,
                },
            )
            .await?;
            Ok(())
        })
    })
    .await?;

    Ok((to_user_response(u, t), tokens))
}

pub async fn refresh(
    db: &DatabaseConnection,
    config: &Config,
    raw_refresh_token: &str,
    meta: RequestMeta,
) -> Result<SessionTokens, AppError> {
    let token_hash = hash_refresh_token(raw_refresh_token);
    let stored = repo::find_refresh_token_by_hash(db, &token_hash)
        .await?
        .ok_or_else(|| AppError::Unauthorized("Invalid refresh token".to_string()))?;

    let now = Utc::now();

    // Reuse detection: any already-revoked or already-replaced token invalidates the whole family.
    if stored.revoked_at.is_some() || stored.replaced_by.is_some() {
        tracing::warn!(family_id = %stored.family_id, "refresh token reuse detected; revoking family");
        repo::revoke_refresh_family(db, stored.family_id, now).await?;
        return Err(AppError::Unauthorized(
            "Refresh token reuse detected".to_string(),
        ));
    }

    if stored.expires_at <= now {
        return Err(AppError::Unauthorized("Refresh token expired".to_string()));
    }

    // Look up user & tenant (must still be active)
    let user_row = user::Entity::find_by_id(stored.user_id)
        .one(db)
        .await?
        .filter(|u| u.is_active);
    let Some(u) = user_row else {
        repo::revoke_refresh_family(db, stored.family_id, now).await?;
        return Err(AppError::Unauthorized("Account inactive".to_string()));
    };

    let role = Role::parse(&u.role)?;
    let (tokens, new_hash) = build_tokens(u.id, u.tenant_id, role, config)?;
    let new_id = Uuid::now_v7();
    let expires_at = now + Duration::days(REFRESH_TOKEN_TTL_DAYS);
    let old_id = stored.id;
    let family_id = stored.family_id;
    let user_id = u.id;

    let rotated = with_actor_txn(db, Some(user_id), move |txn| {
        Box::pin(async move {
            let affected = repo::mark_refresh_token_replaced(txn, old_id, new_id, now).await?;
            if affected == 0 {
                return Ok(false);
            }
            repo::insert_refresh_token(
                txn,
                repo::NewRefreshToken {
                    id: new_id,
                    user_id,
                    family_id,
                    token_hash: new_hash,
                    expires_at,
                    user_agent: meta.user_agent,
                    ip: meta.ip,
                },
            )
            .await?;
            Ok(true)
        })
    })
    .await?;

    if !rotated {
        // Concurrent rotation race -> treat as reuse and revoke entire family outside txn.
        repo::revoke_refresh_family(db, family_id, now).await?;
        return Err(AppError::Unauthorized(
            "Refresh token reuse detected".to_string(),
        ));
    }

    Ok(tokens)
}

pub async fn logout(
    db: &DatabaseConnection,
    raw_refresh_token: Option<&str>,
) -> Result<(), AppError> {
    if let Some(raw) = raw_refresh_token.filter(|s| !s.is_empty()) {
        let hash = hash_refresh_token(raw);
        repo::revoke_refresh_token_by_hash(db, &hash, Utc::now()).await?;
    }
    Ok(())
}

pub async fn me(
    db: &DatabaseConnection,
    user_id: Uuid,
    tenant_id: Uuid,
) -> Result<UserResponse, AppError> {
    let (u, t) = repo::find_active_user_with_tenant_by_id(db, user_id, tenant_id)
        .await?
        .ok_or_else(|| AppError::Unauthorized("Session invalid".to_string()))?;
    Ok(to_user_response(u, t))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn slugifies_and_validates_tenant_slug() {
        assert_eq!(slugify_tenant_name("Tacos El Rojo!"), "tacos-el-rojo");
        assert!(is_valid_slug("demo"));
        assert!(!is_valid_slug("ab"));
        assert!(!is_valid_slug("Bad_Slug"));
        assert!(is_valid_slug(&slugify_tenant_name("A")));
    }
}
