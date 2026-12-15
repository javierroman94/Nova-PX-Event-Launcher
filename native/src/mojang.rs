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
#[derive(Debug,Clone,Deserialize)]
struct AssetDescriptor{
    id:String,
    #[serde(flatten)] artifact:Artifact,
}
fn asset_id_ok(id:&str)->bool{
    !id.is_empty()&&id.len()<=32&&id.bytes().all(|b|b.is_ascii_digit())
}
#[derive(Debug,Clone,Default,Deserialize)]
pub struct ArgumentTemplates{
    jvm:Vec<serde_json::Value>,
    game:Vec<serde_json::Value>,
}
impl ArgumentTemplates{
    /// Resolve official templates without substituting credentials or executing them.
    pub fn select(&self,os:&str,arch:&str,custom_resolution:bool)->io::Result<(Vec<String>,Vec<String>)>{
        Ok((select_arguments(&self.jvm,os,arch,custom_resolution)?,select_arguments(&self.game,os,arch,custom_resolution)?))
    }
}
fn select_arguments(entries:&[serde_json::Value],os:&str,arch:&str,resolution:bool)->io::Result<Vec<String>>{
    if entries.len()>256{return Err(invalid());}
    let mut out=Vec::new();
    for entry in entries{
        let value=if entry.is_string(){entry}else{
            let object=entry.as_object().ok_or_else(invalid)?;
            if object.len()!=2{return Err(invalid());}
            let rules=object.get("rules").and_then(|r|r.as_array()).ok_or_else(invalid)?;
            if rules.is_empty()||rules.len()>32{return Err(invalid());}
            let mut allow=false;
            for rule in rules{
                let r=rule.as_object().ok_or_else(invalid)?;
                if r.keys().any(|k|!matches!(k.as_str(),"action"|"os"|"features")){return Err(invalid());}
                let action=r.get("action").and_then(|v|v.as_str()).ok_or_else(invalid)?;
                if !matches!(action,"allow"|"disallow"){return Err(invalid());}
                let mut matched=true;
                if let Some(v)=r.get("os"){
                    let predicates=v.as_object().ok_or_else(invalid)?;
                    for (k,v) in predicates{
                        let expected=v.as_str().ok_or_else(invalid)?;
                        match k.as_str(){
                            "name"=>matched &= expected==os,
                            "arch"=>matched &= expected==arch,
                            _=>return Err(io::ErrorKind::Unsupported.into()),
                        }
                    }
                }
                if let Some(v)=r.get("features"){
                    let features=v.as_object().ok_or_else(invalid)?;
                    for (k,v) in features{
                        let expected=v.as_bool().ok_or_else(invalid)?;
                        let actual=match k.as_str(){
                            "has_custom_resolution"=>resolution,
                            "is_demo_user"|"has_quick_plays_support"|"is_quick_play_singleplayer"|"is_quick_play_multiplayer"|"is_quick_play_realms"=>false,
                            _=>return Err(io::ErrorKind::Unsupported.into()),
                        };
                        matched &= expected==actual;
                    }
                }
                if matched{allow=action=="allow";}
            }
            if !allow{continue;}
            object.get("value").ok_or_else(invalid)?
        };
        let values=if let Some(a)=value.as_array(){a.iter().collect::<Vec<_>>()}else{vec![value]};
        for v in values{
            let arg=v.as_str().ok_or_else(invalid)?;
            if arg.is_empty()||arg.len()>4096||arg.chars().any(char::is_control)||out.len()>=512{return Err(invalid());}
            out.push(arg.to_owned());
        }
    }
    Ok(out)
}
#[derive(Deserialize)]
struct Manifest{
    id:String,#[serde(rename="type")] kind:String,#[serde(rename="mainClass")] main_class:String,
    #[serde(rename="javaVersion")] java:JavaVersion,downloads:Downloads,libraries:Vec<Library>,
    #[serde(rename="assetIndex")] asset_index:AssetDescriptor,
    assets:String,
    arguments:ArgumentTemplates,
}
#[derive(Debug)]
pub struct VanillaPlan{
    pub version:String,pub main_class:String,pub java_major:u8,
    pub client:Artifact,pub libraries:Vec<Artifact>,asset_index:AssetDescriptor,
    arguments:ArgumentTemplates,
}
impl VanillaPlan{
    pub fn argument_templates(&self)->&ArgumentTemplates{&self.arguments}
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
        ||!asset_descriptor_ok(&m.asset_index)||m.assets!=m.asset_index.id{return Err(invalid());}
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
    Ok(VanillaPlan{version:m.id,main_class:m.main_class,java_major:m.java.major,client:m.downloads.client,libraries,asset_index:m.asset_index,arguments:m.arguments})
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
/// Read-only revalidation of a prepared artifact against its original
/// official size and SHA-1. The caller owns the private cache.
pub(crate) fn revalidate_artifact(path:&std::path::Path,artifact:&Artifact)->io::Result<()>{
    if !sha1(&artifact.sha1)||artifact.size>FILE_LIMIT||!matches_artifact(path,artifact)?{
        return Err(invalid());
    }
    Ok(())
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
    ensure_file(c,dir,a,dest)
}
const DOWNLOAD_ATTEMPTS:usize=3;
fn transient_status(status:reqwest::StatusCode)->bool{
    matches!(status.as_u16(),408|429|500|502|503|504)
}
fn transient_request(error:&reqwest::Error)->bool{
    error.is_timeout()||error.is_connect()
}
// The operation marks only transport/status failures as retryable.
// Integrity failures, unsafe destinations and local write failures are terminal.
fn retry_download<T>(mut operation:impl FnMut()->Result<T,(io::Error,bool)>,mut pause:impl FnMut(Duration))->io::Result<T>{
    for attempt in 0..DOWNLOAD_ATTEMPTS{
        match operation(){
            Ok(value)=>return Ok(value),
            Err((error,retry))=>{
                if !retry||attempt+1==DOWNLOAD_ATTEMPTS{return Err(error);}
                pause(Duration::from_millis(250u64<<attempt));
            }
        }
    }
    unreachable!("nonzero bounded download attempts")
}
fn ensure_file(c:&Client,dir:&std::path::Path,a:&Artifact,dest:std::path::PathBuf)->io::Result<(std::path::PathBuf,CacheResult)>{
    if matches_artifact(&dest,a)?{return Ok((dest,CacheResult::Reused));}
    retry_download(||{
        let response=c.get(&a.url).header(reqwest::header::ACCEPT_ENCODING,"identity").send()
            .map_err(|e|{
                let retry=transient_request(&e);
                (io::Error::other("Mojang artifact request"),retry)
            })?;
        let status=response.status();
        if status!=reqwest::StatusCode::OK{
            return Err((io::Error::other(format!("Mojang HTTP {}",status.as_u16())),transient_status(status)));
        }
        if response.content_length().is_some_and(|n|n!=a.size)
            ||response.headers().get(reqwest::header::CONTENT_ENCODING).is_some_and(|v|v.as_bytes()!=b"identity"){
            return Err((invalid(),false));
        }
        stage_artifact(response,dir,a,&dest).map_err(|e|(e,false))?;
        Ok(())
    },std::thread::sleep)?;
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
    let (jars,binaries)=validate_natives(&plan,&root)?;
    println!("NOVA_MOJANG_NATIVES PASS jars={jars} binaries={binaries}");
    Ok(paths.len())
}


fn native_classifier(path:&str)->Option<&str>{
    let file=path.rsplit('/').next()?;
    let (_,tail)=file.rsplit_once("-natives-")?;
    tail.strip_suffix(".jar")
}
// Mojang selects native JARs by manifest rules, which can include several
// CPU architectures for the same OS. Keep supplemental archives on the
// classpath; LWJGL resolves architecture-specific resources itself.
// Only the known same-OS classifiers and the explicit FreeType patch qualify.
fn supplemental_native(module:&str,host:&str,classifier:&str)->bool{
    matches!((host,classifier),
        ("windows","windows-arm64")|("windows","windows-x86")|
        ("macos-arm64","macos")|("linux","linux-arm64")|("linux","linux-arm32"))
        || (module=="lwjgl-freetype"&&host=="macos-arm64"&&classifier=="macos-patch")
}
fn native_platform()->io::Result<(&'static str,&'static str)>{
    match (std::env::consts::OS,std::env::consts::ARCH){
        ("windows","x86_64")=>Ok(("windows","dll")),
        ("linux","x86_64")=>Ok(("linux","so")),
        ("macos","aarch64")=>Ok(("macos-arm64","dylib")),
        _=>Err(io::ErrorKind::Unsupported.into()),
    }
}
/// Modern native JARs remain on the JVM classpath. Inspect archive names
/// and binary magic, without extracting or executing any native code.
fn inspect_native(path:&std::path::Path,extension:&str)->io::Result<usize>{
    let mut zip=zip::ZipArchive::new(std::fs::File::open(path)?).map_err(|_|invalid())?;
    if zip.len()>4096{return Err(invalid());}
    let mut seen=BTreeSet::new();
    let mut count=0usize;
    let mut total=0u64;
    for i in 0..zip.len(){
        let mut e=zip.by_index(i).map_err(|_|invalid())?;
        if e.enclosed_name().is_none(){return Err(invalid());}
        let name=e.name().map_err(|_|invalid())?.into_owned();
        if name.contains('\\')||name.split('/').any(|v|v==".."||v=="."){return Err(invalid());}
        if e.is_dir(){continue;}
        let kind=e.unix_mode().unwrap_or(0)&0o170000;
        if kind!=0&&kind!=0o100000{return Err(invalid());}
        total=total.checked_add(e.size()).ok_or_else(invalid)?;
        if total>256*1024*1024||!seen.insert(name.to_ascii_lowercase()){return Err(invalid());}
        let filename=name.rsplit('/').next().ok_or_else(invalid)?;
        if !filename.ends_with(&format!(".{extension}")){continue;}
        if !crate::artifact::safe_filename(filename)||e.size()<4{return Err(invalid());}
        let mut magic=[0u8;4];
        e.read_exact(&mut magic)?;
        let correct=match extension{
            "dll"=>magic[..2]==[0x4d,0x5a],
            "so"=>magic==[0x7f,b'E',b'L',b'F'],
            "dylib"=>matches!(magic,[0xcf,0xfa,0xed,0xfe]|[0xfe,0xed,0xfa,0xcf]|[0xca,0xfe,0xba,0xbe]|[0xca,0xfe,0xba,0xbf]|[0xbe,0xba,0xfe,0xca]|[0xbf,0xba,0xfe,0xca]),
            _=>false,
        };
        if !correct{return Err(io::Error::new(io::ErrorKind::InvalidData,format!("Unexpected native header: {name}")));}
        count+=1;
    }
    if count==0{return Err(io::Error::new(io::ErrorKind::InvalidData,format!("No .{extension} binaries")));}
    Ok(count)
}
/// Validate the complete selected LWJGL native set from the verified cache.
/// Does not validate machine headers or dynamically load the libraries.
pub fn validate_natives(plan:&VanillaPlan,root:&std::path::Path)->io::Result<(usize,usize)>{
    if plan.version!=VERSION||plan.libraries.len()>512||!root.is_absolute()
        ||!std::fs::symlink_metadata(root)?.is_dir(){return Err(invalid());}
    let root=std::fs::canonicalize(root)?;
    let (classifier,extension)=native_platform()?;
    let mut modules=BTreeSet::new();
    let mut classifiers=BTreeSet::new();
    let mut jars=0;
    let mut binaries=0;
    for a in &plan.libraries{
        let p=a.path.as_deref().ok_or_else(invalid)?;
        if !p.starts_with("org/lwjgl/"){continue;}
        let Some(native)=native_classifier(p) else{continue};
        let module=p.split('/').nth(2).ok_or_else(invalid)?;
        let supplemental=supplemental_native(module,classifier,native);
        if (native!=classifier&&!supplemental)||!path_ok(p)||!artifact_ok(a,"libraries.minecraft.net",FILE_LIMIT){
            return Err(io::Error::new(io::ErrorKind::InvalidData,format!("LWJGL classifier: {p}; expected {classifier}")));
        }
        if !classifiers.insert((module,native)){return Err(invalid());}
        if !supplemental&&!modules.insert(module){return Err(invalid());}
        let file=root.join(format!("{}.jar",a.sha1));
        if !matches_artifact(&file,a)?{return Err(invalid());}
        let count=inspect_native(&file,extension).map_err(|e|io::Error::new(e.kind(),format!("LWJGL archive {p}: {e}")))?;
        if supplemental{
            println!("NOVA_MOJANG_NATIVE_SUPPLEMENTAL module={module} classifier={native} binaries={count}");
        }else{
            binaries+=count;
            jars+=1;
        }
    }
    for required in ["lwjgl","lwjgl-glfw","lwjgl-opengl","lwjgl-openal","lwjgl-stb"]{
        if !modules.contains(required){return Err(io::Error::new(io::ErrorKind::InvalidData,format!("Missing native module: {required}")));}
    }
    Ok((jars,binaries))
}


const ASSET_HOST:&str="resources.download.minecraft.net";
const ASSET_MAX:u64=64*1024*1024;
#[derive(Debug,Deserialize)]
struct AssetObject{hash:String,size:u64}
#[derive(Deserialize)]
struct AssetIndex{
    objects:std::collections::BTreeMap<String,AssetObject>,
    #[serde(default,rename="virtual")] virtual_assets:bool,
    #[serde(default)] map_to_resources:bool,
}
/// Opaque verified index. Logical names are never used as filesystem paths.
#[derive(Debug)]
pub struct AssetPlan{
    index:AssetDescriptor,
    objects:std::collections::BTreeMap<String,u64>,
    logical_count:usize,
}
impl AssetPlan{
    pub fn id(&self)->&str{&self.index.id}
    pub fn logical_count(&self)->usize{self.logical_count}
    pub fn unique_count(&self)->usize{self.objects.len()}
}
fn asset_descriptor_ok(index:&AssetDescriptor)->bool{
    let a=&index.artifact;
    asset_id_ok(&index.id)&&artifact_ok(a,"piston-meta.mojang.com",LIMIT)&&a.path.is_none()
        &&Url::parse(&a.url).is_ok_and(|u|u.path()==format!("/v1/packages/{}/{}.json",a.sha1,index.id))
}
fn parse_assets(index:&AssetDescriptor,bytes:&[u8])->io::Result<AssetPlan>{
    if !asset_descriptor_ok(index)
        ||bytes.len() as u64!=index.artifact.size||digest(bytes)!=index.artifact.sha1{return Err(invalid());}
    let parsed:AssetIndex=serde_json::from_slice(bytes).map_err(|_|invalid())?;
    if parsed.virtual_assets||parsed.map_to_resources||parsed.objects.is_empty()
        ||parsed.objects.len()>100000{return Err(invalid());}
    let logical_count=parsed.objects.len();
    let mut objects=std::collections::BTreeMap::new();
    let mut total=0u64;
    for (name,a) in parsed.objects{
        if name.len()>512||name.contains('\\')||name.contains(':')
            ||name.split('/').any(|p|p.is_empty()||p=="."||p==".."||p.chars().any(char::is_control))
            ||!sha1(&a.hash)||a.size>ASSET_MAX{return Err(invalid());}
        match objects.insert(a.hash,a.size){
            Some(old) if old!=a.size=>return Err(invalid()),
            Some(_)=>{},
            None=>{total=total.checked_add(a.size).ok_or_else(invalid)?;},
        }
        if total>4*1024*1024*1024{return Err(invalid());}
    }
    Ok(AssetPlan{index:index.clone(),objects,logical_count})
}
/// Resolve the asset index from the verified official version metadata.
pub fn resolve_assets(plan:&VanillaPlan)->io::Result<AssetPlan>{
    if plan.version!=VERSION||!asset_descriptor_ok(&plan.asset_index){return Err(invalid());}
    let bytes=fetch(&client()?,&plan.asset_index.artifact.url,"piston-meta.mojang.com")?;
    parse_assets(&plan.asset_index,&bytes)
}
fn asset_artifact(hash:&str,size:u64)->io::Result<Artifact>{
    if !sha1(hash)||size>ASSET_MAX{return Err(invalid());}
    Ok(Artifact{url:format!("https://{ASSET_HOST}/{}/{hash}",&hash[..2]),sha1:hash.into(),size,path:None})
}
fn private_dir(path:&std::path::Path)->io::Result<std::path::PathBuf>{
    match std::fs::create_dir(path){
        Ok(())=>{},
        Err(e) if e.kind()==io::ErrorKind::AlreadyExists=>{},
        Err(e)=>return Err(e),
    }
    if !std::fs::symlink_metadata(path)?.is_dir(){return Err(invalid());}
    Ok(std::fs::canonicalize(path)?)
}
fn ensure_asset(c:&Client,objects:&std::path::Path,hash:&str,size:u64)->io::Result<(std::path::PathBuf,CacheResult)>{
    let a=asset_artifact(hash,size)?;
    let dir=private_dir(&objects.join(&hash[..2]))?;
    if dir.parent()!=Some(objects){return Err(invalid());}
    let dest=dir.join(hash);
    ensure_file(c,&dir,&a,dest)
}

const ASSET_WORKERS:usize=8;
/// Run bounded batches, joining every started worker before returning.
/// All hashes are distinct; workers may share prefix directories, but
/// never publish the same file. Failed batches leave valid objects cached.
fn asset_batch(c:&Client,objects:&std::path::Path,items:&[(&String,&u64)])->io::Result<()>{
    if items.is_empty()||items.len()>ASSET_WORKERS{return Err(invalid());}
    std::thread::scope(|scope|{
        let handles:Vec<_>=items.iter().map(|&(hash,size)|scope.spawn(move||{
            ensure_asset(c,objects,hash,*size).map(|_|())
        })).collect();
        let mut result=Ok(());
        for handle in handles{
            let next=handle.join().unwrap_or_else(|_|Err(io::Error::other("Asset worker failed")));
            if result.is_ok()&&next.is_err(){result=next;}
        }
        result
    })
}

/// Populate the standard hash-addressed objects tree in an existing private,
/// exclusively controlled local directory. No entitlement or game launch.
/// Explicit consent is required for the full resource download.
pub fn cache_assets(plan:&AssetPlan,root:&std::path::Path,consent:bool)->io::Result<usize>{
    if !consent{return Err(io::ErrorKind::PermissionDenied.into());}
    if !root.is_absolute()||!std::fs::symlink_metadata(root)?.is_dir(){return Err(invalid());}
    let root=std::fs::canonicalize(root)?;
    let objects=private_dir(&root.join("objects"))?;
    if objects.parent()!=Some(root.as_path()){return Err(invalid());}
    let c=client()?;
    let entries:Vec<_>=plan.objects.iter().collect();
    for chunk in entries.chunks(ASSET_WORKERS){asset_batch(&c,&objects,chunk)?;}
    // Publish under the official identifier only after every object is verified.
    publish_asset_index(&c,plan,&root)?;
    Ok(plan.unique_count())
}
fn publish_asset_index(c:&Client,plan:&AssetPlan,root:&std::path::Path)->io::Result<std::path::PathBuf>{
    if !asset_descriptor_ok(&plan.index){return Err(invalid());}
    let indexes=private_dir(&root.join("indexes"))?;
    if indexes.parent()!=Some(root){return Err(invalid());}
    let dest=indexes.join(format!("{}.json",plan.id()));
    ensure_file(c,&indexes,&plan.index.artifact,dest).map(|(path,_)|path)
}
/// Real index verification and eight small concurrent asset downloads,
/// reuse of all eight, and repair of one.
/// Temporary data only; no CI artifact uploads or game execution.
pub fn smoke_assets(root:&std::path::Path)->io::Result<(usize,usize)>{
    let root=std::fs::canonicalize(root)?;
    let plan=resolve_assets(&resolve()?)?;
    let objects=private_dir(&root.join("objects"))?;
    let mut selected:Vec<_>=plan.objects.iter().filter(|(_,s)|**s>0&&**s<=64*1024).collect();
    selected.sort_by_key(|(_,s)|**s);
    selected.truncate(ASSET_WORKERS);
    if selected.len()!=ASSET_WORKERS{return Err(invalid());}
    let (hash,size)=selected[0];
    let c=client()?;
    asset_batch(&c,&objects,&selected)?;
    for &(h,n) in &selected{
        let (path,status)=ensure_asset(&c,&objects,h,*n)?;
        if status!=CacheResult::Reused||!matches_artifact(&path,&asset_artifact(h,*n)?)?{return Err(invalid());}
    }
    let (p,status)=ensure_asset(&c,&objects,hash,*size)?;
    if status!=CacheResult::Reused{return Err(invalid());}
    println!("NOVA_MOJANG_ASSET_BATCH PASS count={}",selected.len());
    std::fs::write(&p,b"corrupt")?;
    if ensure_asset(&c,&objects,hash,*size)?.1!=CacheResult::Downloaded
        ||!matches_artifact(&p,&asset_artifact(hash,*size)?)?{return Err(invalid());}
    // The temporary smoke tree is not a complete installation. Exercise
    // index publication separately without marking the asset set complete.
    let index=publish_asset_index(&c,&plan,&root)?;
    if index.file_name().and_then(|n|n.to_str())!=Some(format!("{}.json",plan.id()).as_str())
        ||!matches_artifact(&index,&plan.index.artifact)?{return Err(invalid());}
    println!("NOVA_MOJANG_ASSET_ID PASS id={}",plan.id());
    Ok((plan.logical_count(),plan.unique_count()))
}

#[cfg(test)]
mod tests{
    use super::*;
    #[test] fn prepared_artifact_revalidation_detects_same_size_corruption(){
        let dir=tempfile::tempdir().unwrap();
        let path=dir.path().join("fixture.jar");
        let bytes=b"original";
        let artifact=Artifact{url:String::new(),sha1:digest(bytes),size:bytes.len() as u64,path:None};
        std::fs::write(&path,bytes).unwrap();
        assert!(revalidate_artifact(&path,&artifact).is_ok());
        std::fs::write(&path,b"modified").unwrap();
        assert!(revalidate_artifact(&path,&artifact).is_err());
        std::fs::remove_file(&path).unwrap();
        assert!(revalidate_artifact(&path,&artifact).is_err());
    }
    #[test] fn retry_download_recovers_with_bounded_backoff(){
        let mut calls=0;
        let mut pauses=Vec::new();
        let value=retry_download(||{
            calls+=1;
            if calls<3{Err((io::ErrorKind::TimedOut.into(),true))}else{Ok(42)}
        },|delay|pauses.push(delay)).unwrap();
        assert_eq!(value,42);
        assert_eq!(calls,3);
        assert_eq!(pauses,vec![Duration::from_millis(250),Duration::from_millis(500)]);
    }
    #[test] fn retry_download_stops_on_integrity_error_or_exhaustion(){
        for (retry,expected) in [(false,1),(true,DOWNLOAD_ATTEMPTS)]{
            let mut calls=0;
            let result:io::Result<()> = retry_download(||{
                calls+=1;
                Err((io::ErrorKind::InvalidData.into(),retry))
            },|_|{});
            assert_eq!(result.unwrap_err().kind(),io::ErrorKind::InvalidData);
            assert_eq!(calls,expected);
        }
    }
    #[test] fn only_known_transient_http_statuses_retry(){
        for code in [408,429,500,502,503,504]{
            assert!(transient_status(reqwest::StatusCode::from_u16(code).unwrap()));
        }
        for code in [200,206,301,400,401,403,404,416,501]{
            assert!(!transient_status(reqwest::StatusCode::from_u16(code).unwrap()));
        }
    }
    #[test] fn asset_batch_rejects_empty_or_oversized_work(){
        let root=tempfile::tempdir().unwrap();
        let c=client().unwrap();
        assert!(asset_batch(&c,root.path(),&[]).is_err());
        let hash="0".repeat(40);
        let size=1u64;
        assert!(asset_batch(&c,root.path(),&vec![(&hash,&size);ASSET_WORKERS+1]).is_err());
    }
    fn fixture_index(bytes:&[u8])->AssetDescriptor{
        let hash=digest(bytes);
        AssetDescriptor{id:"42".into(),artifact:Artifact{
            url:format!("https://piston-meta.mojang.com/v1/packages/{hash}/42.json"),
            sha1:hash,size:bytes.len() as u64,path:None}}
    }
    #[test] fn asset_identifier_is_bound_to_official_url(){
        let good=fixture_index(b"abc");
        assert!(asset_descriptor_ok(&good));
        for id in ["","../42","C:42","42.json","CON","a/b","42\\x"]{
            let mut bad=good.clone();
            bad.id=id.into();
            assert!(!asset_descriptor_ok(&bad));
        }
        let mut mismatch=good.clone();
        mismatch.id="43".into();
        assert!(!asset_descriptor_ok(&mismatch));
        let mut wrong=good.clone();
        wrong.artifact.url=wrong.artifact.url.replace(&wrong.artifact.sha1,&"0".repeat(40));
        assert!(!asset_descriptor_ok(&wrong));
    }
    #[test] fn asset_index_integrity_and_deduplication(){
        let hash=digest(b"abc");
        let bytes=format!(r#"{{"objects":{{"a/b":{{"hash":"{hash}","size":3}},"c/d":{{"hash":"{hash}","size":3}}}}}}"#);
        let mut index=fixture_index(bytes.as_bytes());
        let plan=parse_assets(&index,bytes.as_bytes()).unwrap();
        assert_eq!((plan.logical_count(),plan.unique_count()),(2,1));
        assert_eq!(plan.id(),"42");
        assert_eq!(asset_artifact(&hash,3).unwrap().url,format!("https://resources.download.minecraft.net/{}/{hash}",&hash[..2]));
        assert!(asset_artifact("../bad",3).is_err());
        assert_eq!(cache_assets(&plan,std::path::Path::new("missing"),false).unwrap_err().kind(),io::ErrorKind::PermissionDenied);
        index.artifact.sha1="0".repeat(40);
        assert!(parse_assets(&index,bytes.as_bytes()).is_err());
    }
    #[test] fn asset_index_rejects_unsafe_names_and_conflicting_sizes(){
        let hash=digest(b"abc");
        for bytes in [
            format!(r#"{{"objects":{{"../x":{{"hash":"{hash}","size":3}}}}}}"#),
            format!(r#"{{"objects":{{"a":{{"hash":"{hash}","size":3}},"b":{{"hash":"{hash}","size":4}}}}}}"#),
            format!(r#"{{"virtual":true,"objects":{{"a":{{"hash":"{hash}","size":3}}}}}}"#),
        ]{
            let index=fixture_index(bytes.as_bytes());
            assert!(parse_assets(&index,bytes.as_bytes()).is_err());
        }
    }
    #[test] fn supplemental_classifiers_are_scoped_to_os(){
        assert!(supplemental_native("lwjgl-freetype","windows","windows-arm64"));
        assert!(supplemental_native("lwjgl-freetype","macos-arm64","macos-patch"));
        assert!(supplemental_native("lwjgl-glfw","windows","windows-arm64"));
        assert!(supplemental_native("lwjgl-glfw","macos-arm64","macos"));
        assert!(!supplemental_native("lwjgl-glfw","macos-arm64","macos-patch"));
        assert!(!supplemental_native("lwjgl-opengl","windows","macos"));
        assert!(!supplemental_native("lwjgl-glfw","windows","windows"));
        assert!(!supplemental_native("lwjgl-freetype","linux","windows-arm64"));
        assert!(!supplemental_native("lwjgl-freetype","windows","unknown"));
    }
    #[test] fn native_classifier_is_explicit(){
        assert_eq!(native_classifier("org/lwjgl/lwjgl/3.3.3/lwjgl-3.3.3-natives-macos-arm64.jar"),Some("macos-arm64"));
        assert_eq!(native_classifier("org/lwjgl/lwjgl/3.3.3/lwjgl-3.3.3.jar"),None);
    }
    #[test] fn native_archive_rejects_wrong_binary_magic(){
        use std::io::Write;
        let dir=tempfile::tempdir().unwrap();
        let path=dir.path().join("fixture.jar");
        for (bytes,valid) in [([0x7f,b'E',b'L',b'F'],true),(*b"fake",false)]{
            let mut zip=zip::ZipWriter::new(std::fs::File::create(&path).unwrap());
            zip.start_file("linux/x64/libprobe.so",zip::write::SimpleFileOptions::default()).unwrap();
            zip.write_all(&bytes).unwrap();
            zip.finish().unwrap();
            assert_eq!(inspect_native(&path,"so").is_ok(),valid);
        }
    }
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
        let plan=VanillaPlan{version:VERSION.into(),main_class:String::new(),java_major:21,client:a.clone(),libraries:vec![],asset_index:AssetDescriptor{id:"1".into(),artifact:a},arguments:ArgumentTemplates::default()};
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
    #[test] fn official_argument_templates_select_platform_and_features(){
        let templates:ArgumentTemplates=serde_json::from_str(r#"{"jvm":["-cp","${classpath}",{"rules":[{"action":"allow","os":{"name":"osx"}}],"value":"-XstartOnFirstThread"}],"game":["--username","${auth_player_name}",{"rules":[{"action":"allow","features":{"has_custom_resolution":true}}],"value":["--width","${resolution_width}"]},{"rules":[{"action":"allow","features":{"is_demo_user":true}}],"value":"--demo"}]}"#).unwrap();
        let (jvm,game)=templates.select("osx","arm64",true).unwrap();
        assert_eq!(jvm,vec!["-cp","${classpath}","-XstartOnFirstThread"]);
        assert_eq!(game,vec!["--username","${auth_player_name}","--width","${resolution_width}"]);
        let (jvm,game)=templates.select("linux","x86_64",false).unwrap();
        assert_eq!(jvm.len(),2);
        assert_eq!(game.len(),2);
    }
    #[test] fn official_argument_templates_reject_unknown_predicates(){
        for rule in [
            r#"{"action":"allow","features":{"unknown":true}}"#,
            r#"{"action":"allow","os":{"version":"some-regex"}}"#,
            r#"{"action":"invalid"}"#,
        ]{
            let entry:serde_json::Value=serde_json::from_str(&format!(r#"{{"rules":[{rule}],"value":"x"}}"#)).unwrap();
            assert!(select_arguments(&[entry],"linux","x86_64",false).is_err());
        }
    }
    #[test] fn rule_order_and_unsupported_predicates(){
        let rules:Vec<Rule>=serde_json::from_str(r#"[{"action":"allow"},{"action":"disallow","os":{"name":"windows"}}]"#).unwrap();
        assert!(!allowed(&rules,"windows","x86_64").unwrap());
        assert!(allowed(&rules,"linux","x86_64").unwrap());
        let rules:Vec<Rule>=serde_json::from_str(r#"[{"action":"allow","features":{"demo":true}}]"#).unwrap();
        assert!(allowed(&rules,"linux","x86_64").is_err());
    }
}
