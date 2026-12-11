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

// Resume only within this invocation. A private temporary file is removed on exit.
fn strong_etag(value: &str) -> bool {
    value.len() >= 2 && value.len() <= 512 && value.starts_with('"') && value.ends_with('"')
        && value.as_bytes()[1..value.len()-1].iter().all(|b| (0x21..=0x7e).contains(b) && *b != b'"')
}
fn complete_range(value: &str, offset: u64, total: u64) -> bool {
    total > offset && value == format!("bytes {}-{}/{}", offset, total-1, total)
}
/// Bounded retry/resume in one process; verifies the complete artifact before repair.
pub fn download_resumable(url: &str, hosts: &[&str], directory: &Path, name: &str, digest: &str, limit: u64) -> io::Result<PathBuf> {
    if !safe_filename(name) || !valid_sha256(digest) || limit == 0 || !directory.is_dir() {
        return Err(invalid("invalid artifact parameters"));
    }
    let url = Url::parse(url).map_err(|_| invalid("invalid URL"))?;
    if !approved(&url, hosts) { return Err(invalid("unapproved HTTPS origin")); }
    if crate::repair::inspect(directory, name, digest, limit)? == crate::repair::Integrity::Valid {
        return Ok(directory.join(name));
    }
    let client = Client::builder().https_only(true).redirect(Policy::none()).no_proxy()
        .connect_timeout(Duration::from_secs(15)).timeout(Duration::from_secs(300))
        .build().map_err(|_| io::Error::other("cannot initialize HTTPS client"))?;
    resume_with_client(&client,url,directory,name,digest,limit)
}
// Private transport seam: production always validates HTTPS before entering.
fn resume_with_client(client:&Client,url:Url,directory:&Path,name:&str,digest:&str,limit:u64)->io::Result<PathBuf> {
    use reqwest::header::{ACCEPT_ENCODING, CONTENT_ENCODING, CONTENT_RANGE, ETAG, IF_RANGE, RANGE};
    use std::io::{Read, Seek, SeekFrom, Write};
    let mut stage = tempfile::tempfile_in(directory)?;
    let mut offset = 0u64;
    let mut expected: Option<u64> = None;
    let mut validator: Option<String> = None;
    for attempt in 0..3 {
        if attempt > 0 { std::thread::sleep(Duration::from_millis(200 * attempt)); }
        let resume = offset > 0 && expected.is_some_and(|n| offset < n) && validator.is_some();
        if !resume {
            stage.set_len(0)?;
            stage.seek(SeekFrom::Start(0))?;
            offset = 0;
        }
        let mut request = client.get(url.clone()).header(ACCEPT_ENCODING, "identity");
        if resume {
            request = request.header(RANGE, format!("bytes={offset}-"))
                .header(IF_RANGE, validator.as_deref().unwrap());
        }
        let mut response = match request.send() {
            Ok(r) => r,
            Err(e) if e.is_timeout() || e.is_connect() => continue,
            Err(_) => return Err(io::Error::other("HTTPS request failed")),
        };
        if response.headers().get(CONTENT_ENCODING).is_some_and(|v| v.as_bytes() != b"identity") {
            return Err(invalid("unexpected content encoding"));
        }
        let tag = response.headers().get(ETAG).and_then(|v| v.to_str().ok())
            .filter(|v| strong_etag(v)).map(str::to_owned);
        match response.status() {
            reqwest::StatusCode::OK => {
                stage.set_len(0)?;
                stage.seek(SeekFrom::Start(0))?;
                offset = 0;
                expected = response.content_length();
                validator = tag;
                if expected.is_some_and(|n| n > limit) { return Err(invalid("artifact exceeds limit")); }
            }
            reqwest::StatusCode::PARTIAL_CONTENT if resume => {
                let total = expected.unwrap();
                let range = response.headers().get(CONTENT_RANGE).and_then(|v| v.to_str().ok()).unwrap_or("");
                if tag != validator || !complete_range(range, offset, total)
                    || response.content_length().is_some_and(|n| n != total-offset) {
                    return Err(invalid("invalid resume response"));
                }
            }
            _ => return Err(io::Error::other("unexpected HTTP status")),
        }
        let mut buf = [0u8; 65536];
        loop {
            match response.read(&mut buf) {
                Ok(0) => {
                    if expected.is_some_and(|n| n != offset) { break; }
                    stage.seek(SeekFrom::Start(0))?;
                    return crate::repair::repair(stage, directory, name, digest, limit);
                }
                Ok(n) => {
                    offset = offset.checked_add(n as u64).ok_or(io::ErrorKind::InvalidData)?;
                    if offset > limit || expected.is_some_and(|total| offset > total) {
                        return Err(invalid("artifact exceeds declared size"));
                    }
                    stage.write_all(&buf[..n])?;
                }
                Err(e) if matches!(e.kind(), io::ErrorKind::InvalidData | io::ErrorKind::PermissionDenied) => return Err(e),
                Err(_) => break,
            }
        }
    }
    Err(io::Error::new(io::ErrorKind::UnexpectedEof, "download interrupted after three attempts"))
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
    fn resumes_after_interrupted_http_body() {
        use std::{net::{TcpListener,TcpStream},io::{Read,Write}};
        use sha2::{Digest,Sha256};
        fn request(stream:&mut TcpStream)->String {
            // Accepted sockets may inherit O_NONBLOCK on Darwin when the
            // listener is nonblocking. A read timeout does not clear that flag.
            stream.set_nonblocking(false).unwrap();
            stream.set_read_timeout(Some(Duration::from_secs(5))).unwrap();
            stream.set_write_timeout(Some(Duration::from_secs(5))).unwrap();
            let mut bytes=Vec::new();
            while !bytes.ends_with(b"\r\n\r\n") && bytes.len()<8192 {
                let mut b=[0];stream.read_exact(&mut b).unwrap();bytes.push(b[0]);
            }
            String::from_utf8(bytes).unwrap().to_ascii_lowercase()
        }
        let listener=TcpListener::bind("127.0.0.1:0").unwrap();
        let addr=listener.local_addr().unwrap();
        let server=std::thread::spawn(move||{
            let (mut first,_)=listener.accept().unwrap();
            assert!(!request(&mut first).contains("range: bytes="));
            first.write_all(b"HTTP/1.1 200 OK\r\nContent-Length: 10\r\nETag: \"v1\"\r\nConnection: close\r\n\r\nabc").unwrap();
            drop(first);
            listener.set_nonblocking(true).unwrap();
            let deadline=std::time::Instant::now()+Duration::from_secs(8);
            let mut second=loop {
                match listener.accept(){
                    Ok((s,_))=>break s,
                    Err(e) if e.kind()==io::ErrorKind::WouldBlock && std::time::Instant::now()<deadline=>std::thread::sleep(Duration::from_millis(10)),
                    Err(e)=>panic!("no resume request: {e}")
                }
            };
            let req=request(&mut second);
            assert!(req.contains("range: bytes=3-"),"{req}");
            assert!(req.contains("if-range: \"v1\""),"{req}");
            second.write_all(b"HTTP/1.1 206 Partial Content\r\nContent-Length: 7\r\nContent-Range: bytes 3-9/10\r\nETag: \"v1\"\r\nConnection: close\r\n\r\ndefghij").unwrap();
        });
        let root=tempfile::tempdir().unwrap();
        let digest=format!("{:x}",Sha256::digest(b"abcdefghij"));
        let client=Client::builder().no_proxy().redirect(Policy::none()).timeout(Duration::from_secs(5)).build().unwrap();
        let result=resume_with_client(&client,Url::parse(&format!("http://{addr}/file")).unwrap(),root.path(),"test.jar",&digest,10);
        server.join().unwrap();
        assert_eq!(std::fs::read(result.unwrap()).unwrap(),b"abcdefghij");
    }
    #[test]
    fn resume_validators() {
        assert!(strong_etag("\"abc\""));
        assert!(!strong_etag("W/\"abc\""));
        assert!(!strong_etag("\"a b\""));
        assert!(complete_range("bytes 3-9/10",3,10));
        assert!(!complete_range("bytes 2-9/10",3,10));
        assert!(!complete_range("bytes 3-8/10",3,10));
        assert!(!complete_range("bytes 3-9/*",3,10));
    }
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
