use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use uuid::Uuid;
use validator::Validate;

use crate::entities::tenant;
use crate::error::AppError;

pub mod double_option {
    use serde::{Deserialize, Deserializer};

    pub fn deserialize<'de, T, D>(deserializer: D) -> Result<Option<Option<T>>, D::Error>
    where
        T: Deserialize<'de>,
        D: Deserializer<'de>,
    {
        Deserialize::deserialize(deserializer).map(Some)
    }
}

const PROFILE_KEYS: &[&str] = &[
    "short_name",
    "tagline",
    "description",
    "address",
    "phone",
    "hours",
    "monogram",
    "highlights",
    "menu_lead",
    "prep_base_minutes",
    "prep_minutes_per_order",
    "delivery_enabled",
    "pickup_enabled",
    "delivery_fee_cents",
    "free_delivery_threshold_cents",
];

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize, Validate)]
pub struct StoreProfileSettings {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[validate(length(max = 60))]
    pub short_name: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[validate(length(max = 200))]
    pub tagline: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[validate(length(max = 2000))]
    pub description: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[validate(length(max = 300))]
    pub address: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[validate(length(max = 40))]
    pub phone: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[validate(length(max = 200))]
    pub hours: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[validate(length(max = 8))]
    pub monogram: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[validate(length(max = 10))]
    pub highlights: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[validate(length(max = 300))]
    pub menu_lead: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[validate(range(min = 1, max = 240))]
    pub prep_base_minutes: Option<i32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[validate(range(min = 0, max = 60))]
    pub prep_minutes_per_order: Option<i32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub delivery_enabled: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub pickup_enabled: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[validate(range(min = 0, max = 10_000_000))]
    pub delivery_fee_cents: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[validate(range(min = 0, max = 100_000_000))]
    pub free_delivery_threshold_cents: Option<i64>,
}

fn normalize_opt_str(s: Option<String>) -> Option<String> {
    s.map(|v| v.trim().to_string()).filter(|v| !v.is_empty())
}

impl StoreProfileSettings {
    pub fn from_json(value: &Value) -> Self {
        serde_json::from_value::<Self>(value.clone()).unwrap_or_default()
    }

    pub fn normalize_and_validate(&mut self) -> Result<(), AppError> {
        self.short_name = normalize_opt_str(self.short_name.take());
        self.tagline = normalize_opt_str(self.tagline.take());
        self.description = normalize_opt_str(self.description.take());
        self.address = normalize_opt_str(self.address.take());
        self.phone = normalize_opt_str(self.phone.take());
        self.hours = normalize_opt_str(self.hours.take());
        self.monogram = normalize_opt_str(self.monogram.take()).map(|m| m.to_uppercase());
        self.menu_lead = normalize_opt_str(self.menu_lead.take());

        if let Some(items) = self.highlights.take() {
            let cleaned: Vec<String> = items
                .into_iter()
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty())
                .collect();
            for item in &cleaned {
                if item.chars().count() > 80 {
                    return Err(AppError::validation_field(
                        "highlights",
                        "each highlight must be at most 80 characters",
                    ));
                }
            }
            self.highlights = if cleaned.is_empty() {
                None
            } else {
                Some(cleaned)
            };
        }

        self.validate()?;
        Ok(())
    }

    pub fn merge_into_json(&self, existing: Value) -> Result<Value, AppError> {
        let mut map = match existing {
            Value::Object(m) => m,
            _ => Map::new(),
        };
        for key in PROFILE_KEYS {
            map.remove(*key);
        }
        let serialized = serde_json::to_value(self).map_err(|_| AppError::Internal)?;
        if let Value::Object(profile_map) = serialized {
            for (k, v) in profile_map {
                map.insert(k, v);
            }
        }
        Ok(Value::Object(map))
    }
}

#[derive(Debug, Default, Deserialize)]
pub struct StoreProfileSettingsPatch {
    #[serde(default, with = "double_option")]
    pub short_name: Option<Option<String>>,
    #[serde(default, with = "double_option")]
    pub tagline: Option<Option<String>>,
    #[serde(default, with = "double_option")]
    pub description: Option<Option<String>>,
    #[serde(default, with = "double_option")]
    pub address: Option<Option<String>>,
    #[serde(default, with = "double_option")]
    pub phone: Option<Option<String>>,
    #[serde(default, with = "double_option")]
    pub hours: Option<Option<String>>,
    #[serde(default, with = "double_option")]
    pub monogram: Option<Option<String>>,
    #[serde(default, with = "double_option")]
    pub highlights: Option<Option<Vec<String>>>,
    #[serde(default, with = "double_option")]
    pub menu_lead: Option<Option<String>>,
    pub prep_base_minutes: Option<i32>,
    pub prep_minutes_per_order: Option<i32>,
    pub delivery_enabled: Option<bool>,
    pub pickup_enabled: Option<bool>,
    pub delivery_fee_cents: Option<i64>,
    #[serde(default, with = "double_option")]
    pub free_delivery_threshold_cents: Option<Option<i64>>,
}

#[derive(Debug, Deserialize, Validate)]
pub struct UpdateTenantRequest {
    #[validate(length(min = 2, max = 120))]
    pub name: Option<String>,
    pub business_type: Option<String>,
    pub is_listed: Option<bool>,
    pub is_open: Option<bool>,
    pub settings: Option<StoreProfileSettingsPatch>,
}

#[derive(Debug, Serialize)]
pub struct TenantDto {
    pub id: Uuid,
    pub slug: String,
    pub name: String,
    pub business_type: String,
    pub currency: String,
    pub is_listed: bool,
    pub is_open: bool,
    pub settings: StoreProfileSettings,
}

impl From<tenant::Model> for TenantDto {
    fn from(m: tenant::Model) -> Self {
        let settings = StoreProfileSettings::from_json(&m.settings);
        Self {
            id: m.id,
            slug: m.slug,
            name: m.name,
            business_type: m.business_type,
            currency: m.currency,
            is_listed: m.is_listed,
            is_open: m.is_open,
            settings,
        }
    }
}
