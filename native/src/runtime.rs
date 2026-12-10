//! File-based runtime installation from a trusted platform-specific manifest.
//! No archive extraction, executable invocation, or implicit trust of remote manifests.
use crate::{artifact::{safe_filename, valid_sha256}, download::download_resumable, java::{inspect_home, Runtime}};
use std::{collections::BTreeSet, fs, io, path::{Path, PathBuf}};

pub struct RuntimeFile {
    pub path: String,
    pub url: String,
    pub sha256: String,
    pub size: u64,
    pub executable: bool,
}
pub struct Manifest {
    pub id: String,
    pub os: String,
    pub arch: String,
    pub major: u8,
    pub files: Vec<RuntimeFile>,
}
fn invalid() -> io::Error { io::ErrorKind::InvalidData.into() }

fn relative_path(value: &str) -> Option<PathBuf> {
    if value.len() > 512 { return None; }
    let parts: Vec<_> = value.split('/').collect();
    if parts.len() > 16 || !parts.iter().all(|p| safe_filename(p)) { return None; }
    Some(parts.iter().collect())
}
fn validate(manifest: &Manifest) -> io::Result<()> {
    if !safe_filename(&manifest.id) || manifest.os != std::env::consts::OS
        || manifest.arch != std::env::consts::ARCH || manifest.major < 8
        || manifest.files.is_empty() || manifest.files.len() > 20000 {
        return Err(invalid());
    }
    let mut names = BTreeSet::new();
    let mut total = 0u64;
    let mut release = false;
    let mut java = false;
    let executable = if cfg!(windows) { "bin/java.exe" } else { "bin/java" };
    for f in &manifest.files {
        if relative_path(&f.path).is_none() || !valid_sha256(&f.sha256) || f.size == 0
            || !names.insert(f.path.to_ascii_lowercase()) { return Err(invalid()); }
        total = total.checked_add(f.size).ok_or_else(invalid)?;
        if total > 2 * 1024 * 1024 * 1024 { return Err(invalid()); }
        release |= f.path == "release";
        java |= f.path == executable && f.executable;
    }
    for name in &names {
        for (i, _) in name.match_indices('/') {
            if names.contains(&name[..i]) { return Err(invalid()); }
        }
    }
    if !release || !java { return Err(invalid()); }
    Ok(())
}

/// Choose a compatible manifest from an independently authenticated catalog.
/// Prefer the lowest compatible Java major; preserve catalog order for ties.
pub fn select_manifest<'a>(catalog: &'a [Manifest], minecraft: &str, loader: &str) -> Option<&'a Manifest> {
    if catalog.len() > 128 { return None; }
    catalog.iter()
        .filter(|m| crate::java::compatible(m.major, minecraft, loader) && validate(m).is_ok())
        .min_by_key(|m| m.major)
}

/// Install under a caller-controlled root. The caller must serialize installs
/// and authenticate the entire manifest independently before invoking this API.
pub fn install(manifest: &Manifest, hosts: &[&str], root: &Path) -> io::Result<Runtime> {
    install_with(manifest, root, |file, dir, name| {
        download_resumable(&file.url, hosts, dir, name, &file.sha256, file.size)
    })
}
fn install_with(
    manifest: &Manifest, root: &Path,
    mut fetch: impl FnMut(&RuntimeFile, &Path, &str) -> io::Result<PathBuf>,
) -> io::Result<Runtime> {
    validate(manifest)?;
    let destination = root.join(&manifest.id);
    match fs::symlink_metadata(&destination) {
        Ok(_) => return Err(io::ErrorKind::AlreadyExists.into()),
        Err(e) if e.kind() == io::ErrorKind::NotFound => (),
        Err(e) => return Err(e),
    }
    let stage = tempfile::tempdir_in(root)?;
    for file in &manifest.files {
        let relative = relative_path(&file.path).ok_or_else(invalid)?;
        let target = stage.path().join(relative);
        let dir = target.parent().ok_or_else(invalid)?;
        let name = target.file_name().and_then(|n| n.to_str()).ok_or_else(invalid)?;
        fs::create_dir_all(dir)?;
        let actual = fetch(file, dir, name)?;
        if actual != target || fs::metadata(&target)?.len() != file.size
            || crate::repair::inspect(dir, name, &file.sha256, file.size)? != crate::repair::Integrity::Valid {
            return Err(invalid());
        }
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            fs::set_permissions(&target, fs::Permissions::from_mode(if file.executable {0o755} else {0o644}))?;
        }
    }
    if inspect_home(stage.path())?.major != manifest.major { return Err(invalid()); }
    // Exclusive root ownership and serialization are required for rename.
    if fs::symlink_metadata(&destination).is_ok() { return Err(io::ErrorKind::AlreadyExists.into()); }
    fs::rename(stage.path(), &destination)?;
    inspect_home(&destination)
}

#[cfg(test)]
mod tests {
    use super::*;
    use sha2::{Digest, Sha256};
    fn manifest() -> Manifest {
        let make = |path: &str, bytes: &[u8], executable| RuntimeFile {
            path: path.into(), url: String::new(), sha256: format!("{:x}", Sha256::digest(bytes)),
            size: bytes.len() as u64, executable,
        };
        Manifest { id: "java-test".into(), os: std::env::consts::OS.into(), arch: std::env::consts::ARCH.into(), major: 21,
            files: vec![make("release", b"JAVA_VERSION=\"21\"\n", false),
                make(if cfg!(windows) {"bin/java.exe"} else {"bin/java"}, b"fixture", true)] }
    }
    #[test]
    fn selects_compatible_manifest() {
        let catalog = [manifest()];
        assert!(select_manifest(&catalog, "1.21.11", "fabric").is_some());
        assert!(select_manifest(&catalog, "1.12.2", "forge").is_none());
        assert!(select_manifest(&catalog, "26.3", "fabric").is_none());
    }
    #[test]
    fn rejects_unsafe_manifest() {
        let mut m = manifest();
        assert!(validate(&m).is_ok());
        m.files[1].path = "../java".into();
        assert!(validate(&m).is_err());
    }
    #[test]
    fn publishes_only_verified_runtime() {
        let root = tempfile::tempdir().unwrap();
        let m = manifest();
        let fetch = |file: &RuntimeFile, dir: &Path, name: &str| {
            let bytes: &[u8] = if file.path == "release" {b"JAVA_VERSION=\"21\"\n"} else {b"fixture"};
            crate::install::install_verified(bytes, dir, name, &file.sha256, file.size)
        };
        let runtime = install_with(&m, root.path(), fetch).unwrap();
        assert_eq!(runtime.major, 21);
        assert!(install_with(&m, root.path(), fetch).is_err());
    }
    #[test]
    fn failed_download_leaves_no_runtime() {
        let root = tempfile::tempdir().unwrap();
        assert!(install_with(&manifest(), root.path(), |_,_,_| Err(invalid())).is_err());
        assert_eq!(fs::read_dir(root.path()).unwrap().count(), 0);
    }
}
