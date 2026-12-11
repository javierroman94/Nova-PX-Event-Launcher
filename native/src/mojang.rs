//! Official vanilla metadata and verified library cache. No account or game execution.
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

// Mojang supplies SHA-1 for these artifacts. Compatibility integrity only,
// not an independent signature. Never feed these digests into the SHA-256 cache.
const FILE_LIMIT:u64=512*1024*1024;
const TOTAL_LIMIT:u64=2*1024*1024*1024;
fn matches_artifact(path:&std::path::Path,a:&Artifact)->io::Result<bool>{
    use ring::digest::{Context,SHA1_FOR_LEGACY_USE_ONLY};
    let meta=match std::fs::symlink_metadata(path){
        Ok(m)=>m,Err(e) if e.kind()==io::ErrorKind::NotFound=>return Ok(false),Err(e)=>return Err(e),
    };
    if !meta.is_file(){return Err(invalid());}
    if meta.len()!=a.size{return Ok(false);}
    let mut reader=std::fs::File::open(path)?.take(a.size+1);
    let mut hash=Context::new(&SHA1_FOR_LEGACY_USE_ONLY);
    let mut buffer=[0u8;65536];
    let mut total=0u64;
    loop{
        let n=reader.read(&mut buffer)?;
        if n==0{break;}
        total+=n as u64;
        if total>a.size{return Ok(false);}
        hash.update(&buffer[..n]);
    }
    let actual:String=hash.finish().as_ref().iter().map(|b|format!("{b:02x}")).collect();
    Ok(total==a.size&&actual==a.sha1)
}
/// Stage and verify before publishing. A bad response never replaces old data.
/// Cache must be private and exclusively controlled by the caller.
fn stage_artifact(mut reader:impl Read,dir:&std::path::Path,a:&Artifact,dest:&std::path::Path)->io::Result<()>{
    use std::io::Write;
    let mut stage=tempfile::NamedTempFile::new_in(dir)?;
    let n=io::copy(&mut reader.by_ref().take(a.size+1),stage.as_file_mut())?;
    if n!=a.size{return Err(invalid());}
    stage.as_file_mut().flush()?;
    if !matches_artifact(stage.path(),a)?{return Err(invalid());}
    stage.as_file().sync_all()?;
    match std::fs::symlink_metadata(dest){
        Ok(m) if m.is_file()=>{stage.persist(dest).map_err(|e|e.error)?;},
        Ok(_)=>return Err(invalid()),
        Err(e) if e.kind()==io::ErrorKind::NotFound=>{stage.persist_noclobber(dest).map_err(|e|e.error)?;},
        Err(e)=>return Err(e),
    }
    Ok(())
}
#[derive(Debug,PartialEq,Eq)]
pub enum CacheResult{Reused,Downloaded}
fn ensure_library(c:&Client,dir:&std::path::Path,a:&Artifact)->io::Result<(std::path::PathBuf,CacheResult)>{
    let p=a.path.as_deref().filter(|p|path_ok(p)&&p.ends_with(".jar")).ok_or_else(invalid)?;
    if !artifact_ok(a,"libraries.minecraft.net",FILE_LIMIT)
        ||Url::parse(&a.url).map_err(|_|invalid())?.path()!=format!("/{p}"){
        return Err(invalid());
    }
    ensure_jar(c,dir,a)
}
fn ensure_jar(c:&Client,dir:&std::path::Path,a:&Artifact)->io::Result<(std::path::PathBuf,CacheResult)>{
    let dest=dir.join(format!("{}.jar",a.sha1));
    if matches_artifact(&dest,a)?{return Ok((dest,CacheResult::Reused));}
    let response=c.get(&a.url).header(reqwest::header::ACCEPT_ENCODING,"identity").send()
        .map_err(|_|io::Error::other("Mojang library request"))?;
    if response.status()!=reqwest::StatusCode::OK
        ||response.content_length().is_some_and(|n|n!=a.size)
        ||response.headers().get(reqwest::header::CONTENT_ENCODING).is_some_and(|v|v.as_bytes()!=b"identity"){
        return Err(invalid());
    }
    stage_artifact(response,dir,a,&dest)?;
    Ok((dest,CacheResult::Downloaded))
}
/// Download the selected library artifacts, in manifest order, into an
/// existing private cache. No client JAR, asset objects or game execution.
/// No paths from a profile are used as destinations.
pub fn cache_libraries(plan:&VanillaPlan,root:&std::path::Path)->io::Result<Vec<std::path::PathBuf>>{
    if plan.version!=VERSION||plan.libraries.is_empty()||plan.libraries.len()>512
        ||!root.is_absolute()||!std::fs::symlink_metadata(root)?.is_dir(){return Err(invalid());}
    let root=std::fs::canonicalize(root)?;
    let total=plan.libraries.iter().try_fold(0u64,|sum,a|sum.checked_add(a.size)).ok_or_else(invalid)?;
    if total>TOTAL_LIMIT{return Err(invalid());}
    let c=client()?;
    plan.libraries.iter().map(|a|ensure_library(&c,&root,a).map(|(p,_)|p)).collect()
}
/// Real network smoke with one manifest-selected library. No Minecraft
/// client download, account use, redistribution, or execution.
pub fn smoke_cache(root:&std::path::Path)->io::Result<()>{
    let root=std::fs::canonicalize(root)?;
    let plan=resolve()?;
    let a=plan.libraries.iter().min_by_key(|a|a.size).ok_or_else(invalid)?;
    let c=client()?;
    let (p,first)=ensure_library(&c,&root,a)?;
    if first!=CacheResult::Downloaded{return Err(invalid());}
    if ensure_library(&c,&root,a)?.1!=CacheResult::Reused{return Err(invalid());}
    std::fs::write(&p,b"corrupt")?;
    if ensure_library(&c,&root,a)?.1!=CacheResult::Downloaded||!matches_artifact(&p,a)?{
        return Err(invalid());
    }
    Ok(())
}


fn client_artifact_ok(a:&Artifact)->bool{
    artifact_ok(a,"piston-data.mojang.com",FILE_LIMIT)&&a.path.is_none()
        &&Url::parse(&a.url).is_ok_and(|u|u.path()==format!("/v1/objects/{}/client.jar",a.sha1))
}
/// Official client download requires the local caller's explicit consent.
/// This is not proof of entitlement; authentication and game execution remain separate.
/// Never publish or redistribute the cached client.
pub fn cache_client(plan:&VanillaPlan,root:&std::path::Path,consent:bool)->io::Result<std::path::PathBuf>{
    if !consent{return Err(io::ErrorKind::PermissionDenied.into());}
    if plan.version!=VERSION||!client_artifact_ok(&plan.client)
        ||!root.is_absolute()||!std::fs::symlink_metadata(root)?.is_dir(){return Err(invalid());}
    let root=std::fs::canonicalize(root)?;
    ensure_jar(&client()?,&root,&plan.client).map(|(p,_)|p)
}
/// Exercise every platform-selected library in a disposable private cache.
/// Check every resulting file again and require the second pass to reuse it.
/// No Minecraft client or credentials in CI, no game execution or uploaded artifacts.
pub fn smoke_full_libraries(root:&std::path::Path)->io::Result<usize>{
    let root=std::fs::canonicalize(root)?;
    let plan=resolve()?;
    let paths=cache_libraries(&plan,&root)?;
    if paths.len()!=plan.libraries.len(){return Err(invalid());}
    let c=client()?;
    for (a,p) in plan.libraries.iter().zip(&paths){
        if !matches_artifact(p,a)?{return Err(invalid());}
        let (again,status)=ensure_library(&c,&root,a)?;
        if again!=*p||status!=CacheResult::Reused{return Err(invalid());}
    }
    Ok(paths.len())
}

#[cfg(test)]
mod tests{
    use super::*;
    #[test] fn client_url_must_match_official_object_digest(){
        let hash=digest(b"abc");
        let mut a=Artifact{url:format!("https://piston-data.mojang.com/v1/objects/{hash}/client.jar"),sha1:hash,size:3,path:None};
        assert!(client_artifact_ok(&a));
        a.url=a.url.replace("client.jar","server.jar");
        assert!(!client_artifact_ok(&a));
        a.url=format!("https://piston-data.mojang.com/v1/objects/{}/client.jar","0".repeat(40));
        assert!(!client_artifact_ok(&a));
    }
    #[test] fn client_download_requires_consent_before_io(){
        let a=Artifact{url:"invalid".into(),sha1:String::new(),size:0,path:None};
        let plan=VanillaPlan{version:VERSION.into(),main_class:String::new(),java_major:21,client:a.clone(),libraries:vec![],asset_index:a};
        let root=std::path::Path::new("not-existing");
        assert_eq!(cache_client(&plan,root,false).unwrap_err().kind(),io::ErrorKind::PermissionDenied);
        assert!(cache_client(&plan,root,true).is_err());
    }
    #[test] fn staged_library_checks_exact_size_and_digest(){
        let dir=tempfile::tempdir().unwrap();
        let a=Artifact{url:"https://libraries.minecraft.net/a.jar".into(),sha1:digest(b"abc"),size:3,path:Some("a.jar".into())};
        let p=dir.path().join("fixture.jar");
        std::fs::write(&p,b"old").unwrap();
        for bad in [b"ab".as_slice(),b"abcd".as_slice(),b"abd".as_slice()]{
            assert!(stage_artifact(bad,dir.path(),&a,&p).is_err());
            assert_eq!(std::fs::read(&p).unwrap(),b"old");
        }
        stage_artifact(b"abc".as_slice(),dir.path(),&a,&p).unwrap();
        assert!(matches_artifact(&p,&a).unwrap());
        std::fs::write(&p,b"abd").unwrap();
        assert!(!matches_artifact(&p,&a).unwrap());
    }
    #[cfg(unix)]
    #[test] fn library_cache_rejects_symlink(){
        let dir=tempfile::tempdir().unwrap();
        let a=Artifact{url:"https://libraries.minecraft.net/a.jar".into(),sha1:digest(b"abc"),size:3,path:Some("a.jar".into())};
        let target=dir.path().join("target");
        std::fs::write(&target,b"abc").unwrap();
        let p=dir.path().join("alias");
        std::os::unix::fs::symlink(&target,&p).unwrap();
        assert!(matches_artifact(&p,&a).is_err());
        assert!(stage_artifact(b"abc".as_slice(),dir.path(),&a,&p).is_err());
        assert_eq!(std::fs::read(target).unwrap(),b"abc");
    }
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
