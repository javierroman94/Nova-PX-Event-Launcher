//! Modrinth v2 metadata and explicit verified file installation.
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
#[derive(Deserialize)]
struct SearchResponse { hits: Vec<SearchHit> }
#[derive(Deserialize)]
struct SearchHit {
    project_id: String,
    title: String,
    description: String,
    author: String,
    project_type: String,
    downloads: u64,
}
fn parse_search(bytes: &[u8]) -> io::Result<Vec<Vec<String>>> {
    if bytes.len()>MAX { return Err(invalid()); }
    let response: SearchResponse=serde_json::from_slice(bytes).map_err(|_|invalid())?;
    if response.hits.len()>20 { return Err(invalid()); }
    let mut seen=std::collections::BTreeSet::new();
    Ok(response.hits.into_iter().filter(|h|h.project_type=="mod" && token(&h.project_id)
        && !h.title.trim().is_empty() && seen.insert(h.project_id.clone()))
        .map(|h|vec![h.project_id,h.title.chars().take(120).collect(),
            h.description.chars().take(400).collect(),h.author.chars().take(100).collect(),h.downloads.to_string()]).collect())
}
/// Read-only discovery; compatibility and artifact integrity are checked separately by the planner.
pub fn search_mods(query:&str,minecraft:&str,loader:&str)->io::Result<Vec<Vec<String>>> {
    if query.trim().is_empty() || query.len()>120 || query.chars().any(char::is_control)
        || !token(minecraft) || !matches!(loader,"fabric"|"forge"|"quilt"|"neoforge") {
        return Err(io::ErrorKind::InvalidInput.into());
    }
    let mut url=Url::parse("https://api.modrinth.com/v2/search").map_err(|_|invalid())?;
    let facets=serde_json::json!([["project_type:mod"],[format!("versions:{minecraft}")],[format!("categories:{loader}")]]);
    url.query_pairs_mut().append_pair("query",query.trim()).append_pair("facets",&facets.to_string())
        .append_pair("limit","20").append_pair("index","relevance");
    let response=Client::builder().https_only(true).redirect(Policy::none()).no_proxy()
        .user_agent("NovaPX/2.0-preview (https://github.com/javierroman94/Nova-PX-Event-Launcher)")
        .connect_timeout(Duration::from_secs(10)).timeout(Duration::from_secs(30))
        .build().map_err(|_|io::Error::other("client"))?
        .get(url).send().map_err(|_|io::Error::other("Modrinth unavailable"))?;
    if response.status()!=reqwest::StatusCode::OK {return Err(io::Error::other("Modrinth HTTP error"));}
    let mut bytes=Vec::new();
    response.take((MAX+1) as u64).read_to_end(&mut bytes)?;
    parse_search(&bytes)
}
fn safe_mod_name(name:&str)->bool {
    // Modrinth build names may contain +. Keep device names and path checks.
    crate::artifact::safe_filename(&name.replace('+',"_"))
}
fn valid_file(f: &ModFile) -> bool {
    let Ok(u) = Url::parse(&f.url) else { return false; };
    safe_mod_name(&f.filename) && f.filename.to_ascii_lowercase().ends_with(".jar")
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
/// Fetch a bounded dependency closure. Only required dependencies are fetched;
/// optional/embedded entries are not installed automatically.
pub fn dependency_catalog(project:&str,minecraft:&str,loader:&str)->io::Result<Vec<Version>> {
    collect_catalog(project,|id|modrinth_versions(id,minecraft,loader))
}
fn collect_catalog(project:&str,mut fetch:impl FnMut(&str)->io::Result<Vec<Version>>)->io::Result<Vec<Version>> {
    use std::collections::{BTreeSet,VecDeque};
    let mut queue=VecDeque::from([project.to_owned()]);
    let mut visited=BTreeSet::new();
    let mut versions=BTreeSet::new();
    let mut catalog=Vec::new();
    while let Some(id)=queue.pop_front() {
        if !token(&id) {return Err(invalid());}
        if !visited.insert(id.clone()){continue;}
        if visited.len()>32{return Err(io::Error::other("dependency project limit"));}
        let entries=fetch(&id)?;
        if entries.is_empty(){return Err(io::Error::other("dependency project has no compatible releases"));}
        let canonical=entries[0].project_id.clone();
        if !token(&canonical)||entries.iter().any(|v|v.project_id!=canonical){return Err(invalid());}
        visited.insert(canonical);
        for v in entries {
            if !versions.insert(v.id.clone()){continue;}
            if catalog.len()>=2048 || v.dependencies.len()>64 {return Err(io::Error::other("dependency catalog limit"));}
            for d in &v.dependencies {
                if d.dependency_type=="required" {
                    let dep=d.project_id.as_ref().ok_or_else(||io::Error::other("required dependency missing project ID"))?;
                    if !token(dep){return Err(invalid());}
                    if !visited.contains(dep)&&!queue.contains(dep){queue.push_back(dep.clone());}
                    if queue.len()>32{return Err(io::Error::other("dependency queue limit"));}
                }
            }
            catalog.push(v);
        }
    }
    Ok(catalog)
}
/// Only return an unambiguous primary JAR with valid metadata.
pub fn primary_jar(version: &Version) -> Option<&ModFile> {
    let mut files=version.files.iter().filter(|f| f.primary && valid_file(f));
    let first=files.next()?;
    if files.next().is_some() { None } else { Some(first) }
}

/// Install a specifically selected Modrinth file. The caller must approve the
/// project/version and its dependencies; metadata hashes are not signatures.
/// Directory must be caller-controlled; existing files are never replaced.
pub fn install_mod(file: &ModFile, directory: &std::path::Path) -> io::Result<std::path::PathBuf> {
    if !valid_file(file) || !directory.is_dir() { return Err(invalid()); }
    let response=Client::builder().https_only(true).redirect(Policy::none()).no_proxy()
        .user_agent("NovaPX/2.0-preview (https://github.com/javierroman94/Nova-PX-Event-Launcher)")
        .connect_timeout(Duration::from_secs(15)).timeout(Duration::from_secs(300))
        .build().map_err(|_|io::Error::other("client"))?
        .get(&file.url).header(reqwest::header::ACCEPT_ENCODING,"identity")
        .send().map_err(|_|io::Error::other("Modrinth download unavailable"))?;
    if response.status()!=reqwest::StatusCode::OK
        || response.content_length().is_some_and(|n|n!=file.size)
        || response.headers().get(reqwest::header::CONTENT_ENCODING).is_some_and(|v|v.as_bytes()!=b"identity") {
        return Err(invalid());
    }
    install_sha512(response,file,directory)
}
fn install_sha512(mut source: impl Read, file: &ModFile, directory: &std::path::Path) -> io::Result<std::path::PathBuf> {
    use sha2::{Digest,Sha512};
    use std::io::Write;
    if !valid_file(file) { return Err(invalid()); }
    let mut stage=tempfile::NamedTempFile::new_in(directory)?;
    let mut hash=Sha512::new();
    let mut total=0u64;
    let mut buf=[0u8;65536];
    loop {
        let n=source.read(&mut buf)?;
        if n==0 { break; }
        total=total.checked_add(n as u64).ok_or_else(invalid)?;
        if total>file.size { return Err(invalid()); }
        hash.update(&buf[..n]);
        stage.write_all(&buf[..n])?;
    }
    if total!=file.size || !format!("{:x}",hash.finalize()).eq_ignore_ascii_case(&file.hashes.sha512) {
        return Err(invalid());
    }
    stage.as_file().sync_all()?;
    let destination=directory.join(&file.filename);
    stage.persist_noclobber(&destination).map_err(|e|e.error)?;
    Ok(destination)
}

/// Convert a fully fetched provider catalog into exact version requirements.
/// Missing project IDs and version-specific conflicts fail closed.
pub fn resolve_catalog(catalog:&[Version],requested:&[crate::mods::Requirement],minecraft:&str,loader:&str)->io::Result<Vec<usize>> {
    use crate::mods::{Candidate,Requirement};
    let mut candidates=Vec::new();
    for v in catalog {
        if primary_jar(v).is_none() || !v.game_versions.iter().any(|x|x==minecraft)
            || !v.loaders.iter().any(|x|x==loader) || v.version_type!="release" {continue;}
        let mut requires=Vec::new();
        let mut conflicts=Vec::new();
        for d in &v.dependencies {
            match d.dependency_type.as_str() {
                "required"=>{
                    let id=d.project_id.clone().or_else(||catalog.iter().find(|x|Some(&x.id)==d.version_id.as_ref()).map(|x|x.project_id.clone())).ok_or_else(invalid)?;
                    requires.push(Requirement{id,versions:d.version_id.iter().cloned().collect()});
                },
                "incompatible"=>{if d.version_id.is_some(){return Err(invalid());} conflicts.push(d.project_id.clone().ok_or_else(invalid)?);},
                "optional"|"embedded"=>(),
                _=>return Err(invalid()),
            }
        }
        candidates.push(Candidate{id:v.project_id.clone(),version:v.id.clone(),minecraft:minecraft.into(),loader:loader.into(),requires,conflicts});
    }
    let selected=crate::mods::resolve(&candidates,requested,minecraft,loader).map_err(|_|io::Error::other("mod dependencies unsatisfied"))?;
    selected.iter().map(|s|catalog.iter().position(|v|v.id==s.version&&v.project_id==s.id).ok_or_else(invalid)).collect()
}
/// Publish a new isolated mod directory only after all selected files verify.
/// Caller controls root and serializes installations. No existing profile is overwritten.
pub fn install_selection(catalog:&[Version],selection:&[usize],root:&std::path::Path,name:&str)->io::Result<std::path::PathBuf> {
    use std::{fs,collections::BTreeSet};
    if !crate::artifact::safe_filename(name)||selection.is_empty()||selection.len()>128 {return Err(invalid());}
    let dest=root.join(name);
    let absent=|p:&std::path::Path|->io::Result<()> {match fs::symlink_metadata(p){Ok(_)=>Err(io::ErrorKind::AlreadyExists.into()),Err(e) if e.kind()==io::ErrorKind::NotFound=>Ok(()),Err(e)=>Err(e)}};
    absent(&dest)?;
    let mut names=BTreeSet::new();
    let mut total=0u64;
    let mut files=Vec::new();
    for &i in selection {
        let f=primary_jar(catalog.get(i).ok_or_else(invalid)?).ok_or_else(invalid)?;
        if !names.insert(f.filename.to_ascii_lowercase()) {return Err(invalid());}
        total=total.checked_add(f.size).ok_or_else(invalid)?;
        if total>2*1024*1024*1024 {return Err(invalid());}
        files.push(f);
    }
    let stage=tempfile::tempdir_in(root)?;
    for f in files {install_mod(f,stage.path())?;}
    absent(&dest)?;
    fs::rename(stage.path(),&dest)?;
    Ok(dest)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test] fn search_metadata_is_bounded_and_filters_project_types() {
        let fixture=serde_json::json!({"hits":[
            {"project_id":"abc123","title":"Fixture","description":"Test","author":"Author","project_type":"mod","downloads":10},
            {"project_id":"abc123","title":"Duplicate","description":"","author":"A","project_type":"mod","downloads":0},
            {"project_id":"pack","title":"Pack","description":"","author":"A","project_type":"modpack","downloads":0},
            {"project_id":"../bad","title":"Invalid","description":"","author":"A","project_type":"mod","downloads":0}
        ]});
        let rows=parse_search(&serde_json::to_vec(&fixture).unwrap()).unwrap();
        assert_eq!(rows.len(),1);
        assert_eq!(rows[0][0],"abc123");
        assert!(search_mods("","1.21.11","fabric").is_err());
        assert!(search_mods("test","1.21.11","vanilla").is_err());
    }

    #[test] fn installs_only_exact_size_and_sha512() {
        use sha2::{Digest,Sha512};
        let dir=tempfile::tempdir().unwrap();
        let f=ModFile{filename:"fixture.jar".into(),url:"https://cdn.modrinth.com/data/p/fixture.jar".into(),
            size:3,primary:true,hashes:Hashes{sha512:format!("{:x}",Sha512::digest(b"abc"))}};
        for data in [&b"ab"[..],&b"abd"[..],&b"abcd"[..]] {
            assert!(install_sha512(data,&f,dir.path()).is_err());
        }
        assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(),0);
        let p=install_sha512(&b"abc"[..],&f,dir.path()).unwrap();
        assert_eq!(std::fs::read(&p).unwrap(),b"abc");
        assert!(install_sha512(&b"abc"[..],&f,dir.path()).is_err());
        assert_eq!(std::fs::read(p).unwrap(),b"abc");
    }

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
    #[test] fn collects_transitive_dependencies_once() {
        let mut calls=Vec::new();
        let items=collect_catalog("a",|id|{
            calls.push(id.to_owned());
            let dep=match id {"a"=>Some("b"),"b"=>Some("c"),"c"=>Some("a"),_=>None};
            let dependencies=dep.into_iter().map(|p|Dependency{project_id:Some(p.into()),version_id:None,dependency_type:"required".into()}).collect();
            Ok(vec![Version{id:format!("{id}1"),project_id:id.into(),version_number:"1".into(),game_versions:vec!["1.21.1".into()],loaders:vec!["fabric".into()],version_type:"release".into(),files:vec![ModFile{filename:format!("{id}.jar"),url:"https://cdn.modrinth.com/data/p/mod.jar".into(),size:3,primary:true,hashes:Hashes{sha512:"a".repeat(128)}}],dependencies}])
        }).unwrap();
        assert_eq!(calls,vec!["a","b","c"]);
        assert_eq!(resolve_catalog(&items,&[crate::mods::Requirement{id:"a".into(),versions:vec![]}],"1.21.1","fabric").unwrap().len(),3);
    }
    #[test] fn rejects_path_input_before_network() {
        assert!(modrinth_versions("../foo","1.21.1","fabric").is_err());
        assert!(!token(".."));
        assert!(!token("."));
    }
}
