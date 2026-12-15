//! Integrity checks and atomic repair in an exclusively controlled directory.
use crate::artifact::{safe_filename, valid_sha256};
use sha2::{Digest, Sha256};
use std::{fs::{self, File}, io::{self, Read, Write}, path::{Path, PathBuf}};
use tempfile::NamedTempFile;

#[derive(Debug, PartialEq, Eq)]
pub enum Integrity { Missing, Valid, Corrupt }

pub fn inspect(directory: &Path, name: &str, digest: &str, limit: u64) -> io::Result<Integrity> {
    if !safe_filename(name) || !valid_sha256(digest) || limit == 0 {
        return Err(io::ErrorKind::InvalidInput.into());
    }
    let path = directory.join(name);
    let meta = match fs::symlink_metadata(&path) {
        Ok(m) => m,
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(Integrity::Missing),
        Err(e) => return Err(e),
    };
    if !meta.is_file() { return Err(io::ErrorKind::InvalidData.into()); }
    if meta.len() > limit { return Ok(Integrity::Corrupt); }
    let mut file = File::open(path)?;
    let mut hash = Sha256::new();
    let mut total = 0u64;
    let mut buf = [0; 65536];
    loop {
        let n = file.read(&mut buf)?;
        if n == 0 { break; }
        total = total.checked_add(n as u64).ok_or(io::ErrorKind::InvalidData)?;
        if total > limit { return Ok(Integrity::Corrupt); }
        hash.update(&buf[..n]);
    }
    Ok(if format!("{:x}", hash.finalize()).eq_ignore_ascii_case(digest) {
        Integrity::Valid
    } else { Integrity::Corrupt })
}

/// Caller serializes all operations on this destination and controls the directory.
/// Never replaces an intact file; corrupt content stays until replacement is verified.
pub fn repair(mut source: impl Read, directory: &Path, name: &str, digest: &str, limit: u64) -> io::Result<PathBuf> {
    let status = inspect(directory, name, digest, limit)?;
    let destination = directory.join(name);
    if status == Integrity::Valid { return Ok(destination); }
    let mut stage = NamedTempFile::new_in(directory)?;
    let mut hash = Sha256::new();
    let mut total = 0u64;
    let mut buf = [0; 65536];
    loop {
        let n = source.read(&mut buf)?;
        if n == 0 { break; }
        total = total.checked_add(n as u64).ok_or(io::ErrorKind::InvalidData)?;
        if total > limit { return Err(io::ErrorKind::InvalidData.into()); }
        hash.update(&buf[..n]);
        stage.write_all(&buf[..n])?;
    }
    if !format!("{:x}", hash.finalize()).eq_ignore_ascii_case(digest) {
        return Err(io::ErrorKind::InvalidData.into());
    }
    stage.as_file().sync_all()?;
    match status {
        Integrity::Missing => { stage.persist_noclobber(&destination).map_err(|e| e.error)?; }
        Integrity::Corrupt => { stage.persist(&destination).map_err(|e| e.error)?; }
        Integrity::Valid => unreachable!(),
    }
    Ok(destination)
}

#[cfg(test)]
mod tests {
    use super::*;
    const SHA: &str = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
    #[test]
    fn repair_preserves_old_until_verified() {
        let dir = tempfile::tempdir().unwrap();
        let p = dir.path().join("mod.jar");
        fs::write(&p, b"bad").unwrap();
        assert_eq!(inspect(dir.path(), "mod.jar", SHA, 3).unwrap(), Integrity::Corrupt);
        assert!(repair(&b"bad"[..], dir.path(), "mod.jar", SHA, 3).is_err());
        assert_eq!(fs::read(&p).unwrap(), b"bad");
        repair(&b"abc"[..], dir.path(), "mod.jar", SHA, 3).unwrap();
        assert_eq!(inspect(dir.path(), "mod.jar", SHA, 3).unwrap(), Integrity::Valid);
        repair(&b"bad"[..], dir.path(), "mod.jar", SHA, 3).unwrap();
        assert_eq!(fs::read(&p).unwrap(), b"abc");
    }
    #[test]
    fn missing_and_invalid_paths() {
        let dir = tempfile::tempdir().unwrap();
        assert_eq!(inspect(dir.path(), "mod.jar", SHA, 3).unwrap(), Integrity::Missing);
        assert!(repair(&b"abc"[..], dir.path(), "../mod.jar", SHA, 3).is_err());
        repair(&b"abc"[..], dir.path(), "mod.jar", SHA, 3).unwrap();
        assert_eq!(inspect(dir.path(), "mod.jar", SHA, 3).unwrap(), Integrity::Valid);
    }
}
