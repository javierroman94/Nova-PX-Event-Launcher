//! Temurin catalog and explicit verified runtime installation.
use reqwest::{blocking::Client, redirect::Policy, Url};
use serde::Deserialize;
use std::{io::{self, Read}, time::Duration};
const MAX: usize = 2*1024*1024;
#[derive(Debug, Deserialize)]
pub struct Release { pub release_name: String, pub binary: Binary, pub version: Version }
#[derive(Debug, Deserialize)]
pub struct Version { pub major: u8 }
#[derive(Debug, Deserialize)]
pub struct Binary {
    pub architecture: String, pub os: String, pub image_type: String, pub jvm_impl: String,
    pub package: Package,
}
#[derive(Debug, Deserialize)]
pub struct Package { pub name: String, pub link: String, pub checksum: String, pub size: u64 }
fn invalid() -> io::Error { io::ErrorKind::InvalidData.into() }
fn platform() -> Option<(&'static str,&'static str)> {
    let os=match std::env::consts::OS {"windows"=>"windows","linux"=>"linux","macos"=>"mac",_=>return None};
    let arch=match std::env::consts::ARCH {"x86_64"=>"x64","aarch64"=>"aarch64","x86"=>"x86",_=>return None};
    Some((os,arch))
}
fn valid_package(p:&Package,major:u8,os:&str)->bool {
    let Ok(u)=Url::parse(&p.link) else {return false;};
    let prefix=format!("/adoptium/temurin{major}-binaries/releases/download/");
    crate::artifact::safe_filename(&p.name) && p.size>0 && p.size<=1024*1024*1024
        && crate::artifact::valid_sha256(&p.checksum)
        && (if os=="windows" {p.name.ends_with(".zip")} else {p.name.ends_with(".tar.gz")})
        && u.scheme()=="https" && u.host_str()==Some("github.com") && u.port_or_known_default()==Some(443)
        && u.username().is_empty() && u.password().is_none() && u.fragment().is_none() && u.query().is_none()
        && u.path().starts_with(&prefix) && u.path().rsplit('/').next()==Some(p.name.as_str())
}
fn parse(bytes:&[u8],major:u8,os:&str,arch:&str)->io::Result<Vec<Release>> {
    if bytes.len()>MAX {return Err(invalid());}
    let items:Vec<Release>=serde_json::from_slice(bytes).map_err(|_|invalid())?;
    if items.len()>128 {return Err(invalid());}
    Ok(items.into_iter().filter(|r|r.version.major==major && r.binary.os==os
        && r.binary.architecture==arch && matches!(r.binary.image_type.as_str(),"jre"|"jdk") && r.binary.jvm_impl=="hotspot"
        && valid_package(&r.binary.package,major,os)).collect())
}
pub fn latest(major:u8)->io::Result<Vec<Release>> {
    if !matches!(major,8|16|17|21|25) {return Err(io::ErrorKind::InvalidInput.into());}
    let (os,arch)=platform().ok_or_else(invalid)?;
    // Temurin 8 legacy Unix archives have incompatible layouts; use native Zulu.
    if major==8 && ((os=="mac"&&arch=="aarch64")||(os=="linux"&&arch=="x64")) {
        return zulu8(os,arch);
    }
    let jre=query(major,os,arch,"jre")?;
    if !jre.is_empty(){return Ok(jre);}
    query(major,os,arch,"jdk")
}
/// Select a full compiler-capable Temurin distribution, never a JRE fallback.
pub fn latest_jdk(major:u8)->io::Result<Vec<Release>>{
    if !matches!(major,17|21|25){return Err(io::ErrorKind::InvalidInput.into());}
    let (os,arch)=platform().ok_or_else(invalid)?;
    query(major,os,arch,"jdk")
}
fn query(major:u8,os:&str,arch:&str,image:&str)->io::Result<Vec<Release>> {
    let mut url=Url::parse(&format!("https://api.adoptium.net/v3/assets/latest/{major}/hotspot")).map_err(|_|invalid())?;
    url.query_pairs_mut().append_pair("architecture",arch).append_pair("os",os)
        .append_pair("image_type",image).append_pair("vendor","eclipse");
    let response=Client::builder().https_only(true).redirect(Policy::none()).no_proxy()
        .connect_timeout(Duration::from_secs(10)).timeout(Duration::from_secs(30))
        .user_agent("NovaPX/2.0-preview").build().map_err(|_|io::Error::other("client"))?
        .get(url).send().map_err(|_|io::Error::other("Adoptium unavailable"))?;
    if response.status()==reqwest::StatusCode::NOT_FOUND {return Ok(Vec::new());}
    if response.status()!=reqwest::StatusCode::OK {return Err(io::Error::other("Adoptium HTTP error"));}
    let mut bytes=Vec::new();
    response.take((MAX+1) as u64).read_to_end(&mut bytes)?;
    Ok(parse(&bytes,major,os,arch)?.into_iter().filter(|r|r.binary.image_type==image).collect())
}

#[derive(Deserialize)]
struct ZuluEntry {name:String,download_url:String,package_uuid:String,java_version:Vec<u32>,availability_type:String}
#[derive(Deserialize)]
struct ZuluDetail {sha256_hash:String}
fn zulu_metadata<T:serde::de::DeserializeOwned>(url:Url)->io::Result<T>{
    let response=Client::builder().https_only(true).redirect(Policy::none()).no_proxy()
        .connect_timeout(Duration::from_secs(10)).timeout(Duration::from_secs(30))
        .user_agent("NovaPX/2.0-preview").build().map_err(|_|io::Error::other("Zulu client"))?
        .get(url).send().map_err(|_|io::Error::other("Zulu metadata unavailable"))?;
    if response.status()!=reqwest::StatusCode::OK{return Err(io::Error::other("Zulu metadata HTTP error"));}
    let mut bytes=Vec::new();
    response.take((MAX+1) as u64).read_to_end(&mut bytes)?;
    if bytes.len()>MAX{return Err(invalid());}
    serde_json::from_slice(&bytes).map_err(|_|invalid())
}
fn zulu_url(name:&str,link:&str,os:&str,arch:&str)->bool {
    let suffix=match (os,arch){("mac","aarch64")=>"-macosx_aarch64.tar.gz",("linux","x64")=>"-linux_x64.tar.gz",_=>return false};
    crate::artifact::safe_filename(name)&&name.starts_with("zulu8.")&&name.contains("-ca-jre8.")&&name.ends_with(suffix)
        && link==format!("https://cdn.azul.com/zulu/bin/{name}")
}
fn zulu8(os:&str,arch:&str)->io::Result<Vec<Release>> {
    let mut url=Url::parse("https://api.azul.com/metadata/v1/zulu/packages/").map_err(|_|invalid())?;
    url.query_pairs_mut().append_pair("java_version","8").append_pair("os",if os=="mac"{"macos"}else{"linux"})
        .append_pair("arch",if arch=="aarch64"{"arm"}else{"x86"}).append_pair("hw_bitness","64")
        .append_pair("java_package_type","jre").append_pair("archive_type","tar.gz")
        .append_pair("javafx_bundled","false").append_pair("release_status","ga")
        .append_pair("availability_types","CA").append_pair("latest","true");
    let entries:Vec<ZuluEntry>=zulu_metadata(url)?;
    if entries.len()>128{return Err(invalid());}
    for e in entries {
        if e.java_version.first()!=Some(&8)||e.availability_type!="CA"||!zulu_url(&e.name,&e.download_url,os,arch)
            ||e.package_uuid.len()!=36||!e.package_uuid.bytes().all(|b|b.is_ascii_hexdigit()||b==b'-'){continue;}
        let detail:ZuluDetail=zulu_metadata(Url::parse(&format!("https://api.azul.com/metadata/v1/zulu/packages/{}",e.package_uuid)).map_err(|_|invalid())?)?;
        if !crate::artifact::valid_sha256(&detail.sha256_hash){return Err(invalid());}
        // A provider digest is mandatory. Zulu size is bounded during download.
        return Ok(vec![Release{release_name:e.name.clone(),version:Version{major:8},binary:Binary{architecture:arch.into(),os:os.into(),image_type:"jre".into(),jvm_impl:"hotspot".into(),package:Package{name:e.name,link:e.download_url,checksum:detail.sha256_hash,size:0}}}]);
    }
    Ok(Vec::new())
}
fn stage_error(stage:&'static str,e:io::Error)->io::Error {
    io::Error::new(e.kind(),format!("{stage}: {e}"))
}
fn asset_redirect(u:&Url)->bool {
    u.scheme()=="https" && u.port_or_known_default()==Some(443)
        && u.username().is_empty() && u.password().is_none() && u.fragment().is_none()
        && matches!(u.host_str(),Some("release-assets.githubusercontent.com"|"objects.githubusercontent.com"))
}
/// Install a selected release in a private, exclusively controlled root.
/// The provider checksum protects integrity, not against provider compromise.
pub fn install(release:&Release,root:&std::path::Path)->io::Result<crate::java::Runtime> {
    use std::fs;
    let (os,arch)=platform().ok_or_else(invalid)?;
    let major=release.version.major;
    let b=&release.binary;
    let p=&b.package;
    let zulu=major==8 && p.size==0 && zulu_url(&p.name,&p.link,os,arch) && crate::artifact::valid_sha256(&p.checksum);
    if !matches!(major,8|16|17|21|25) || b.os!=os || b.architecture!=arch
        || !matches!(b.image_type.as_str(),"jre"|"jdk") || b.jvm_impl!="hotspot" || (!zulu && !valid_package(p,major,os)) {
        return Err(invalid());
    }
    let id=format!("{}-{}-{}-{}-{}",if zulu {"zulu"}else{"temurin"},major,os,arch,p.checksum.to_ascii_lowercase());
    let dest=root.join(id);
    match fs::symlink_metadata(&dest) {
        Ok(_)=>return Err(io::ErrorKind::AlreadyExists.into()),
        Err(e) if e.kind()==io::ErrorKind::NotFound=>(),
        Err(e)=>return Err(e),
    }
    let download=tempfile::tempdir_in(root)?;
    let limit=if zulu {1024*1024*1024} else {p.size};
    let client=Client::builder().https_only(true).no_proxy()
        .redirect(Policy::custom(|a| {
            if a.previous().len()<=3 && asset_redirect(a.url()) {a.follow()} else {a.error("unapproved asset redirect")}
        }))
        .connect_timeout(Duration::from_secs(15)).timeout(Duration::from_secs(300))
        .user_agent("NovaPX/2.0-preview").build().map_err(|_|io::Error::other("client"))?;
    let response=client.get(&p.link).header(reqwest::header::ACCEPT_ENCODING,"identity")
        .send().map_err(|_|io::Error::other("Temurin download failed"))?;
    if response.status()!=reqwest::StatusCode::OK
        || response.content_length().is_some_and(|n|n>limit||(!zulu&&n!=p.size))
        || response.headers().get(reqwest::header::CONTENT_ENCODING).is_some_and(|v|v.as_bytes()!=b"identity") {
        return Err(io::Error::new(io::ErrorKind::InvalidData,format!("download response status={} length={:?}",response.status(),response.content_length())));
    }
    let path=crate::install::install_verified(response,download.path(),&p.name,&p.checksum,limit).map_err(|e|stage_error("checksum",e))?;
    if !zulu && fs::metadata(&path)?.len()!=p.size {return Err(invalid());}
    let stage=crate::archive::extract(&path,root).map_err(|e|stage_error("archive extraction",e))?;
    let mut entries=fs::read_dir(stage.path())?;
    let wrapper=entries.next().ok_or_else(invalid)??;
    if entries.next().is_some() || !wrapper.file_type()?.is_dir() {return Err(io::Error::new(io::ErrorKind::InvalidData,"unexpected archive root"));}
    let base=wrapper.path();
    let relative=if os=="mac" && base.join("Contents/Home").is_dir() {std::path::Path::new("Contents/Home")} else {std::path::Path::new("")};
    if crate::java::inspect_home(&base.join(relative)).map_err(|e|stage_error("runtime metadata",e))?.major!=major {return Err(invalid());}
    match fs::symlink_metadata(&dest) {
        Ok(_)=>return Err(io::ErrorKind::AlreadyExists.into()),
        Err(e) if e.kind()==io::ErrorKind::NotFound=>(),
        Err(e)=>return Err(e),
    }
    fs::rename(&base,&dest)?;
    crate::java::inspect_home(&dest.join(relative))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn restricts_asset_redirects() {
        assert!(asset_redirect(&Url::parse("https://release-assets.githubusercontent.com/a?sig=test").unwrap()));
        for u in ["http://release-assets.githubusercontent.com/a","https://release-assets.githubusercontent.com.evil.test/a","https://user@objects.githubusercontent.com/a","https://objects.githubusercontent.com:8443/a"] {assert!(!asset_redirect(&Url::parse(u).unwrap()));}
    }
    #[test] fn filters_platform_and_package_origin() {
        let data=serde_json::json!([{"release_name":"jdk-21-test","version":{"major":21},"binary":{"architecture":"x64","os":"linux","image_type":"jre","jvm_impl":"hotspot","package":{"name":"test.tar.gz","link":"https://github.com/adoptium/temurin21-binaries/releases/download/test/test.tar.gz","checksum":"a".repeat(64),"size":100}}}]);
        let bytes=serde_json::to_vec(&data).unwrap();
        assert_eq!(parse(&bytes,21,"linux","x64").unwrap().len(),1);
        assert!(parse(&bytes,21,"linux","aarch64").unwrap().is_empty());
        let mut p=parse(&bytes,21,"linux","x64").unwrap().remove(0).binary.package;
        p.link="https://github.com.evil.test/adoptium/temurin21-binaries/releases/download/test/test.tar.gz".into();
        assert!(!valid_package(&p,21,"linux"));
    }
}
