//! Content-addressed cache in a caller-controlled directory.
use crate::{artifact::valid_sha256, install::install_verified};
use std::{fs::File, io::{self, Read}, path::{Path, PathBuf}};
use sha2::{Digest, Sha256};

pub fn lookup(directory: &Path, digest: &str, limit: u64) -> io::Result<Option<PathBuf>> {
    if !valid_sha256(digest) { return Err(io::ErrorKind::InvalidInput.into()); }
    let path=directory.join(digest.to_ascii_lowercase());
    let meta=match std::fs::symlink_metadata(&path) {
        Ok(m)=>m, Err(e) if e.kind()==io::ErrorKind::NotFound=>return Ok(None), Err(e)=>return Err(e),
    };
    if !meta.is_file() || meta.len()>limit { return Err(io::ErrorKind::InvalidData.into()); }
    let mut file=File::open(&path)?;
    let mut hash=Sha256::new();
    let mut total=0u64;
    let mut buf=[0u8;65536];
    loop {
        let n=file.read(&mut buf)?;
        if n==0 {break;}
        total=total.checked_add(n as u64).ok_or(io::ErrorKind::InvalidData)?;
        if total>limit {return Err(io::ErrorKind::InvalidData.into());}
        hash.update(&buf[..n]);
    }
    if !format!("{:x}",hash.finalize()).eq_ignore_ascii_case(digest) {return Err(io::ErrorKind::InvalidData.into());}
    Ok(Some(path))
}

pub fn store(source: impl Read, directory: &Path, digest: &str, limit: u64) -> io::Result<PathBuf> {
    install_verified(source,directory,&digest.to_ascii_lowercase(),digest,limit)
}

/// Reuse valid cached data or repair corrupted data from a verified source.
/// Caller serializes operations per digest in a controlled directory.
pub fn ensure(source: impl Read, directory: &Path, digest: &str, limit: u64) -> io::Result<PathBuf> {
    crate::repair::repair(source, directory, &digest.to_ascii_lowercase(), digest, limit)
}

#[cfg(test)]
mod tests {
    use super::*;
    const SHA:&str="ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
    #[test] fn repairs_cached_content() {
        let dir=tempfile::tempdir().unwrap();
        let p=ensure(&b"abc"[..],dir.path(),SHA,3).unwrap();
        std::fs::write(&p,b"bad").unwrap();
        assert!(ensure(&b"bad"[..],dir.path(),SHA,3).is_err());
        ensure(&b"abc"[..],dir.path(),SHA,3).unwrap();
        assert_eq!(lookup(dir.path(),SHA,3).unwrap(),Some(p));
    }
    #[test] fn detects_tampering() {
        let dir=tempfile::tempdir().unwrap();
        assert!(lookup(dir.path(),SHA,3).unwrap().is_none());
        let p=store(&b"abc"[..],dir.path(),SHA,3).unwrap();
        assert_eq!(lookup(dir.path(),SHA,3).unwrap(),Some(p.clone()));
        std::fs::write(p,b"bad").unwrap();
        assert!(lookup(dir.path(),SHA,3).is_err());
    }
}
