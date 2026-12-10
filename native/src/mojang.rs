//! Official vanilla metadata, read-only. No account or game execution.
//! Initial scope: modern release 1.21.11, host-specific ordinary libraries.
//! Native extraction, feature-dependent launch rules and assets are separate.
use std::{collections::BTreeSet,io::{self,Read},time::Duration};
use reqwest::{blocking::Client,redirect::Policy,Url};
use serde::Deserialize;
const INDEX:&str="https://piston-meta.mojang.com/mc/game/version_manifest_v2.json";
const VERSION:&str="1.21.11";
const LIMIT:u64=8*1024*1024;
fn invalid()->io::Error{io::ErrorKind::InvalidData.into()}
fn sha1(s:&str)->bool{s.len()==40&&s.bytes().all(|b|b.is_ascii_hexdigit()&&!b.is_ascii_uppercase())}
fn trusted(raw:&str,host:&str)->bool{
    Url::parse(raw).is_ok_and(|u|u.scheme()=="https"&&u.host_str()==Some(host)&&u.port_or_known_default()==Some(443)
        &&u.username().is_empty()&&u.password().is_none()&&u.fragment().is_none()&&u.query().is_none())
}
fn client()->io::Result<Client>{
    Client::builder().https_only(true).no_proxy().redirect(Policy::none())
        .connect_timeout(Duration::from_secs(10)).timeout(Duration::from_secs(60))
        .user_agent("NovaPX/2.0-preview").build().map_err(|_|io::Error::other("Mojang HTTP client"))
}
fn fetch(c:&Client,url:&str,host:&str)->io::Result<Vec<u8>>{
    if !trusted(url,host){return Err(invalid());}
    let response=c.get(url).header(reqwest::header::ACCEPT_ENCODING,"identity").send()
        .map_err(|_|io::Error::other("Mojang metadata request"))?;
    if response.status()!=reqwest::StatusCode::OK||response.content_length().is_some_and(|n|n>LIMIT)
        ||response.headers().get(reqwest::header::CONTENT_ENCODING).is_some_and(|v|v.as_bytes()!=b"identity"){
        return Err(invalid());
    }
    let mut data=Vec::new();
    response.take(LIMIT+1).read_to_end(&mut data)?;
    if data.len() as u64>LIMIT{return Err(invalid());}
    Ok(data)
}
fn digest(bytes:&[u8])->String{
    ring::digest::digest(&ring::digest::SHA1_FOR_LEGACY_USE_ONLY,bytes).as_ref().iter()
        .map(|b|format!("{b:02x}")).collect()
}
#[derive(Deserialize)]
struct Index{versions:Vec<VersionEntry>}
#[derive(Deserialize)]
struct VersionEntry{id:String,#[serde(rename="type")] kind:String,url:String,sha1:String}
#[derive(Debug,Clone,Deserialize)]
pub struct Artifact{pub url:String,pub sha1:String,pub size:u64,#[serde(default)] pub path:Option<String>}
#[derive(Deserialize)]
struct Downloads{client:Artifact}
#[derive(Deserialize)]
struct JavaVersion{#[serde(rename="majorVersion")] major:u8}
#[derive(Deserialize)]
struct LibraryDownloads{artifact:Option<Artifact>,#[serde(default)] classifiers:serde_json::Map<String,serde_json::Value>}
#[derive(Deserialize)]
struct Rule{action:String,os:Option<OsRule>,features:Option<serde_json::Value>}
#[derive(Deserialize)]
struct OsRule{name:Option<String>,arch:Option<String>,version:Option<String>}
#[derive(Deserialize)]
struct Library{
    name:String,downloads:LibraryDownloads,#[serde(default)] rules:Vec<Rule>,
    #[serde(default)] natives:serde_json::Map<String,serde_json::Value>,
}
#[derive(Deserialize)]
struct Manifest{
    id:String,#[serde(rename="type")] kind:String,#[serde(rename="mainClass")] main_class:String,
    #[serde(rename="javaVersion")] java:JavaVersion,downloads:Downloads,libraries:Vec<Library>,
    #[serde(rename="assetIndex")] asset_index:Artifact,
}
#[derive(Debug)]
pub struct VanillaPlan{
    pub version:String,pub main_class:String,pub java_major:u8,
    pub client:Artifact,pub libraries:Vec<Artifact>,pub asset_index:Artifact,
}
fn path_ok(path:&str)->bool{
    path.len()<=512&&path.split('/').count()<=16&&path.split('/').all(crate::artifact::safe_filename)
}
fn artifact_ok(a:&Artifact,host:&str,limit:u64)->bool{
    trusted(&a.url,host)&&sha1(&a.sha1)&&(1..=limit).contains(&a.size)
}
fn allowed(rules:&[Rule],os:&str,arch:&str)->io::Result<bool>{
    if rules.len()>32{return Err(invalid());}
    if rules.is_empty(){return Ok(true);}
    let mut allow=false;
    for r in rules{
        if !matches!(r.action.as_str(),"allow"|"disallow"){return Err(invalid());}
        // Feature and regex predicates are not silently interpreted.
        if r.features.is_some()||r.os.as_ref().is_some_and(|o|o.version.is_some()){
            return Err(io::ErrorKind::Unsupported.into());
        }
        let matches=r.os.as_ref().is_none_or(|o|
            o.name.as_deref().is_none_or(|n|n==os)&&
            o.arch.as_deref().is_none_or(|a|a==arch));
        if matches{allow=r.action=="allow";}
    }
    Ok(allow)
}
fn parse(bytes:&[u8],os:&str,arch:&str)->io::Result<VanillaPlan>{
    if bytes.len() as u64>LIMIT{return Err(invalid());}
    let m:Manifest=serde_json::from_slice(bytes).map_err(|_|invalid())?;
    if m.id!=VERSION||m.kind!="release"||m.java.major!=21||m.main_class!="net.minecraft.client.main.Main"
        ||m.libraries.len()>512||!artifact_ok(&m.downloads.client,"piston-data.mojang.com",512*1024*1024)
        ||!artifact_ok(&m.asset_index,"piston-meta.mojang.com",LIMIT){return Err(invalid());}
    let mut seen=BTreeSet::new();
    let mut libraries=Vec::new();
    for l in m.libraries{
        if l.name.len()>256{return Err(invalid());}
        if !allowed(&l.rules,os,arch)?{continue;}
        if !l.natives.is_empty()||!l.downloads.classifiers.is_empty(){
            return Err(io::ErrorKind::Unsupported.into());
        }
        let a=l.downloads.artifact.ok_or_else(invalid)?;
        let p=a.path.as_deref().filter(|p|path_ok(p)&&p.ends_with(".jar")).ok_or_else(invalid)?;
        if !artifact_ok(&a,"libraries.minecraft.net",512*1024*1024)
            ||!seen.insert(p.to_ascii_lowercase()){return Err(invalid());}
        let url=Url::parse(&a.url).map_err(|_|invalid())?;
        if url.path()!=format!("/{p}"){return Err(invalid());}
        libraries.push(a);
    }
    if libraries.is_empty(){return Err(invalid());}
    Ok(VanillaPlan{version:m.id,main_class:m.main_class,java_major:m.java.major,client:m.downloads.client,libraries,asset_index:m.asset_index})
}
/// Resolve official release metadata and verify the version JSON against the
/// SHA-1 in the official HTTPS index. This is not a signature or entitlement.
pub fn resolve()->io::Result<VanillaPlan>{
    let (os,arch)=match (std::env::consts::OS,std::env::consts::ARCH){
        ("windows","x86_64")=>("windows","x86_64"),
        ("linux","x86_64")=>("linux","x86_64"),
        ("macos","aarch64")=>("osx","arm64"),
        _=>return Err(io::ErrorKind::Unsupported.into()),
    };
    let c=client()?;
    let data=fetch(&c,INDEX,"piston-meta.mojang.com")?;
    let index:Index=serde_json::from_slice(&data).map_err(|_|invalid())?;
    if index.versions.len()>10000{return Err(invalid());}
    let mut found=index.versions.into_iter().filter(|v|v.id==VERSION&&v.kind=="release");
    let entry=found.next().ok_or(io::ErrorKind::NotFound)?;
    if found.next().is_some()||!sha1(&entry.sha1){return Err(invalid());}
    let bytes=fetch(&c,&entry.url,"piston-meta.mojang.com")?;
    if digest(&bytes)!=entry.sha1{return Err(invalid());}
    parse(&bytes,os,arch)
}
#[cfg(test)]
mod tests{
    use super::*;
    #[test] fn rejects_unsafe_paths_and_hosts(){
        assert!(path_ok("org/example/lib/1.0/lib-1.0.jar"));
        for p in ["../a.jar","/a.jar","C:/a.jar","a//b.jar","a/CON.jar","a\\b.jar"]{assert!(!path_ok(p));}
        assert!(trusted("https://libraries.minecraft.net/a.jar","libraries.minecraft.net"));
        assert!(!trusted("https://libraries.minecraft.net.evil.test/a.jar","libraries.minecraft.net"));
        assert_eq!(digest(b"abc"),"a9993e364706816aba3e25717850c26c9cd0d89d");
    }
    #[test] fn rule_order_and_unsupported_predicates(){
        let rules:Vec<Rule>=serde_json::from_str(r#"[{"action":"allow"},{"action":"disallow","os":{"name":"windows"}}]"#).unwrap();
        assert!(!allowed(&rules,"windows","x86_64").unwrap());
        assert!(allowed(&rules,"linux","x86_64").unwrap());
        let rules:Vec<Rule>=serde_json::from_str(r#"[{"action":"allow","features":{"demo":true}}]"#).unwrap();
        assert!(allowed(&rules,"linux","x86_64").is_err());
    }
}
