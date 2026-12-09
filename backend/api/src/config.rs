use std::fmt;
use std::net::SocketAddr;

#[derive(Clone)]
pub struct Config {
    pub database_url: String,
    pub bind_addr: SocketAddr,
    pub jwt_secret: String,
    pub cookie_secure: bool,
    pub allowed_origins: Vec<String>,
    pub run_migrations: bool,
    pub ai_base_url: Option<String>,
    pub ai_api_key: Option<String>,
    pub ai_model: Option<String>,
    pub whatsapp_verify_token: Option<String>,
    pub whatsapp_app_secret: Option<String>,
    pub seed_owner_password: Option<String>,
    pub rust_log: String,
}

impl fmt::Debug for Config {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("Config")
            .field("database_url", &"[REDACTED]")
            .field("bind_addr", &self.bind_addr)
            .field("jwt_secret", &"[REDACTED]")
            .field("cookie_secure", &self.cookie_secure)
            .field("allowed_origins", &self.allowed_origins)
            .field("run_migrations", &self.run_migrations)
            .field("ai_base_url", &self.ai_base_url)
            .field(
                "ai_api_key",
                &self.ai_api_key.as_ref().map(|_| "[REDACTED]"),
            )
            .field("ai_model", &self.ai_model)
            .field(
                "whatsapp_verify_token",
                &self.whatsapp_verify_token.as_ref().map(|_| "[REDACTED]"),
            )
            .field(
                "whatsapp_app_secret",
                &self.whatsapp_app_secret.as_ref().map(|_| "[REDACTED]"),
            )
            .field(
                "seed_owner_password",
                &self.seed_owner_password.as_ref().map(|_| "[REDACTED]"),
            )
            .field("rust_log", &self.rust_log)
            .finish()
    }
}

#[derive(Debug, thiserror::Error)]
pub enum ConfigError {
    #[error("missing required environment variable: {0}")]
    Missing(&'static str),
    #[error("JWT_SECRET must be at least 32 bytes")]
    WeakJwtSecret,
    #[error("invalid {0} value")]
    Invalid(&'static str),
}

impl Config {
    pub fn from_env() -> Result<Self, ConfigError> {
        Self::from_lookup(|key| std::env::var(key).ok())
    }

    pub fn from_lookup<F>(lookup: F) -> Result<Self, ConfigError>
    where
        F: Fn(&str) -> Option<String>,
    {
        let database_url = required_non_empty(&lookup, "DATABASE_URL")?;

        let bind_raw =
            optional_non_empty(&lookup, "BIND_ADDR").unwrap_or_else(|| "0.0.0.0:8080".to_string());
        let bind_addr: SocketAddr = bind_raw
            .parse()
            .map_err(|_| ConfigError::Invalid("BIND_ADDR"))?;

        let jwt_secret = required_non_empty(&lookup, "JWT_SECRET")?;
        if jwt_secret.len() < 32 {
            return Err(ConfigError::WeakJwtSecret);
        }

        let cookie_secure = parse_bool(&lookup, "COOKIE_SECURE", false)?;
        let run_migrations = parse_bool(&lookup, "RUN_MIGRATIONS", false)?;

        let allowed_origins = optional_non_empty(&lookup, "ALLOWED_ORIGINS")
            .unwrap_or_else(|| "http://localhost:5174".to_string())
            .split(',')
            .map(|s| s.trim().trim_end_matches('/').to_string())
            .filter(|s| !s.is_empty())
            .collect();

        let rust_log = optional_non_empty(&lookup, "RUST_LOG")
            .unwrap_or_else(|| "info,tower_http=info".to_string());

        Ok(Self {
            database_url,
            bind_addr,
            jwt_secret,
            cookie_secure,
            allowed_origins,
            run_migrations,
            ai_base_url: optional_non_empty(&lookup, "AI_BASE_URL"),
            ai_api_key: optional_non_empty(&lookup, "AI_API_KEY"),
            ai_model: optional_non_empty(&lookup, "AI_MODEL"),
            whatsapp_verify_token: optional_non_empty(&lookup, "WHATSAPP_VERIFY_TOKEN"),
            whatsapp_app_secret: optional_non_empty(&lookup, "WHATSAPP_APP_SECRET"),
            seed_owner_password: optional_non_empty(&lookup, "SEED_OWNER_PASSWORD"),
            rust_log,
        })
    }

    pub fn is_origin_allowed(&self, origin: &str) -> bool {
        let normalized = origin.trim().trim_end_matches('/');
        !normalized.is_empty() && self.allowed_origins.iter().any(|o| o == normalized)
    }
}

fn required_non_empty<F>(lookup: &F, key: &'static str) -> Result<String, ConfigError>
where
    F: Fn(&str) -> Option<String>,
{
    optional_non_empty(lookup, key).ok_or(ConfigError::Missing(key))
}

fn optional_non_empty<F>(lookup: &F, key: &str) -> Option<String>
where
    F: Fn(&str) -> Option<String>,
{
    lookup(key)
        .map(|v| v.trim().to_string())
        .filter(|v| !v.is_empty())
}

fn parse_bool<F>(lookup: &F, key: &'static str, default: bool) -> Result<bool, ConfigError>
where
    F: Fn(&str) -> Option<String>,
{
    match optional_non_empty(lookup, key) {
        None => Ok(default),
        Some(v) => match v.to_ascii_lowercase().as_str() {
            "true" | "1" | "yes" => Ok(true),
            "false" | "0" | "no" => Ok(false),
            _ => Err(ConfigError::Invalid(key)),
        },
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashMap;

    fn base_env() -> HashMap<&'static str, &'static str> {
        HashMap::from([
            (
                "DATABASE_URL",
                "postgres://user:pass@localhost:5432/tendyra",
            ),
            ("JWT_SECRET", "0123456789abcdef0123456789abcdef"),
        ])
    }

    #[test]
    fn rejects_short_jwt_secret() {
        let mut env = base_env();
        env.insert("JWT_SECRET", "too-short");
        let err = Config::from_lookup(|k| env.get(k).map(|s| (*s).to_string())).unwrap_err();
        assert!(matches!(err, ConfigError::WeakJwtSecret));
    }

    #[test]
    fn parses_origins_and_defaults() {
        let mut env = base_env();
        env.insert(
            "ALLOWED_ORIGINS",
            "http://localhost:5174/, https://app.tendyra.dev ",
        );
        env.insert("COOKIE_SECURE", "true");
        let cfg = Config::from_lookup(|k| env.get(k).map(|s| (*s).to_string())).unwrap();
        assert!(cfg.cookie_secure);
        assert!(cfg.is_origin_allowed("http://localhost:5174"));
        assert!(cfg.is_origin_allowed("https://app.tendyra.dev/"));
        assert!(!cfg.is_origin_allowed("https://evil.example"));
    }
}
