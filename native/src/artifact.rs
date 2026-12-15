//! Validation for future artifact downloads. No network or filesystem writes.
use std::io::{self, Read};

pub fn safe_filename(name: &str) -> bool {
    if name.is_empty() || name.len() > 128 || name.starts_with('.') || name.ends_with('.') {
        return false;
    }
    if !name.bytes().all(|b| b.is_ascii_alphanumeric() || matches!(b, b'.' | b'-' | b'_')) {
        return false;
    }
    let stem = name.split('.').next().unwrap_or("").to_ascii_uppercase();
    !matches!(stem.as_str(), "CON" | "PRN" | "AUX" | "NUL")
        && !(stem.len() == 4 && (stem.starts_with("COM") || stem.starts_with("LPT"))
            && stem.as_bytes()[3].is_ascii_digit())
}

pub fn valid_sha256(value: &str) -> bool {
    value.len() == 64 && value.bytes().all(|b| b.is_ascii_hexdigit())
}

/// Counts bytes with a hard limit. This is not a cryptographic integrity check.
pub fn bounded_size(mut reader: impl Read, limit: u64) -> io::Result<u64> {
    let mut total = 0u64;
    let mut buf = [0u8; 8192];
    loop {
        let n = reader.read(&mut buf)?;
        if n == 0 { return Ok(total); }
        total = total.checked_add(n as u64).ok_or_else(|| io::Error::new(io::ErrorKind::InvalidData, "size overflow"))?;
        if total > limit { return Err(io::Error::new(io::ErrorKind::InvalidData, "artifact exceeds limit")); }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn filenames() {
        for name in ["nova.jar", "java-21.zip", "mod_1.2.jar"] { assert!(safe_filename(name)); }
        for name in ["", "../mod.jar", "/tmp/file", "C:evil", "a\\b", ".hidden", "a.", "CON.jar", "LPT1.zip", "a b.jar"] {
            assert!(!safe_filename(name), "{name}");
        }
    }
    #[test]
    fn digests() {
        assert!(valid_sha256(&"aB".repeat(32)));
        assert!(!valid_sha256(&"g".repeat(64)));
        assert!(!valid_sha256("123"));
    }
    #[test]
    fn sizes() {
        assert_eq!(bounded_size(&b"abc"[..], 3).unwrap(), 3);
        assert!(bounded_size(&b"abc"[..], 2).is_err());
        assert_eq!(bounded_size(&b""[..], 0).unwrap(), 0);
    }
}
