//! Original NOVA PX prototype. Experimental auth remains native-only.
pub mod artifact;
pub mod install;
pub mod download;
pub mod batch;
pub mod cache;
pub mod java;
pub mod mods;
pub mod profile;
pub mod benchmark;
pub mod repair;
pub mod runtime;
pub mod diagnostics;
pub mod providers;
pub mod server_status;
pub mod host_client;
pub mod events;
pub mod remote_config;
pub mod oauth_pkce;
pub mod minecraft_auth;
pub mod account_session;
pub mod credential_vault;
pub mod adoptium;
pub mod archive;
pub mod engine;
pub mod horizon;
pub mod horizon_resources;
mod horizon_cache;
mod process;
pub mod java_launch;
pub mod mojang;
pub fn required_java(version: &str) -> Option<u8> {
    let parts: Vec<&str> = version.split('.').collect();
    if parts.len() < 2 || parts.len() > 3 { return None; }
    let major: u32 = parts[0].parse().ok()?;
    let minor: u32 = parts[1].parse().ok()?;
    let patch: u32 = if parts.len() == 3 { parts[2].parse().ok()? } else { 0 };
    match (major, minor, patch) {
        (1, 0..=16, _) => Some(8),
        (1, 17, _) => Some(16),
        (1, 18..=19, _) | (1, 20, 0..=4) => Some(17),
        (1, 20, 5..) | (1, 21, _) => Some(21),
        (26, 1..=3, _) => Some(25),
        _ => None,
    }
}
#[derive(Debug, PartialEq, Eq)]
pub enum Diagnostic { JavaVersion, OutOfMemory, MissingDependency, Unknown }
pub fn diagnose(log: &str) -> Diagnostic {
    let text = log.to_ascii_lowercase();
    if text.contains("unsupportedclassversionerror") { Diagnostic::JavaVersion }
    else if text.contains("outofmemoryerror") { Diagnostic::OutOfMemory }
    else if text.contains("modresolutionexception") || text.contains("missing mandatory dependencies") { Diagnostic::MissingDependency }
    else { Diagnostic::Unknown }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn java_versions() {
        for (v, java) in [("1.8.9",8),("1.17.1",16),("1.20.4",17),("1.20.5",21),("1.21.11",21),("26.3",25)] {
            assert_eq!(required_java(v),Some(java));
        }
        assert_eq!(required_java("snapshot"),None);
        assert_eq!(required_java("99.1"),None);
    }
    #[test] fn diagnostics() {
        assert_eq!(diagnose("java.lang.OutOfMemoryError"),Diagnostic::OutOfMemory);
        assert_eq!(diagnose("UnsupportedClassVersionError"),Diagnostic::JavaVersion);
        assert_eq!(diagnose("ModResolutionException"),Diagnostic::MissingDependency);
        assert_eq!(diagnose("other"),Diagnostic::Unknown);
    }
}
