//! Stage and verify an artifact before publishing it without overwriting.
use crate::artifact::{safe_filename, valid_sha256};
use sha2::{Digest, Sha256};
use std::{io::{self, Read, Write}, path::{Path, PathBuf}};
use tempfile::NamedTempFile;

pub fn install_verified(
    mut source: impl Read, directory: &Path, name: &str, expected: &str, limit: u64,
) -> io::Result<PathBuf> {
    if !safe_filename(name) || !valid_sha256(expected) {
        return Err(io::Error::new(io::ErrorKind::InvalidInput, "invalid name or digest"));
    }
    // Caller must own and control the installation directory.
    if !directory.is_dir() {
        return Err(io::Error::new(io::ErrorKind::NotFound, "installation directory missing"));
    }
    let destination = directory.join(name);
    let mut temporary = NamedTempFile::new_in(directory)?;
    let mut hash = Sha256::new();
    let mut total = 0u64;
    let mut buf = [0u8; 65536];
    loop {
        let n = source.read(&mut buf)?;
        if n == 0 { break; }
        total = total.checked_add(n as u64)
            .ok_or_else(|| io::Error::new(io::ErrorKind::InvalidData, "size overflow"))?;
        if total > limit {
            return Err(io::Error::new(io::ErrorKind::InvalidData, "artifact exceeds limit"));
        }
        hash.update(&buf[..n]);
        temporary.write_all(&buf[..n])?;
    }
    let actual = format!("{:x}", hash.finalize());
    if !actual.eq_ignore_ascii_case(expected) {
        return Err(io::Error::new(io::ErrorKind::InvalidData, "SHA-256 mismatch"));
    }
    temporary.as_file().sync_all()?;
    temporary.persist_noclobber(&destination).map_err(|e| e.error)?;
    Ok(destination)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    const SHA: &str = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
    #[test]
    fn installs_matching_digest() {
        let dir = tempfile::tempdir().unwrap();
        let p = install_verified(&b"abc"[..], dir.path(), "mod.jar", SHA, 3).unwrap();
        assert_eq!(fs::read(p).unwrap(), b"abc");
    }
    #[test]
    fn rejects_invalid_or_oversized_content_and_cleans_up() {
        let dir = tempfile::tempdir().unwrap();
        assert!(install_verified(&b"abd"[..], dir.path(), "mod.jar", SHA, 3).is_err());
        assert!(install_verified(&b"abc"[..], dir.path(), "mod.jar", SHA, 2).is_err());
        assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 0);
    }
    #[test]
    fn never_overwrites_existing_file() {
        let dir = tempfile::tempdir().unwrap();
        let p = dir.path().join("mod.jar");
        fs::write(&p, b"previous").unwrap();
        assert!(install_verified(&b"abc"[..], dir.path(), "mod.jar", SHA, 3).is_err());
        assert_eq!(fs::read(p).unwrap(), b"previous");
    }
}
