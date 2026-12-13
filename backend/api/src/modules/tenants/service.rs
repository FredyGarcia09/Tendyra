use sea_orm::{ActiveModelTrait, DatabaseConnection, Set};
use uuid::Uuid;

use crate::db::with_actor_txn;
use crate::entities::tenant;
use crate::error::AppError;
use crate::modules::auth::service::VALID_BUSINESS_TYPES;

use super::dto::{StoreProfileSettings, StoreProfileSettingsPatch, TenantDto, UpdateTenantRequest};
use super::repo;

pub fn apply_settings_patch(
    mut current: StoreProfileSettings,
    patch: StoreProfileSettingsPatch,
) -> Result<StoreProfileSettings, AppError> {
    if let Some(v) = patch.short_name {
        current.short_name = v;
    }
    if let Some(v) = patch.tagline {
        current.tagline = v;
    }
    if let Some(v) = patch.description {
        current.description = v;
    }
    if let Some(v) = patch.address {
        current.address = v;
    }
    if let Some(v) = patch.phone {
        current.phone = v;
    }
    if let Some(v) = patch.hours {
        current.hours = v;
    }
    if let Some(v) = patch.monogram {
        current.monogram = v;
    }
    if let Some(v) = patch.highlights {
        current.highlights = v;
    }
    if let Some(v) = patch.menu_lead {
        current.menu_lead = v;
    }
    if let Some(v) = patch.prep_base_minutes {
        current.prep_base_minutes = Some(v);
    }
    if let Some(v) = patch.prep_minutes_per_order {
        current.prep_minutes_per_order = Some(v);
    }
    if let Some(v) = patch.delivery_enabled {
        current.delivery_enabled = Some(v);
    }
    if let Some(v) = patch.pickup_enabled {
        current.pickup_enabled = Some(v);
    }
    if let Some(v) = patch.delivery_fee_cents {
        current.delivery_fee_cents = Some(v);
    }
    if let Some(v) = patch.free_delivery_threshold_cents {
        current.free_delivery_threshold_cents = v;
    }

    current.normalize_and_validate()?;
    Ok(current)
}

pub async fn get(db: &DatabaseConnection, tenant_id: Uuid) -> Result<TenantDto, AppError> {
    let model = repo::find_by_id(db, tenant_id)
        .await?
        .ok_or_else(|| AppError::NotFound("Tenant not found".to_string()))?;
    Ok(TenantDto::from(model))
}

pub async fn update(
    db: &DatabaseConnection,
    tenant_id: Uuid,
    actor_user_id: Uuid,
    req: UpdateTenantRequest,
) -> Result<TenantDto, AppError> {
    let normalized_name = match req.name {
        Some(raw) => {
            let trimmed = raw.trim().to_string();
            if trimmed.chars().count() < 2 {
                return Err(AppError::validation_field(
                    "name",
                    "name must be at least 2 characters",
                ));
            }
            Some(trimmed)
        }
        None => None,
    };

    let normalized_btype = match req.business_type {
        Some(raw) => {
            let lower = raw.trim().to_ascii_lowercase();
            if !VALID_BUSINESS_TYPES.contains(&lower.as_str()) {
                return Err(AppError::validation_field(
                    "business_type",
                    "business_type must be one of: food, retail, apparel, services, other",
                ));
            }
            Some(lower)
        }
        None => None,
    };

    let updated = with_actor_txn(db, Some(actor_user_id), move |txn| {
        Box::pin(async move {
            let existing = repo::find_by_id(txn, tenant_id)
                .await?
                .ok_or_else(|| AppError::NotFound("Tenant not found".to_string()))?;

            let existing_settings_json = existing.settings.clone();
            let mut am: tenant::ActiveModel = existing.into();

            if let Some(name) = normalized_name {
                am.name = Set(name);
            }
            if let Some(bt) = normalized_btype {
                am.business_type = Set(bt);
            }
            if let Some(is_listed) = req.is_listed {
                am.is_listed = Set(is_listed);
            }
            if let Some(is_open) = req.is_open {
                am.is_open = Set(is_open);
            }
            if let Some(patch) = req.settings {
                let current_profile = StoreProfileSettings::from_json(&existing_settings_json);
                let next_profile = apply_settings_patch(current_profile, patch)?;
                let next_json = next_profile.merge_into_json(existing_settings_json)?;
                am.settings = Set(next_json);
            }

            Ok(am.update(txn).await?)
        })
    })
    .await?;

    Ok(TenantDto::from(updated))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn store_profile_settings_validation_and_patch() {
        let current = StoreProfileSettings::from_json(&json!({
            "tagline": "Original",
            "delivery_fee_cents": 2500,
            "free_delivery_threshold_cents": 20000,
            "whatsapp_phone_number_id": "keep-me"
        }));

        let patch: StoreProfileSettingsPatch = serde_json::from_value(json!({
            "tagline": "  Nuevo lema  ",
            "monogram": "er",
            "highlights": ["  Trompo ", "", "Envío local"],
            "prep_base_minutes": 12,
            "free_delivery_threshold_cents": null
        }))
        .unwrap();

        let next = apply_settings_patch(current, patch).unwrap();
        assert_eq!(next.tagline.as_deref(), Some("Nuevo lema"));
        assert_eq!(next.monogram.as_deref(), Some("ER"));
        assert_eq!(
            next.highlights,
            Some(vec!["Trompo".to_string(), "Envío local".to_string()])
        );
        assert_eq!(next.prep_base_minutes, Some(12));
        assert_eq!(next.delivery_fee_cents, Some(2500));
        assert_eq!(next.free_delivery_threshold_cents, None);

        let merged = next
            .merge_into_json(json!({"whatsapp_phone_number_id": "keep-me", "free_delivery_threshold_cents": 20000}))
            .unwrap();
        assert_eq!(merged["whatsapp_phone_number_id"], "keep-me");
        assert!(merged.get("free_delivery_threshold_cents").is_none());
    }

    #[test]
    fn store_profile_settings_rejects_invalid_ranges_and_lengths() {
        let mut invalid_prep = StoreProfileSettings {
            prep_base_minutes: Some(0),
            ..Default::default()
        };
        assert!(invalid_prep.normalize_and_validate().is_err());

        let mut invalid_fee = StoreProfileSettings {
            delivery_fee_cents: Some(-100),
            ..Default::default()
        };
        assert!(invalid_fee.normalize_and_validate().is_err());

        let mut too_many_highlights = StoreProfileSettings {
            highlights: Some((0..11).map(|i| format!("H{i}")).collect()),
            ..Default::default()
        };
        assert!(too_many_highlights.normalize_and_validate().is_err());
    }
}
