//! Read-only Modrinth v2 metadata; no implicit installation or trust elevation.
use reqwest::{blocking::Client, redirect::Policy, Url};
use serde::Deserialize;
use std::{io::{self, Read}, time::Duration};
const MAX: usize = 4 * 1024 * 1024;
#[derive(Debug, Deserialize)]
pub struct Version {
    pub id: String,
    pub project_id: String,
    pub version_number: String,
    pub game_versions: Vec<String>,
    pub loaders: Vec<String>,
    pub version_type: String,
    pub files: Vec<ModFile>,
    pub dependencies: Vec<Dependency>,
}
#[derive(Debug, Deserialize)]
pub struct ModFile {
    pub filename: String,
    pub url: String,
    pub size: u64,
    pub primary: bool,
    pub hashes: Hashes,
}
#[derive(Debug, Deserialize)]
pub struct Hashes { pub sha512: String }
#[derive(Debug, Deserialize)]
pub struct Dependency {
    pub project_id: Option<String>,
    pub version_id: Option<String>,
    pub dependency_type: String,
}
fn invalid() -> io::Error { io::ErrorKind::InvalidData.into() }
fn token(s: &str) -> bool {
    !s.is_empty() && s != "." && s != ".." && s.len() <= 128 && s.bytes().all(|b| b.is_ascii_alphanumeric() || matches!(b,b'-'|b'_'|b'.'))
}
fn valid_file(f: &ModFile) -> bool {
    let Ok(u) = Url::parse(&f.url) else { return false; };
    crate::artifact::safe_filename(&f.filename) && f.filename.to_ascii_lowercase().ends_with(".jar")
        && f.size > 0 && f.size <= 512*1024*1024
        && f.hashes.sha512.len()==128 && f.hashes.sha512.bytes().all(|b| b.is_ascii_hexdigit())
        && u.scheme()=="https" && u.host_str()==Some("cdn.modrinth.com")
        && u.username().is_empty() && u.password().is_none() && u.fragment().is_none()
        && u.port_or_known_default()==Some(443)
}
fn parse(bytes: &[u8], minecraft: &str, loader: &str) -> io::Result<Vec<Version>> {
    if bytes.len()>MAX { return Err(invalid()); }
    let items: Vec<Version> = serde_json::from_slice(bytes).map_err(|_| invalid())?;
    if items.len()>2048 { return Err(invalid()); }
    Ok(items.into_iter().filter(|v| token(&v.id) && token(&v.project_id)
        && v.version_type=="release" && v.game_versions.iter().any(|g|g==minecraft)
        && v.loaders.iter().any(|l|l==loader) && v.files.iter().any(valid_file)).collect())
}
pub fn modrinth_versions(project: &str, minecraft: &str, loader: &str) -> io::Result<Vec<Version>> {
    if !token(project) || !token(minecraft) || !matches!(loader,"fabric"|"forge"|"quilt"|"neoforge") {
        return Err(io::ErrorKind::InvalidInput.into());
    }
    let mut url=Url::parse(&format!("https://api.modrinth.com/v2/project/{project}/version")).map_err(|_|invalid())?;
    url.query_pairs_mut().append_pair("game_versions",&serde_json::json!([minecraft]).to_string())
        .append_pair("loaders",&serde_json::json!([loader]).to_string());
    let response=Client::builder().https_only(true).redirect(Policy::none()).no_proxy()
        .user_agent("NovaPX/2.0-preview (https://github.com/javierroman94/Nova-PX-Event-Launcher)")
        .connect_timeout(Duration::from_secs(10)).timeout(Duration::from_secs(30))
        .build().map_err(|_|io::Error::other("client"))?
        .get(url).send().map_err(|_|io::Error::other("Modrinth unavailable"))?;
    if response.status()!=reqwest::StatusCode::OK { return Err(io::Error::other("Modrinth HTTP error")); }
    let mut bytes=Vec::new();
    response.take((MAX+1) as u64).read_to_end(&mut bytes)?;
    parse(&bytes,minecraft,loader)
}
/// Only return an unambiguous primary JAR with valid metadata.
pub fn primary_jar(version: &Version) -> Option<&ModFile> {
    let mut files=version.files.iter().filter(|f| f.primary && valid_file(f));
    let first=files.next()?;
    if files.next().is_some() { None } else { Some(first) }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn validates_provider_metadata() {
        let data=serde_json::json!([{"id":"v1","project_id":"p1","version_number":"1.0","game_versions":["1.21.1"],"loaders":["fabric"],"version_type":"release","dependencies":[],"files":[{"filename":"mod.jar","url":"https://cdn.modrinth.com/data/p1/mod.jar","size":100,"primary":true,"hashes":{"sha512":"a".repeat(128)}}]}]);
        let bytes=serde_json::to_vec(&data).unwrap();
        let versions=parse(&bytes,"1.21.1","fabric").unwrap();
        assert!(primary_jar(&versions[0]).is_some());
        assert!(parse(&bytes,"1.21.1","forge").unwrap().is_empty());
        let mut bad=versions.into_iter().next().unwrap();
        bad.files[0].url="https://cdn.modrinth.com.evil.test/mod.jar".into();
        assert!(primary_jar(&bad).is_none());
    }
    #[test] fn rejects_path_input_before_network() {
        assert!(modrinth_versions("../foo","1.21.1","fabric").is_err());
        assert!(!token(".."));
        assert!(!token("."));
    }
}
