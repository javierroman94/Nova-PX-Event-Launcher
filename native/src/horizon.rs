//! Pinned external Horizon client artifacts. No game assets or automatic execution.
//! Pins reviewed from upstream release metadata; not an upstream signature check.
use std::{io, path::Path, time::Duration};
use reqwest::{blocking::Client,redirect::Policy,Url};

pub const TAG:&str="v0.2.97";
pub const GAME:&str="26.3";
pub(crate) const SESSION_BUILD:&str="nightly-2026-11-22-f1bb66f";
#[derive(Debug,Clone,Copy,PartialEq,Eq)]
pub struct Asset {pub name:&'static str,pub size:u64,pub sha256:&'static str}

pub(crate) fn session_asset()->io::Result<Asset>{
    if !cfg!(all(windows,target_arch="x86_64")){return Err(io::ErrorKind::Unsupported.into());}
    Ok(Asset{name:"horizon-windows-x64.zip",size:79890647,
        sha256:"479c3b70c2a7f2b83b86489d6686d6ce5a9dad7334ac3349eb383c6d637adfe5"})
}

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
/// Install an independently reverified archive into an isolated immutable-by-policy
/// runtime directory. The root must be private and exclusively controlled.
/// This does not authorize execution or verify individual files after installation.
pub fn install(archive:&Path,root:&Path,consent:bool)->io::Result<std::path::PathBuf>{
    if !consent{return Err(io::ErrorKind::PermissionDenied.into());}
    let asset=asset_for(std::env::consts::OS,std::env::consts::ARCH).ok_or(io::ErrorKind::Unsupported)?;
    install_pinned(archive,root,asset,TAG)
}

pub(crate) fn install_pinned(archive:&Path,root:&Path,a:Asset,tag:&str)->io::Result<std::path::PathBuf>{
    use std::fs;
    if !fs::symlink_metadata(root)?.is_dir(){return Err(invalid());}
    let meta=fs::symlink_metadata(archive)?;
    if !meta.is_file()||meta.len()!=a.size{return Err(invalid());}
    let verified=tempfile::tempdir_in(root)?;
    let copy=crate::install::install_verified(fs::File::open(archive)?,verified.path(),a.name,a.sha256,a.size)?;
    if fs::metadata(&copy)?.len()!=a.size{return Err(invalid());}
    let id=format!("horizon-{tag}-{}-{}-{}",std::env::consts::OS,std::env::consts::ARCH,a.sha256);
    let dest=root.join(id);
    match fs::symlink_metadata(&dest){
        Ok(_)=>return Err(io::ErrorKind::AlreadyExists.into()),
        Err(e) if e.kind()==io::ErrorKind::NotFound=>(),
        Err(e)=>return Err(e),
    }
    let stage=crate::archive::extract(&copy,root)
        .map_err(|e|io::Error::new(e.kind(),format!("Horizon extraction: {e}")))?;
    let entries=fs::read_dir(stage.path())?.collect::<Result<Vec<_>,_>>()?;
    if entries.is_empty(){return Err(invalid());}
    // Preserve the upstream directory layout verbatim. No executable discovery
    // by guessed filename, no launch permission, no import of Minecraft assets.
    for entry in &entries{
        let kind=entry.file_type()?;
        if !kind.is_file()&&!kind.is_dir(){return Err(invalid());}
    }
    // Exclusive ownership of root is required; don't replace an existing runtime.
    if fs::symlink_metadata(&dest).is_ok(){return Err(io::ErrorKind::AlreadyExists.into());}
    fs::rename(stage.path(),&dest)?;
    Ok(dest)
}
// Resolve only the two expected executables inside the verified package.
// Reject symlinks and alternate executable names before the process probe.
pub(crate) fn probe_executable(folder:&Path,name:&str)->io::Result<std::path::PathBuf>{
    if !matches!(name,"horizon-client"|"horizon-client.exe"|"horizon-prepare"|"horizon-prepare.exe"){
        return Err(invalid());
    }
    let base=std::fs::canonicalize(folder)?;
    if !std::fs::symlink_metadata(folder)?.is_dir(){return Err(invalid());}
    let path=base.join(name);
    if !std::fs::symlink_metadata(&path)?.is_file(){return Err(invalid());}
    let resolved=std::fs::canonicalize(&path)?;
    if resolved!=path||resolved.parent()!=Some(base.as_path()){return Err(invalid());}
    Ok(resolved)
}

/// Probe the official client in a fresh private installation, never a path
/// provided by an imported profile. No world, account or asset preparation.
pub fn smoke_client(archive:&Path,root:&Path,consent:bool)->io::Result<()>{
    if !consent{return Err(io::ErrorKind::PermissionDenied.into());}
    let workspace=tempfile::tempdir_in(root)?;
    let runtime_root=workspace.path().join("runtime");
    let instance=workspace.path().join("instance");
    std::fs::create_dir(&runtime_root)?;
    std::fs::create_dir(&instance)?;
    let installed=install(archive,&runtime_root,true)?;
    let a=asset_for(std::env::consts::OS,std::env::consts::ARCH).ok_or(io::ErrorKind::Unsupported)?;
    let wrapper=a.name.strip_suffix(".tar.gz").or_else(||a.name.strip_suffix(".zip")).ok_or_else(invalid)?;
    let folder=installed.join(wrapper);
    if !std::fs::symlink_metadata(&folder)?.is_dir(){return Err(invalid());}
    let executable=probe_executable(&folder,if cfg!(windows){"horizon-client.exe"}else{"horizon-client"})?;
    // The official preparer must also start before the resource workflow is enabled.
    let prepared_exe=probe_executable(&folder,if cfg!(windows){"horizon-prepare.exe"}else{"horizon-prepare"})?;
    if !std::fs::symlink_metadata(folder.join("research-lock.json"))?.is_file(){return Err(invalid());}
    let exporters=folder.join("exporters");
    if !std::fs::symlink_metadata(&exporters)?.is_dir()||!std::fs::symlink_metadata(exporters.join("manifest.json"))?.is_file(){return Err(invalid());}
    let status=crate::process::probe(&prepared_exe,&std::fs::canonicalize(&instance)?,&["--help"],Duration::from_secs(30))?;
    if !status.success(){return Err(io::Error::other("Horizon preparer probe failed"));}
    println!("NOVA_HORIZON_PREPARE_PROBE PASS");
    let status=crate::process::probe(&executable,&std::fs::canonicalize(&instance)?,&["--help"],Duration::from_secs(30))?;
    if !status.success(){return Err(io::Error::other("Horizon client probe failed"));}
    Ok(())
}
#[cfg(test)]
mod tests{
    use super::*;
    #[test] fn probe_accepts_only_expected_regular_files(){
        let dir=tempfile::tempdir().unwrap();
        let root=dir.path().canonicalize().unwrap();
        let name=if cfg!(windows){"horizon-client.exe"}else{"horizon-client"};
        let file=root.join(name);
        assert!(probe_executable(&root,name).is_err());
        std::fs::write(&file,b"fixture").unwrap();
        assert_eq!(probe_executable(&root,name).unwrap(),file);
        assert!(probe_executable(&root,"../other").is_err());
        assert!(probe_executable(&root,"other").is_err());
        std::fs::remove_file(&file).unwrap();
        std::fs::create_dir(&file).unwrap();
        assert!(probe_executable(&root,name).is_err());
        #[cfg(unix)]
        {
            std::fs::remove_dir(&file).unwrap();
            let target=root.join("other");
            std::fs::write(&target,b"fixture").unwrap();
            std::os::unix::fs::symlink(&target,&file).unwrap();
            assert!(probe_executable(&root,name).is_err());
        }
    }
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
    #[test] fn rejects_unverified_archive_before_extraction(){
        let dir=tempfile::tempdir().unwrap();
        let path=dir.path().join("bad.zip");
        std::fs::write(&path,b"not a verified archive").unwrap();
        assert_eq!(install(&path,dir.path(),false).unwrap_err().kind(),io::ErrorKind::PermissionDenied);
        assert!(install(&path,dir.path(),true).is_err());
        assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(),1);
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
