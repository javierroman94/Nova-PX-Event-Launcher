//! Pinned external Horizon client artifacts. No game assets or automatic execution.
//! Pins reviewed from upstream release metadata; not an upstream signature check.
use std::{io, path::Path, time::Duration};
use reqwest::{blocking::Client,redirect::Policy,Url};

pub const TAG:&str="v0.2.97";
pub const GAME:&str="26.3";
#[derive(Debug,Clone,Copy,PartialEq,Eq)]
pub struct Asset {pub name:&'static str,pub size:u64,pub sha256:&'static str}

pub fn asset_for(os:&str,arch:&str)->Option<Asset>{
    let (name,size,sha256)=match (os,arch){
        ("linux","x86_64")=>("horizon-linux-x86_64.tar.gz",33468900,"16e62f7a9ac95d6be788e92cd5fb50a569926d2378531a4e0ea3a07337b79c11"),
        ("macos","aarch64")=>("horizon-macos-arm64.zip",29490171,"587fb8a653324e6f1b3bf59f1f2227ad99201ccaaf3f31024db25ccd4f37c63e"),
        ("windows","x86_64")=>("horizon-windows-x64.zip",31775574,"29d3cef224aecdafea314cf6a3acb5caf8228edef9a3c5d73a0b4fe3b2696fca"),
        _=>return None,
    };
    Some(Asset{name,size,sha256})
}
fn invalid()->io::Error{io::ErrorKind::InvalidData.into()}
fn redirect_ok(url:&Url)->bool{
    url.scheme()=="https"&&url.port_or_known_default()==Some(443)
        &&url.username().is_empty()&&url.password().is_none()&&url.fragment().is_none()
        &&matches!(url.host_str(),Some("release-assets.githubusercontent.com"|"objects.githubusercontent.com"))
}
/// Download the pinned client archive into a caller-controlled private directory.
/// Explicit consent is required. No automatic update, unpack or execution.
pub fn download(root:&Path,consent:bool)->io::Result<std::path::PathBuf>{
    if !consent{return Err(io::ErrorKind::PermissionDenied.into());}
    let a=asset_for(std::env::consts::OS,std::env::consts::ARCH).ok_or(io::ErrorKind::Unsupported)?;
    let url=format!("https://github.com/horizon-rust/horizon/releases/download/{TAG}/{}",a.name);
    let client=Client::builder().https_only(true).no_proxy()
        .redirect(Policy::custom(|r|if r.previous().len()<=3&&redirect_ok(r.url()){r.follow()}else{r.error("unapproved Horizon redirect")}))
        .connect_timeout(Duration::from_secs(15)).timeout(Duration::from_secs(300))
        .user_agent("NovaPX/2.0-preview").build().map_err(|_|io::Error::other("Horizon client"))?;
    let response=client.get(url).header(reqwest::header::ACCEPT_ENCODING,"identity").send().map_err(|_|io::Error::other("Horizon download failed"))?;
    if response.status()!=reqwest::StatusCode::OK
        ||response.content_length().is_some_and(|n|n!=a.size)
        ||response.headers().get(reqwest::header::CONTENT_ENCODING).is_some_and(|v|v.as_bytes()!=b"identity"){
        return Err(invalid());
    }
    // Verify exact length before publishing in the destination.
    let stage=tempfile::tempdir_in(root)?;
    let file=crate::install::install_verified(response,stage.path(),a.name,a.sha256,a.size)?;
    if std::fs::metadata(&file)?.len()!=a.size{return Err(invalid());}
    crate::install::install_verified(std::fs::File::open(file)?,root,a.name,a.sha256,a.size)
}
#[cfg(test)]
mod tests{
    use super::*;
    #[test] fn only_pinned_client_platforms(){
        for (os,arch) in [("windows","x86_64"),("linux","x86_64"),("macos","aarch64")]{
            let a=asset_for(os,arch).unwrap();
            assert!(crate::artifact::safe_filename(a.name));
            assert!(crate::artifact::valid_sha256(a.sha256));
            assert!(a.size>0&&a.size<100*1024*1024);
            assert!(!a.name.contains("server"));
        }
        assert!(asset_for("windows","aarch64").is_none());
        assert!(asset_for("macos","x86_64").is_none());
    }
    #[test] fn rejects_redirects_and_requires_consent(){
        let dir=tempfile::tempdir().unwrap();
        assert_eq!(download(dir.path(),false).unwrap_err().kind(),io::ErrorKind::PermissionDenied);
        assert!(redirect_ok(&Url::parse("https://release-assets.githubusercontent.com/file?sig=test").unwrap()));
        for url in ["https://release-assets.githubusercontent.com.evil.test/file","http://objects.githubusercontent.com/file","https://user@objects.githubusercontent.com/file","https://objects.githubusercontent.com:8443/file"]{
            assert!(!redirect_ok(&Url::parse(url).unwrap()));
        }
    }
}
