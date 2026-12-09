use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine;
use rand::rngs::OsRng;
use rand::RngCore;
use sha2::{Digest, Sha256};
use subtle::ConstantTimeEq;

pub const REFRESH_TOKEN_TTL_DAYS: i64 = 30;

pub fn generate_opaque_token() -> String {
    let mut bytes = [0u8; 32];
    OsRng.fill_bytes(&mut bytes);
    URL_SAFE_NO_PAD.encode(bytes)
}

pub fn hash_refresh_token(raw_token: &str) -> Vec<u8> {
    let mut hasher = Sha256::new();
    hasher.update(raw_token.as_bytes());
    hasher.finalize().to_vec()
}

pub fn constant_time_eq(a: &str, b: &str) -> bool {
    if a.is_empty() || b.is_empty() || a.len() != b.len() {
        return false;
    }
    bool::from(a.as_bytes().ct_eq(b.as_bytes()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn opaque_token_is_256_bits_and_hashed_deterministically() {
        let t1 = generate_opaque_token();
        let t2 = generate_opaque_token();
        assert_ne!(t1, t2);
        assert_eq!(URL_SAFE_NO_PAD.decode(&t1).unwrap().len(), 32);

        let h1 = hash_refresh_token(&t1);
        let h2 = hash_refresh_token(&t1);
        assert_eq!(h1.len(), 32);
        assert_eq!(h1, h2);
    }

    #[test]
    fn constant_time_comparison() {
        assert!(constant_time_eq("abc123", "abc123"));
        assert!(!constant_time_eq("abc123", "abc124"));
        assert!(!constant_time_eq("", ""));
        assert!(!constant_time_eq("abc", "abcd"));
    }
}
