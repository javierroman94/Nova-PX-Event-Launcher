//! Runtime selection and bounded metadata discovery; no execution or downloads.
use crate::required_java;
pub fn compatible(have: u8, minecraft: &str, loader: &str) -> bool {
    required_java(minecraft).is_some_and(|need| have>=need && !(need==8 && loader.eq_ignore_ascii_case("forge") && have!=8))
}
pub fn choose(installed: &[u8], minecraft: &str, loader: &str) -> Option<u8> {
    installed.iter().copied().filter(|v| compatible(*v,minecraft,loader)).min()
}

use std::{fs, io::{self, Read}, path::{Path, PathBuf}};
#[derive(Debug, PartialEq, Eq)]
pub struct Runtime { pub home: PathBuf, pub executable: PathBuf, pub major: u8 }

fn release_major(text: &str) -> Option<u8> {
    let mut versions = text.lines().filter_map(|line| line.strip_prefix("JAVA_VERSION="));
    let value = versions.next()?.strip_prefix('"')?.strip_suffix('"')?;
    if versions.next().is_some() { return None; }
    let version = value.strip_prefix("1.").unwrap_or(value);
    let major = version.split(['.', '-', '+', '_']).next()?.parse::<u8>().ok()?;
    (major >= 8).then_some(major)
}

/// Inspect metadata without executing Java. This does not authenticate the binary.
pub fn inspect_home(home: &Path) -> io::Result<Runtime> {
    let home = fs::canonicalize(home)?;
    let release = home.join("release");
    let meta = fs::symlink_metadata(&release)?;
    if !meta.is_file() || meta.len() > 65536 {
        return Err(io::ErrorKind::InvalidData.into());
    }
    let mut text = String::new();
    fs::File::open(release)?.take(65537).read_to_string(&mut text)?;
    if text.len() > 65536 { return Err(io::ErrorKind::InvalidData.into()); }
    let major = release_major(&text).ok_or(io::ErrorKind::InvalidData)?;
    let executable = fs::canonicalize(home.join("bin").join(if cfg!(windows) {"java.exe"} else {"java"}))?;
    if !executable.starts_with(&home) || !executable.is_file() {
        return Err(io::ErrorKind::InvalidData.into());
    }
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        if fs::metadata(&executable)?.permissions().mode() & 0o111 == 0 {
            return Err(io::ErrorKind::PermissionDenied.into());
        }
    }
    Ok(Runtime { home, executable, major })
}

/// Search explicit trusted roots and JAVA_HOME; never execute discovered files.
/// Results are candidates, not a guarantee of authenticity or game compatibility.
pub fn discover(roots: &[PathBuf]) -> Vec<Runtime> {
    let mut candidates = Vec::new();
    let mut seen = std::collections::BTreeSet::new();
    for root in roots.iter().take(32) {
        let homes = std::iter::once(root.clone()).chain(
            fs::read_dir(root).into_iter().flatten().take(128)
                .filter_map(Result::ok).flat_map(|e| {
                    let p = e.path();
                    [p.clone(), p.join("Contents/Home")]
                })
        );
        for home in homes {
            if let Ok(runtime) = inspect_home(&home) {
                if seen.insert(runtime.home.clone()) { candidates.push(runtime); }
            }
        }
    }
    candidates.sort_by(|a,b| a.major.cmp(&b.major).then(a.home.cmp(&b.home)));
    candidates
}
pub fn system_roots() -> Vec<PathBuf> {
    let mut roots = Vec::new();
    if let Some(home) = std::env::var_os("JAVA_HOME") {
        let path = PathBuf::from(home);
        if path.is_absolute() { roots.push(path); }
    }
    #[cfg(target_os="linux")]
    roots.push(PathBuf::from("/usr/lib/jvm"));
    #[cfg(target_os="macos")]
    roots.push(PathBuf::from("/Library/Java/JavaVirtualMachines"));
    #[cfg(windows)]
    for var in ["ProgramFiles", "ProgramFiles(x86)"] {
        if let Some(base) = std::env::var_os(var) {
            let path = PathBuf::from(base);
            if path.is_absolute() {
                for vendor in ["Java", "Eclipse Adoptium", "Microsoft", "Amazon Corretto", "Zulu"] {
                    roots.push(path.join(vendor));
                }
            }
        }
    }
    roots
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn parses_release_metadata() {
        assert_eq!(release_major("JAVA_VERSION=\"1.8.0_402\"\n"),Some(8));
        assert_eq!(release_major("JAVA_VERSION=\"21.0.2\"\n"),Some(21));
        assert_eq!(release_major("JAVA_VERSION=\"25-ea\"\n"),Some(25));
        assert_eq!(release_major("JAVA_VERSION=\"21\"\nJAVA_VERSION=\"8\""),None);
        assert_eq!(release_major("JAVA_VERSION=bad"),None);
    }
    #[test] fn finds_runtime_without_execution() {
        let dir=tempfile::tempdir().unwrap();
        let home=dir.path().join("jdk");
        fs::create_dir_all(home.join("bin")).unwrap();
        fs::write(home.join("release"),"JAVA_VERSION=\"21.0.2\"\n").unwrap();
        let exe=home.join("bin").join(if cfg!(windows) {"java.exe"} else {"java"});
        fs::write(&exe,b"not an actual executable").unwrap();
        #[cfg(unix)] {
            use std::os::unix::fs::PermissionsExt;
            fs::set_permissions(&exe,fs::Permissions::from_mode(0o755)).unwrap();
        }
        let found=discover(&[dir.path().to_owned(),home]);
        assert_eq!(found.len(),1);
        assert_eq!(found[0].major,21);
    }
    #[test] fn selects_runtime() {
        assert_eq!(choose(&[21,17,8],"1.20.4","fabric"),Some(17));
        assert_eq!(choose(&[17,21],"1.12.2","forge"),None);
        assert_eq!(choose(&[17,8],"1.12.2","forge"),Some(8));
        assert_eq!(choose(&[21],"snapshot","fabric"),None);
    }
}
