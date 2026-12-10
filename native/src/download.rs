//! Downloads only from explicitly approved HTTPS hosts.
use crate::{artifact::{safe_filename, valid_sha256}, install::install_verified};
use reqwest::{blocking::Client, redirect::Policy, Url};
use std::{io, path::{Path, PathBuf}, time::Duration};

fn approved(url: &Url, hosts: &[&str]) -> bool {
    url.scheme() == "https" && url.username().is_empty() && url.password().is_none()
        && url.port_or_known_default() == Some(443) && url.fragment().is_none()
        && url.host_str().is_some_and(|h| hosts.iter().any(|a| h.eq_ignore_ascii_case(a)))
}
fn invalid(msg: &'static str) -> io::Error { io::Error::new(io::ErrorKind::InvalidInput, msg) }

pub fn download(url: &str, hosts: &[&str], directory: &Path, name: &str, digest: &str, limit: u64) -> io::Result<PathBuf> {
    if !safe_filename(name) || !valid_sha256(digest) || limit == 0 || !directory.is_dir() {
        return Err(invalid("invalid artifact parameters"));
    }
    let url = Url::parse(url).map_err(|_| invalid("invalid URL"))?;
    if !approved(&url, hosts) { return Err(invalid("unapproved HTTPS origin")); }
    // No redirects or ambient proxy configuration; callers supply a trusted allowlist.
    let client = Client::builder().https_only(true).redirect(Policy::none()).no_proxy()
        .connect_timeout(Duration::from_secs(15)).timeout(Duration::from_secs(300))
        .build().map_err(|_| io::Error::other("cannot initialize HTTPS client"))?;
    let response = client.get(url).send().map_err(|e| {
        if e.is_timeout() { io::Error::new(io::ErrorKind::TimedOut, "HTTPS timeout") }
        else if e.is_connect() { io::Error::new(io::ErrorKind::ConnectionAborted, "HTTPS connection failed") }
        else { io::Error::other("HTTPS request failed") }
    })?;
    if response.status() != reqwest::StatusCode::OK {
        return Err(io::Error::other("unexpected HTTP status"));
    }
    if response.content_length().is_some_and(|n| n > limit) {
        return Err(invalid("artifact exceeds limit"));
    }
    install_verified(response, directory, name, digest, limit)
}

/// A batch uses the same trusted host policy for every request.
pub struct Job<'a> {
    pub url: &'a str,
    pub name: &'a str,
    pub digest: &'a str,
    pub limit: u64,
}
pub fn download_batch(jobs: &[Job<'_>], hosts: &[&str], directory: &Path, workers: usize) -> Vec<io::Result<PathBuf>> {
    crate::batch::parallel(jobs, workers, |j| crate::batch::retry(|| download(j.url, hosts, directory, j.name, j.digest, j.limit)))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn rejects_unapproved_origins() {
        let hosts = ["cdn.modrinth.com"];
        assert!(approved(&Url::parse("https://cdn.modrinth.com/a.jar").unwrap(), &hosts));
        for url in ["http://cdn.modrinth.com/a", "https://cdn.modrinth.com.evil.test/a", "https://cdn.modrinth.com@evil.test/a", "https://user@cdn.modrinth.com/a", "https://cdn.modrinth.com:8443/a", "https://127.0.0.1/a"] {
            assert!(!approved(&Url::parse(url).unwrap(), &hosts));
        }
    }
    #[test]
    fn rejects_before_network_access() {
        let dir = tempfile::tempdir().unwrap();
        assert!(download("http://cdn.modrinth.com/a", &["cdn.modrinth.com"], dir.path(), "a.jar", &"a".repeat(64), 1024).is_err());
        assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 0);
    }
}
