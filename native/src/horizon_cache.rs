//! Sealed snapshots of locally prepared Horizon workspaces.
use ring::hmac;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{fs, io::{self, Read, Write}, path::{Path, PathBuf}, sync::atomic::{AtomicBool, Ordering}};

const LIMIT: u64 = 16 * 1024 * 1024;
const SCHEMA: &str = "nova-horizon-cache-v1";
pub(crate) const OUTPUT: &str = "packages/game/horizon-windows-x64/.local/horizon-client/26.3";

pub(crate) fn checkpoint(cancel: &AtomicBool) -> io::Result<()> {
    if cancel.load(Ordering::Relaxed) {
        return Err(io::ErrorKind::Interrupted.into());
    }
    Ok(())
}

pub(crate) fn identity(parts: &[&str]) -> String {
    let mut hash = Sha256::new();
    for part in std::iter::once(&SCHEMA).chain(parts.iter()) {
        hash.update(part.as_bytes());
        hash.update([0]);
    }
    format!("{:x}", hash.finalize())
}

#[derive(Serialize, Deserialize)]
struct Snapshot {
    workspace: String,
    digest: String,
}

// Both paths and bytes are covered, including the JDK, package and generated
// content. Reject junctions/links, extra files and unsupported file types.
fn tree_digest(root: &Path, cancel: &AtomicBool) -> io::Result<String> {
    let mut stack = vec![root.to_owned()];
    let mut hash = Sha256::new();
    let mut entries = 0;
    let mut bytes = 0u64;
    let mut buffer = vec![0; 128 * 1024];
    while let Some(path) = stack.pop() {
        checkpoint(cancel)?;
        entries += 1;
        if entries > 1_000_000 || fs::canonicalize(&path)? != path {
            return Err(io::ErrorKind::InvalidData.into());
        }
        let name = path.strip_prefix(root).map_err(|_| io::ErrorKind::InvalidData)?
            .to_str().ok_or(io::ErrorKind::InvalidData)?;
        hash.update(name.as_bytes());
        hash.update([0]);
        let metadata = fs::symlink_metadata(&path)?;
        if metadata.is_dir() {
            hash.update([b'd']);
            let mut children = fs::read_dir(path)?.take(1_000_001 - entries)
                .map(|entry| entry.map(|v| v.path()))
                .collect::<io::Result<Vec<_>>>()?;
            if entries + children.len() > 1_000_000 { return Err(io::ErrorKind::InvalidData.into()); }
            children.sort_unstable();
            stack.extend(children.into_iter().rev());
        } else if metadata.is_file() {
            bytes = bytes.checked_add(metadata.len()).ok_or(io::ErrorKind::InvalidData)?;
            if bytes > 32 * 1024 * 1024 * 1024 { return Err(io::ErrorKind::InvalidData.into()); }
            hash.update([b'f']);
            hash.update(metadata.len().to_le_bytes());
            let mut reader = fs::File::open(path)?.take(metadata.len().saturating_add(1));
            let mut total = 0;
            loop {
                checkpoint(cancel)?;
                let count = reader.read(&mut buffer)?;
                if count == 0 { break; }
                total += count as u64;
                hash.update(&buffer[..count]);
            }
            if total != metadata.len() { return Err(io::ErrorKind::InvalidData.into()); }
        } else {
            return Err(io::ErrorKind::InvalidData.into());
        }
    }
    Ok(format!("{:x}", hash.finalize()))
}

fn restore(root: &Path, index: &Path, id: &str, key: &hmac::Key, cancel: &AtomicBool) -> io::Result<PathBuf> {
    let info = fs::symlink_metadata(index)?;
    if !info.is_file() || info.len() > LIMIT { return Err(io::ErrorKind::InvalidData.into()); }
    let mut bytes = Vec::new();
    fs::File::open(index)?.take(LIMIT + 1).read_to_end(&mut bytes)?;
    let (tag, payload) = bytes.split_at_checked(32).ok_or(io::ErrorKind::InvalidData)?;
    let mut signed = id.as_bytes().to_vec();
    signed.extend(payload);
    hmac::verify(key, &signed, tag).map_err(|_| io::ErrorKind::InvalidData)?;
    let snapshot: Snapshot = serde_json::from_slice(payload).map_err(|_| io::ErrorKind::InvalidData)?;
    if !snapshot.workspace.starts_with("nova-horizon-") ||
        !crate::artifact::safe_filename(&snapshot.workspace) {
        return Err(io::ErrorKind::InvalidData.into());
    }
    let workspace = root.join(snapshot.workspace);
    if snapshot.digest != tree_digest(&workspace, cancel)? { return Err(io::ErrorKind::InvalidData.into()); }
    Ok(workspace.join(OUTPUT))
}

pub(crate) fn resolve(
    root: &Path, id: &str, secret: &[u8; 32], cancel: &AtomicBool,
    report: &impl Fn(&'static str), build: impl FnOnce() -> io::Result<(tempfile::TempDir, PathBuf)>,
) -> io::Result<PathBuf> {
    let index = root.join(format!("hc-{id}.bin"));
    // A locked pointer serializes builders. Active games use immutable
    // generations and are unaffected when the pointer is replaced.
    let lock_path = root.join(format!("hc-{id}.lock"));
    if fs::symlink_metadata(&lock_path).is_ok_and(|m| !m.is_file()) {
        return Err(io::ErrorKind::InvalidData.into());
    }
    let lock = fs::OpenOptions::new().read(true).write(true).create(true).truncate(false).open(lock_path)?;
    lock.try_lock().map_err(|_| io::ErrorKind::WouldBlock)?;
    let key = hmac::Key::new(hmac::HMAC_SHA256, secret);
    report("cache_verify");
    match restore(root, &index, id, &key, cancel) {
        Ok(output) => {
            report("cache_hit");
            return Ok(output);
        }
        Err(error) if error.kind() == io::ErrorKind::Interrupted => return Err(error),
        Err(error) if error.kind() == io::ErrorKind::NotFound => report("cache_miss"),
        Err(_) => report("cache_rebuild"),
    }
    checkpoint(cancel)?;
    let (generation, output) = build()?;
    let workspace = generation.path();
    if workspace.parent() != Some(root) || workspace.join(OUTPUT) != output {
        return Err(io::ErrorKind::InvalidData.into());
    }
    report("cache_seal");
    let snapshot = Snapshot {
        workspace: workspace.file_name().and_then(|v| v.to_str()).ok_or(io::ErrorKind::InvalidData)?.into(),
        digest: tree_digest(workspace, cancel)?,
    };
    let payload = serde_json::to_vec(&snapshot).map_err(|_| io::ErrorKind::InvalidData)?;
    let mut signed = id.as_bytes().to_vec();
    signed.extend(&payload);
    let mut staged = tempfile::NamedTempFile::new_in(root)?;
    staged.write_all(hmac::sign(&key, &signed).as_ref())?;
    staged.write_all(&payload)?;
    staged.as_file().sync_all()?;
    checkpoint(cancel)?;
    staged.persist(index).map_err(|e| e.error)?;
    let _ = generation.keep();
    Ok(output)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn generation(root: &Path, suffix: &str) -> io::Result<(tempfile::TempDir, PathBuf)> {
        let generation = tempfile::Builder::new().prefix(&format!("nova-horizon-{suffix}-")).tempdir_in(root)?;
        let output = generation.path().join(OUTPUT);
        fs::create_dir_all(&output)?;
        fs::write(output.join("resource.json"), b"verified")?;
        Ok((generation, output))
    }

    #[test]
    fn reuses_clean_generation_and_recovers_from_same_size_corruption() {
        let directory = tempfile::tempdir().unwrap();
        let root = fs::canonicalize(directory.path()).unwrap();
        let cancel = AtomicBool::new(false);
        let id = identity(&["version", "manifest", "index"]);
        let key = [3; 32];
        let initial = resolve(&root, &id, &key, &cancel, &|_| {}, || generation(&root, "initial")).unwrap();
        let reused = resolve(&root, &id, &key, &cancel, &|_| {}, || panic!("cache miss")).unwrap();
        assert_eq!(initial, reused);
        fs::write(initial.join("resource.json"), b"tampered").unwrap();
        let repaired = resolve(&root, &id, &key, &cancel, &|_| {}, || generation(&root, "repair")).unwrap();
        assert_ne!(initial, repaired);
        assert_eq!(fs::read(repaired.join("resource.json")).unwrap(), b"verified");
        // A previous client may still hold the old generation.
        assert!(initial.is_dir());
    }

    #[test]
    fn invalidates_changed_inputs_and_rejects_untrusted_pointer() {
        let directory = tempfile::tempdir().unwrap();
        let root = fs::canonicalize(directory.path()).unwrap();
        let cancel = AtomicBool::new(false);
        let first = identity(&["version", "manifest-a"]);
        let second = identity(&["version", "manifest-b"]);
        assert_ne!(first, second);
        let key = [5; 32];
        let initial = resolve(&root, &first, &key, &cancel, &|_| {}, || generation(&root, "a")).unwrap();
        let changed = resolve(&root, &second, &key, &cancel, &|_| {}, || generation(&root, "b")).unwrap();
        assert_ne!(initial, changed);
        let copied_pointer = fs::read(root.join(format!("hc-{first}.bin"))).unwrap();
        fs::write(root.join(format!("hc-{second}.bin")), copied_pointer).unwrap();
        let recovered = resolve(&root, &second, &key, &cancel, &|_| {}, || generation(&root, "recovered")).unwrap();
        assert_ne!(initial, recovered);
        assert_ne!(changed, recovered);
    }

    #[test]
    fn cancellation_cannot_publish_a_generation() {
        let directory = tempfile::tempdir().unwrap();
        let root = fs::canonicalize(directory.path()).unwrap();
        let cancel = AtomicBool::new(false);
        let id = identity(&["version"]);
        let result = resolve(&root, &id, &[0; 32], &cancel, &|_| {}, || {
            let out = generation(&root, "partial")?;
            cancel.store(true, Ordering::Relaxed);
            Ok(out)
        });
        assert_eq!(result.unwrap_err().kind(), io::ErrorKind::Interrupted);
        assert!(!root.join(format!("hc-{id}.bin")).exists());
        assert!(fs::read_dir(&root).unwrap().all(|entry| !entry.unwrap().file_type().unwrap().is_dir()));
    }
}
