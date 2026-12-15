//! Read-only preflight for locally owned Minecraft inputs.
//! Does not prove ownership; the official account flow remains separate.
use std::{fs,io,path::{Path,PathBuf}};
use std::sync::atomic::AtomicBool;
#[derive(Debug,PartialEq,Eq)]
pub struct Inputs {
    pub minecraft:PathBuf,
    pub client_jar:PathBuf,
    pub manifest:PathBuf,
    pub server_jar:PathBuf,
}
fn checked_file(root:&Path,relative:&str,limit:u64)->io::Result<PathBuf>{
    let candidate=root.join(relative);
    let meta=fs::symlink_metadata(&candidate)?;
    if !meta.is_file()||meta.len()==0||meta.len()>limit{return Err(io::ErrorKind::InvalidData.into());}
    let canonical=fs::canonicalize(&candidate)?;
    if canonical!=candidate||!canonical.starts_with(root){return Err(io::ErrorKind::PermissionDenied.into());}
    Ok(canonical)
}
/// Native caller chooses a local official game root and an existing server JAR.
/// No renderer access, download, resource import, authentication or execution.
pub fn inspect(minecraft:&Path,server_jar:&Path,java_major:u8)->io::Result<Inputs>{
    if java_major!=25||!minecraft.is_absolute()||!server_jar.is_absolute(){
        return Err(io::ErrorKind::InvalidInput.into());
    }
    let minecraft=fs::canonicalize(minecraft)?;
    if !minecraft.is_dir(){return Err(io::ErrorKind::InvalidInput.into());}
    let manifest=checked_file(&minecraft,"versions/26.3/26.3.json",4*1024*1024)?;
    let client_jar=checked_file(&minecraft,"versions/26.3/26.3.jar",512*1024*1024)?;
    let meta=fs::symlink_metadata(server_jar)?;
    if !meta.is_file()||meta.len()==0||meta.len()>512*1024*1024{return Err(io::ErrorKind::InvalidData.into());}
    Ok(Inputs{minecraft,client_jar,manifest,server_jar:fs::canonicalize(server_jar)?})
}
// Exact SHA-1 pins from Horizon v0.2.97 research-lock.json.
// SHA-1 here is legacy upstream compatibility, not a new signing scheme.
const MANIFESTS:&[&str]=&[
    "11f1aefe473eefba0af62e3286c33b692807b2eb",
    "4fe1aa1ef8da1cb95c5bad1fb98890ca56dd8ca3",
    "702fe59163c6ee6578607daa85811d9bc9c7cc40",
    "61fff1316bd50312624a858bbb5eb18fa45208ed",
    "5df1795e16eea19d75b923d66ecca9ce183353c5",
];
const CLIENT:&str="e877b6a07acd633fb3bb475002175cec036e7b87";
const SERVER:&str="33680f5f2ac32864d6d7cf5e56a705fdb3e05f4c";
// Official Mojang catalog revision verified on 2026-12-12. Horizon's own
// preparer rejects these bytes, even though the client and server pins match.
const INCOMPATIBLE_OFFICIAL_MANIFEST:&str="a49f7d618fe9028d0a983d6dc24c8194b0e5dfb7";

fn sha1_file(path:&Path,limit:u64)->io::Result<String>{
    use std::io::Read;
    use ring::digest::{Context,SHA1_FOR_LEGACY_USE_ONLY};
    let meta=fs::symlink_metadata(path)?;
    if !meta.is_file()||meta.len()==0||meta.len()>limit{return Err(io::ErrorKind::InvalidData.into());}
    let mut reader=fs::File::open(path)?.take(limit+1);
    let mut hash=Context::new(&SHA1_FOR_LEGACY_USE_ONLY);
    let mut buf=[0u8;65536];
    let mut total=0u64;
    loop{
        let n=reader.read(&mut buf)?;
        if n==0{break;}
        total+=n as u64;
        if total>limit{return Err(io::ErrorKind::InvalidData.into());}
        hash.update(&buf[..n]);
    }
    if total!=meta.len(){return Err(io::ErrorKind::InvalidData.into());}
    Ok(hash.finish().as_ref().iter().map(|b|format!("{b:02x}")).collect())
}

fn verify_file(path:&Path,limit:u64,expected:&[&str])->io::Result<()>{
    let actual=sha1_file(path,limit)?;
    if !expected.contains(&actual.as_str()){return Err(io::ErrorKind::InvalidData.into());}
    Ok(())
}

fn verify_manifest(checksum:&str)->io::Result<()>{
    if MANIFESTS.contains(&checksum){return Ok(());}
    if checksum==INCOMPATIBLE_OFFICIAL_MANIFEST{
        return Err(io::Error::new(io::ErrorKind::Unsupported,
            "El manifiesto oficial de Minecraft 26.3 no es compatible con Horizon v0.2.97"));
    }
    Err(io::ErrorKind::InvalidData.into())
}
/// Read-only integrity check. No entitlement claim; upstream must independently
/// verify all other resources. Local files may change after this check.
pub fn verify(minecraft:&Path,server_jar:&Path,java_major:u8)->io::Result<Inputs>{
    let inputs=inspect(minecraft,server_jar,java_major).map_err(|e|stage_error("minecraft_paths",e.kind()))?;
    sha1_file(&inputs.manifest,4*1024*1024).and_then(|sum|verify_manifest(&sum))
        .map_err(|e|stage_error("minecraft_manifest",e.kind()))?;
    verify_file(&inputs.client_jar,512*1024*1024,&[CLIENT]).map_err(|e|stage_error("minecraft_client",e.kind()))?;
    verify_file(&inputs.server_jar,512*1024*1024,&[SERVER]).map_err(|e|stage_error("minecraft_server",e.kind()))?;
    Ok(inputs)
}

/// Fixed upstream CLI arguments, using OS-native paths (no shell or lossy
/// string conversion). Kept private to the native preparation implementation.
fn prepare_args(inputs:&Inputs,root:&Path)->Vec<std::ffi::OsString>{
    use std::ffi::OsString;
    vec![OsString::from("--prepare"),OsString::from("--server-jar"),
        inputs.server_jar.as_os_str().to_owned(),OsString::from("--minecraft-dir"),
        inputs.minecraft.as_os_str().to_owned(),OsString::from("--root"),
        root.as_os_str().to_owned()]
}
/// A verified preparation plan is intentionally opaque. The caller must own
/// and serialize the runtime root.
#[derive(Debug)]
pub struct PreparationPlan {
    args:Vec<std::ffi::OsString>,
    output:PathBuf,
}
impl PreparationPlan{
    pub fn expected_output(&self)->&Path{&self.output}
    pub fn argument_count(&self)->usize{self.args.len()}
}
pub fn plan_preparation(minecraft:&Path,server_jar:&Path,java_major:u8,root:&Path,consent:bool)->io::Result<PreparationPlan>{
    if !consent{return Err(io::ErrorKind::PermissionDenied.into());}
    if !root.is_absolute()||!fs::symlink_metadata(root)?.is_dir(){return Err(io::ErrorKind::InvalidInput.into());}
    let root=fs::canonicalize(root)?;
    let inputs=verify(minecraft,server_jar,java_major)?;
    validate_preparation_root(&root,&inputs)?;
    Ok(PreparationPlan{args:prepare_args(&inputs,&root),output:root.join(".local/horizon-client/26.3")})
}

/// Validate a newly extracted upstream package's fixed layout.
fn preparer(folder:&Path)->io::Result<PathBuf>{
    let folder=fs::canonicalize(folder)?;
    let name=if cfg!(windows){"horizon-prepare.exe"}else{"horizon-prepare"};
    let exe=checked_file(&folder,name,128*1024*1024)?;
    checked_file(&folder,"research-lock.json",4*1024*1024)?;
    checked_file(&folder,"exporters/manifest.json",4*1024*1024)?;
    Ok(exe)
}

fn validate_preparation_root(root:&Path,inputs:&Inputs)->io::Result<()>{
    if !root.is_absolute()||root.starts_with(&inputs.minecraft)||inputs.minecraft.starts_with(root)
        ||inputs.server_jar.starts_with(root){
        return Err(io::ErrorKind::InvalidInput.into());
    }
    Ok(())
}

#[derive(Debug)]
struct PreparationStage(&'static str, Option<i32>);

impl std::fmt::Display for PreparationStage {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter.write_str(self.0)
    }
}

impl std::error::Error for PreparationStage {}

fn stage_error(stage: &'static str, kind: io::ErrorKind) -> io::Error {
    io::Error::new(kind, PreparationStage(stage,None))
}

/// An allowlisted stage label that is safe to write to a diagnostic log.
pub fn preparation_failure_stage(error: &io::Error) -> &'static str {
    error.get_ref().and_then(|source| source.downcast_ref::<PreparationStage>())
        .map_or("preflight", |stage| stage.0)
}

pub fn preparation_failure_child_exit(error: &io::Error) -> Option<i32> {
    error.get_ref().and_then(|source| source.downcast_ref::<PreparationStage>()).and_then(|stage| stage.1)
}

fn child_failure(stage:&'static str,kind:io::ErrorKind,status:std::process::ExitStatus)->io::Error{
    io::Error::new(kind,PreparationStage(stage,status.code()))
}

/// Check the exact inputs without account data, extraction, or execution.
pub fn check_session_inputs(archive:&Path,minecraft:&Path,server_jar:&Path,root:&Path)->io::Result<()>{
    let asset=crate::horizon::session_asset().map_err(|e|stage_error("platform",e.kind()))?;
    let verify_zip=||->io::Result<()>{
        let meta=fs::symlink_metadata(archive)?;
        if !meta.is_file()||meta.len()!=asset.size||sha256_file(archive,asset.size)?!=asset.sha256{
            return Err(invalid());
        }
        Ok(())
    };
    verify_zip().map_err(|e|stage_error("horizon_zip",e.kind()))?;
    let root=verified_root(root)?;
    let inputs=verify(minecraft,server_jar,25)?;
    validate_preparation_root(&root,&inputs).map_err(|e|stage_error("workspace",e.kind()))
}

fn verified_root(root:&Path)->io::Result<PathBuf>{
    let check=||->io::Result<PathBuf>{
        if !root.is_absolute()||!fs::symlink_metadata(root)?.is_dir(){return Err(io::ErrorKind::InvalidInput.into());}
        fs::canonicalize(root)
    };
    check().map_err(|e|stage_error("workspace",e.kind()))
}

/// Experimental native-only preparation. The caller must own the local game,
/// authorize preparation, and exclusively control root and inputs for the run.
/// The fresh workspace is retained only after a successful process and basic
/// output checks. No game launch, account bypass, or distribution of resources.
/// On Unix process groups are not a sandbox; escaped descendants are not contained.
pub fn prepare_local(archive:&Path,minecraft:&Path,server_jar:&Path,root:&Path,consent:bool)->io::Result<PathBuf>{
    if !consent{return Err(io::ErrorKind::PermissionDenied.into());}
    let asset=crate::horizon::asset_for(std::env::consts::OS,std::env::consts::ARCH).ok_or(io::ErrorKind::Unsupported)?;
    let (workspace,output)=prepare(archive,minecraft,server_jar,root,asset,false,None)?;
    let _ = workspace.keep();
    Ok(output)
}

/// Prepare and validate the resources for the separately pinned stdin-capable
/// client. The caller must have authorization to use the local Minecraft files.
pub fn prepare_session_build(archive:&Path,minecraft:&Path,server_jar:&Path,root:&Path,consent:bool)->io::Result<PathBuf>{
    if !consent{return Err(io::ErrorKind::PermissionDenied.into());}
    let (workspace,output)=prepare(archive,minecraft,server_jar,root,crate::horizon::session_asset()?,true,None)?;
    let _ = workspace.keep();
    Ok(output)
}

/// Launch from an explicitly authorized local parent. The same verified build
/// prepares the resources and runs the client. The bearer goes only over pipes.
#[cfg(windows)]
pub fn launch_session_build(archive:&Path,minecraft:&Path,server_jar:&Path,root:&Path,consent:bool,reader:impl io::Read)->io::Result<()>{
    if !consent{return Err(io::ErrorKind::PermissionDenied.into());}
    check_session_inputs(archive,minecraft,server_jar,root)?;
    use crate::java_launch::{parse_access_request,verify_java_access};
    let account=parse_access_request(reader).map_err(|e|stage_error("session_input",e.kind()))?;
    let verify=||verify_java_access(&account.access_token,&account.name,&account.uuid)
        .map_err(|e|stage_error("session_authorization",e.kind()));
    verify()?;
    let resources=prepare_session_build(archive,minecraft,server_jar,root,true)?;
    verify()?;
    launch_client(resources,root,account,None)
}

pub struct PreparationControl<'a> {
    pub cancel: &'a AtomicBool,
    pub report: &'a dyn Fn(&'static str),
}

impl PreparationControl<'_> {
    fn step(&self, name: &'static str) -> io::Result<()> {
        crate::horizon_cache::checkpoint(self.cancel)
            .map_err(|e|stage_error("cancelled",e.kind()))?;
        (self.report)(name);
        Ok(())
    }
}

pub fn prepare_cached(archive:&Path,minecraft:&Path,server_jar:&Path,root:&Path,secret:&[u8;32],control:&PreparationControl<'_>)->io::Result<PathBuf>{
    control.step("verify_inputs")?;
    check_session_inputs(archive,minecraft,server_jar,root)?;
    resolve_cached(archive,minecraft,server_jar,root,secret,control)
}

fn resolve_cached(archive:&Path,minecraft:&Path,server_jar:&Path,root:&Path,secret:&[u8;32],control:&PreparationControl<'_>)->io::Result<PathBuf>{
    let root=verified_root(root)?;
    let minecraft=fs::canonicalize(minecraft)?;
    let asset=crate::horizon::session_asset()?;
    control.step("resolve_jdk")?;
    let release=required_jdk()?;
    let identity=||->io::Result<String>{
        let manifest=sha1_file(&checked_file(&minecraft,"versions/26.3/26.3.json",4*1024*1024)?,4*1024*1024)?;
        let index=sha1_file(&checked_file(&minecraft,"assets/indexes/34.json",4*1024*1024)?,4*1024*1024)?;
        Ok(crate::horizon_cache::identity(&[crate::horizon::SESSION_BUILD,asset.sha256,&manifest,&index,CLIENT,SERVER,&release.binary.package.checksum]))
    };
    let id=identity()?;
    crate::horizon_cache::resolve(&root,&id,secret,control.cancel,&control.report,||{
        let output=prepare(archive,&minecraft,server_jar,&root,asset,true,Some((control,&release)))?;
        if identity()?!=id{return Err(stage_error("minecraft_manifest",io::ErrorKind::InvalidData));}
        Ok(output)
    })
        .map_err(|error| match error.kind() {
            io::ErrorKind::Interrupted => stage_error("cancelled",error.kind()),
            io::ErrorKind::WouldBlock => stage_error("cache_busy",error.kind()),
            _ => error,
        })
}

#[cfg(windows)]
pub fn launch_cached(archive:&Path,minecraft:&Path,server_jar:&Path,root:&Path,
    reader:impl io::Read,secret:&[u8;32],control:&PreparationControl<'_>)->io::Result<()>{
    use crate::java_launch::{parse_access_request,verify_java_access};
    control.step("verify_inputs")?;
    check_session_inputs(archive,minecraft,server_jar,root)?;
    let account=parse_access_request(reader).map_err(|e|stage_error("session_input",e.kind()))?;
    let verify=||verify_java_access(&account.access_token,&account.name,&account.uuid)
        .map_err(|e|stage_error("session_authorization",e.kind()));
    control.step("authorize")?;
    verify()?;
    let resources=resolve_cached(archive,minecraft,server_jar,root,secret,control)?;
    control.step("reauthorize")?;
    verify()?;
    control.step("client_start")?;
    launch_client(resources,root,account,Some(control))
}

#[cfg(windows)]
fn launch_client(resources:PathBuf,root:&Path,account:crate::java_launch::AccessRequest,control:Option<&PreparationControl<'_>>)->io::Result<()>{
    let package=resources.ancestors().nth(3).ok_or_else(||stage_error("horizon_client_setup",io::ErrorKind::InvalidData))?;
    let executable=crate::horizon::probe_executable(package,"horizon-client.exe")
        .map_err(|e|stage_error("horizon_client_setup",e.kind()))?;
    let instance=private_instance(root)
        .map_err(|e|stage_error("horizon_client_setup",e.kind()))?;
    let working=fs::canonicalize(instance.path()).map_err(|e|stage_error("horizon_client_setup",e.kind()))?;
    let args=["--resources".into(),resources.as_os_str().to_owned(),
        "--game-dir".into(),working.as_os_str().to_owned(),
        "--home".into(),working.as_os_str().to_owned(),"--session-stdin".into()];
    let payload=serde_json::to_vec(&serde_json::json!({
        "name":account.name,"uuid":account.uuid,"access_token":account.access_token,"user_type":"msa"
    })).map_err(|_|stage_error("session_input",io::ErrorKind::InvalidData))?;
    let status=if let Some(control)=control{
        crate::process::run_horizon_controlled(&executable,&working,&args,std::time::Duration::from_secs(4*3600),None,
            Some(payload),control.cancel,&|| (control.report)("client_started"))
    }else{
        crate::process::run_game_with_session(&executable,&working,&args,payload)
    }.map_err(|e|stage_error(if e.kind()==io::ErrorKind::Interrupted{"cancelled"}else{"horizon_client"},e.kind()))?;
    if !status.success(){return Err(child_failure("horizon_client",io::ErrorKind::Other,status));}
    Ok(())
}

#[cfg(any(windows,test))]
fn private_instance(root:&Path)->io::Result<tempfile::TempDir>{
    tempfile::Builder::new().prefix("nova-game-").tempdir_in(verified_root(root)?)
}

fn prep_run(executable:&Path,work:&Path,args:&[std::ffi::OsString],seconds:u64,home:&Path,
    control:Option<&PreparationControl<'_>>)->io::Result<std::process::ExitStatus>{
    let timeout=std::time::Duration::from_secs(seconds);
    #[cfg(windows)]
    if let Some(control)=control{
        return crate::process::run_horizon_controlled(executable,work,args,timeout,Some(home),None,control.cancel,&||{});
    }
    #[cfg(not(windows))]
    let _=control;
    crate::process::run(executable,work,args,timeout,Some(home))
}

fn required_jdk()->io::Result<crate::adoptium::Release>{
    crate::adoptium::latest_jdk(25).map_err(|e|stage_error("jdk_catalog",e.kind()))?
        .into_iter().next().ok_or_else(||stage_error("jdk_catalog",io::ErrorKind::NotFound))
}

fn prepare(archive:&Path,minecraft:&Path,server_jar:&Path,root:&Path,asset:crate::horizon::Asset,session_build:bool,
    managed:Option<(&PreparationControl<'_>,&crate::adoptium::Release)>)->io::Result<(tempfile::TempDir,PathBuf)>{
    let control=managed.map(|(control,_)|control);
    let step=|name|control.map_or(Ok(()),|c|c.step(name));
    let root=verified_root(root)?;
    let inputs=verify(minecraft,server_jar,25)?;
    validate_preparation_root(&root,&inputs).map_err(|e|stage_error("workspace",e.kind()))?;
    let workspace=tempfile::Builder::new().prefix("nova-horizon-").tempdir_in(&root)
        .map_err(|e|stage_error("workspace",e.kind()))?;
    let work=fs::canonicalize(workspace.path()).map_err(|e|stage_error("workspace",e.kind()))?;
    let packages=work.join("packages");
    let java_root=work.join("java");
    fs::create_dir(&packages).and_then(|()|fs::create_dir(&java_root))
        .map_err(|e|stage_error("workspace",e.kind()))?;
    let tag=if session_build{crate::horizon::SESSION_BUILD}else{crate::horizon::TAG};
    step("extract_horizon")?;
    let mut installed=crate::horizon::install_pinned(archive,&packages,asset,tag)
        .map_err(|e|stage_error("horizon_package",e.kind()))?;
    if session_build{
        // The checked package is fresh and private. Shorten the path before
        // starting downstream Windows tools that still have MAX_PATH limits.
        let short=packages.join("game");
        fs::rename(&installed,&short).map_err(|e|stage_error("horizon_package",e.kind()))?;
        installed=short;
    }
    let wrapper=asset.name.strip_suffix(".tar.gz").or_else(||asset.name.strip_suffix(".zip"))
        .ok_or_else(||stage_error("horizon_package",io::ErrorKind::InvalidData))?;
    let folder=fs::canonicalize(installed.join(wrapper)).map_err(|e|stage_error("horizon_package",e.kind()))?;
    if !folder.starts_with(&packages){return Err(stage_error("horizon_package",io::ErrorKind::InvalidData));}
    let executable=preparer(&folder).map_err(|e|stage_error("horizon_package",e.kind()))?;
    let fetched;
    let release=if let Some((_,release))=managed{release}else{
        fetched=required_jdk()?;
        &fetched
    };
    step("install_jdk")?;
    let runtime=crate::adoptium::install(release,&java_root).map_err(|e|stage_error("jdk_install",e.kind()))?;
    let home=fs::canonicalize(&runtime.home).map_err(|e|stage_error("jdk_install",e.kind()))?;
    let java=fs::canonicalize(&runtime.executable).map_err(|e|stage_error("jdk_install",e.kind()))?;
    if runtime.major!=25||!home.starts_with(&java_root)||!java.starts_with(&home){
        return Err(stage_error("jdk_install",io::ErrorKind::InvalidData));
    }
    let javac=fs::canonicalize(home.join("bin").join(if cfg!(windows){"javac.exe"}else{"javac"}))
        .map_err(|e|stage_error("jdk_install",e.kind()))?;
    if !javac.starts_with(&home)||!fs::symlink_metadata(&javac).map_err(|e|stage_error("jdk_install",e.kind()))?.is_file(){
        return Err(stage_error("jdk_install",io::ErrorKind::InvalidData));
    }
    step("verify_jdk")?;
    for program in [&java, &javac] {
        let status=prep_run(program,&work,&["-version".into()],30,&home,control)
            .map_err(|e|stage_error("jdk_probe",e.kind()))?;
        if !status.success(){return Err(child_failure("jdk_probe",io::ErrorKind::Other,status));}
    }
    // Recheck game files immediately before invoking the pinned preparer.
    let mut plan=plan_preparation(&inputs.minecraft,&inputs.server_jar,25,&folder,true)?;
    if session_build{
        plan.args.extend(["--complete".into(),"--output".into(),plan.output.as_os_str().to_owned()]);
    }
    if fs::symlink_metadata(&plan.output).is_ok(){return Err(io::ErrorKind::AlreadyExists.into());}
    step("prepare_resources")?;
    let status=prep_run(&executable,&folder,&plan.args,4*3600,&home,control)
        .map_err(|e|stage_error("horizon_preparer",e.kind()))?;
    if !status.success(){return Err(child_failure("horizon_preparer",io::ErrorKind::Other,status));}
    step("verify_resources")?;
    let output=check_output(&folder,&plan.output).map_err(|e|stage_error("generated_output",e.kind()))?;
    validate_generated(&output).map_err(|e|stage_error("generated_output",e.kind()))?;
    if session_build{
        let check=["--check".into(),"--output".into(),output.as_os_str().to_owned()];
        let status=prep_run(&executable,&folder,&check,30,&home,control)
            .map_err(|e|stage_error("generated_output",e.kind()))?;
        if !status.success(){return Err(child_failure("generated_output",io::ErrorKind::InvalidData,status));}
    }
    // Keep the whole workspace: upstream resource paths can refer to package files.
    step("resources_ready")?;
    Ok((workspace,output))
}

// Basic structural check only; full upstream resource schema/hash validation
// and a real world smoke test remain required before enabling gameplay.
fn check_output(root:&Path,output:&Path)->io::Result<PathBuf>{
    if !fs::symlink_metadata(output)?.is_dir(){return Err(io::ErrorKind::InvalidData.into());}
    let canonical=fs::canonicalize(output)?;
    if canonical!=output||!canonical.starts_with(root)||canonical==root{return Err(io::ErrorKind::PermissionDenied.into());}
    if fs::read_dir(&canonical)?.next().transpose()?.is_none(){return Err(io::ErrorKind::InvalidData.into());}
    Ok(canonical)
}

// Schema 7, as documented by the pinned v0.2.97 preparer.
// Only fixed output names are interpreted; never trust manifest paths.
const HASHED:&[(&str,&str)]=&[
    ("facts_sha256","facts.json"),("model_states_sha256","model-states.json"),
    ("block_tags_sha256","block-tags.json"),("collision_sha256","cached-collision.nbt"),
];
const GROUPS:&[(&str,&[&str])]=&[
    ("health_files_sha256",&["damage-types.json","damage-tags.json","damage-catalog.json","player-float-ids.json"]),
    ("motion_files_sha256",&["movement-properties.nbt","attributes.json","landing-definitions.json"]),
    ("render_files_sha256",&["render-definitions.json","occlusion.nbt"]),
];
const EXTRA:&[&str]=&["gameplay-facts.json","entity-types.json","block-behaviours.json",
    "items.json","registries.json","commands.json","entity-models.json","mob-data.json",
    "command-registries.json","creative-inventory.json"];
fn invalid()->io::Error{io::ErrorKind::InvalidData.into()}
fn sha256_file(path:&Path,limit:u64)->io::Result<String>{
    use std::io::Read;
    use sha2::{Digest,Sha256};
    let meta=fs::symlink_metadata(path)?;
    if !meta.is_file()||meta.len()==0||meta.len()>limit{return Err(invalid());}
    let mut reader=fs::File::open(path)?.take(limit+1);
    let mut hash=Sha256::new();
    let mut buffer=[0u8;65536];
    let mut total=0u64;
    loop{
        let n=reader.read(&mut buffer)?;
        if n==0{break;}
        total+=n as u64;
        if total>limit{return Err(invalid());}
        hash.update(&buffer[..n]);
    }
    if total!=meta.len(){return Err(invalid());}
    Ok(format!("{:x}",hash.finalize()))
}
fn json_file(root:&Path,name:&str,limit:u64)->io::Result<serde_json::Value>{
    use std::io::Read;
    let path=checked_file(root,name,limit)?;
    let mut bytes=Vec::new();
    fs::File::open(path)?.take(limit+1).read_to_end(&mut bytes)?;
    if bytes.len() as u64>limit{return Err(invalid());}
    serde_json::from_slice(&bytes).map_err(|_|invalid())
}
fn verify_output_hash(root:&Path,name:&str,value:&serde_json::Value)->io::Result<()>{
    let expected=value.as_str().filter(|v|crate::artifact::valid_sha256(v)).ok_or_else(invalid)?;
    let path=checked_file(root,name,512*1024*1024)?;
    if sha256_file(&path,512*1024*1024)?!=expected{return Err(invalid());}
    Ok(())
}
// Walk only ordinary files and directories in the private generated tree.
// Bounds prevent pathological nesting and unbounded directory traversal.
fn validate_resource_tree(root:&Path,path:&Path)->io::Result<()>{
    let mut pending=vec![(path.to_path_buf(),0usize)];
    let mut entries=0usize;
    let mut files=0usize;
    while let Some((dir,depth))=pending.pop(){
        if depth>64||!fs::symlink_metadata(&dir)?.is_dir()
            ||fs::canonicalize(&dir)?!=dir||!dir.starts_with(root){return Err(invalid());}
        for entry in fs::read_dir(&dir)?{
            let entry=entry?;
            entries+=1;
            if entries>1000000{return Err(invalid());}
            let kind=entry.file_type()?;
            if kind.is_dir(){pending.push((entry.path(),depth+1));}
            else if kind.is_file(){files+=1;}
            else{return Err(invalid());}
        }
    }
    if files==0{return Err(invalid());}
    Ok(())
}
/// Verify the schema and hashes recorded by Horizon, and required exporter
/// outputs. This is not an authenticity signature or exhaustive asset check.
/// Manifest client/server origin digests describe upstream imported artifacts;
/// the server may be an extracted bundle, so do not compare to the outer JAR.
pub fn validate_generated(output:&Path)->io::Result<()>{
    if !output.is_absolute()||!fs::symlink_metadata(output)?.is_dir(){return Err(invalid());}
    let root=fs::canonicalize(output)?;
    let manifest=json_file(&root,"horizon-resources.json",4*1024*1024)?;
    if manifest["schema"].as_u64()!=Some(7)
        || !manifest["data_version"].as_u64().is_some_and(|v|v>0)
        || !manifest["resource_files"].as_u64().is_some_and(|v|(1..=1000000).contains(&v)){
        return Err(invalid());
    }
    for key in ["client_sha256","server_sha256","exporter_sha256"]{
        if !manifest[key].as_str().is_some_and(crate::artifact::valid_sha256){return Err(invalid());}
    }
    for (key,file) in HASHED{
        verify_output_hash(&root,file,&manifest[*key])?;
    }
    for (key,files) in GROUPS{
        let map=manifest[*key].as_object().ok_or_else(invalid)?;
        if map.len()!=files.len(){return Err(invalid());}
        for file in *files{
            verify_output_hash(&root,file,map.get(*file).ok_or_else(invalid)?)?;
        }
    }
    for file in EXTRA{
        // These outputs are not hashed by the upstream schema.
        checked_file(&root,file,512*1024*1024)?;
    }
    for name in ["assets","data"]{
        let path=root.join(name);
        validate_resource_tree(&root,&path)?;
    }
    Ok(())
}

#[cfg(test)]
mod tests{
    #[test]
    fn private_instances_are_independent_and_disposable(){
        let root=tempfile::tempdir().unwrap();
        let first=super::private_instance(root.path()).unwrap();
        let second=super::private_instance(root.path()).unwrap();
        assert_ne!(first.path(),second.path());
        let first_path=first.path().to_owned();
        std::fs::write(first.path().join("session-fixture"),b"example").unwrap();
        assert!(!second.path().join("session-fixture").exists());
        drop(first);
        assert!(!first_path.exists());
        assert!(second.path().is_dir());
    }
    use super::*;
    fn generated_fixture(root:&Path){
        let digest=format!("{:x}",<sha2::Sha256 as sha2::Digest>::digest(b"{}"));
        let mut manifest=serde_json::json!({"schema":7,"data_version":1,"resource_files":2,
            "client_sha256":digest,"server_sha256":digest,"exporter_sha256":digest});
        for (key,file) in HASHED{
            fs::write(root.join(file),b"{}").unwrap();
            manifest[*key]=serde_json::json!(digest);
        }
        for (key,files) in GROUPS{
            let mut map=serde_json::Map::new();
            for file in *files{
                fs::write(root.join(file),b"{}").unwrap();
                map.insert((*file).to_owned(),serde_json::json!(digest));
            }
            manifest[*key]=serde_json::Value::Object(map);
        }
        for file in EXTRA{fs::write(root.join(file),b"{}").unwrap();}
        for name in ["assets","data"]{
            fs::create_dir(root.join(name)).unwrap();
            fs::write(root.join(name).join("fixture"),b"test").unwrap();
        }
        fs::write(root.join("horizon-resources.json"),serde_json::to_vec(&manifest).unwrap()).unwrap();
    }
    #[test] fn generated_validator_rejects_corrupt_and_missing_outputs(){
        let dir=tempfile::tempdir().unwrap();
        let root=fs::canonicalize(dir.path()).unwrap();
        generated_fixture(&root);
        assert!(validate_generated(&root).is_ok());
        fs::write(root.join("facts.json"),b"[]").unwrap();
        assert!(validate_generated(&root).is_err());
        fs::write(root.join("facts.json"),b"{}").unwrap();
        fs::remove_file(root.join("items.json")).unwrap();
        assert!(validate_generated(&root).is_err());
    }
    #[test] fn resource_tree_requires_real_files_and_bounded_depth(){
        let dir=tempfile::tempdir().unwrap();
        let root=fs::canonicalize(dir.path()).unwrap();
        let assets=root.join("assets");
        fs::create_dir_all(assets.join("empty")).unwrap();
        assert!(validate_resource_tree(&root,&assets).is_err());
        fs::write(assets.join("empty/fixture"),b"test").unwrap();
        assert!(validate_resource_tree(&root,&assets).is_ok());
        let mut deep=assets.clone();
        for _ in 0..65{deep=deep.join("a");}
        fs::create_dir_all(deep).unwrap();
        assert!(validate_resource_tree(&root,&assets).is_err());
    }
    #[cfg(unix)]
    #[test] fn resource_tree_rejects_nested_symlinks(){
        let dir=tempfile::tempdir().unwrap();
        let root=fs::canonicalize(dir.path()).unwrap();
        generated_fixture(&root);
        let outside=tempfile::tempdir().unwrap();
        std::os::unix::fs::symlink(outside.path(),root.join("assets/link")).unwrap();
        assert!(validate_generated(&root).is_err());
    }
    #[test] fn generated_validator_rejects_wrong_schema(){
        let dir=tempfile::tempdir().unwrap();
        let root=fs::canonicalize(dir.path()).unwrap();
        generated_fixture(&root);
        fs::write(root.join("horizon-resources.json"),b"{\"schema\":8}").unwrap();
        assert!(validate_generated(&root).is_err());
    }
    #[cfg(unix)]
    #[test] fn generated_validator_rejects_symlink(){
        let dir=tempfile::tempdir().unwrap();
        let root=fs::canonicalize(dir.path()).unwrap();
        generated_fixture(&root);
        fs::remove_file(root.join("facts.json")).unwrap();
        std::os::unix::fs::symlink(root.join("block-tags.json"),root.join("facts.json")).unwrap();
        assert!(validate_generated(&root).is_err());
    }
    #[cfg(unix)]
    #[test] fn rejects_indirect_symlinks_even_inside_private_root(){
        let dir=tempfile::tempdir().unwrap();
        let root=fs::canonicalize(dir.path()).unwrap();
        let actual=root.join("actual");
        fs::create_dir_all(actual.join("output")).unwrap();
        fs::write(actual.join("output/fixture"),b"test").unwrap();
        std::os::unix::fs::symlink(&actual,root.join("alias")).unwrap();
        assert!(checked_file(&root,"actual/output/fixture",1024).is_ok());
        assert!(checked_file(&root,"alias/output/fixture",1024).is_err());
        assert!(check_output(&root,&actual.join("output")).is_ok());
        assert!(check_output(&root,&root.join("alias/output")).is_err());
    }
    #[test] fn preparation_root_cannot_overlap_java_inputs(){
        let dir=tempfile::tempdir().unwrap();
        let base=fs::canonicalize(dir.path()).unwrap();
        let java=base.join("java");
        let horizon=base.join("horizon");
        let server=base.join("server.jar");
        let inputs=Inputs{minecraft:java.clone(),client_jar:java.join("client.jar"),manifest:java.join("version.json"),server_jar:server.clone()};
        assert!(validate_preparation_root(&horizon,&inputs).is_ok());
        assert!(validate_preparation_root(&java,&inputs).is_err());
        assert!(validate_preparation_root(&java.join("nested"),&inputs).is_err());
        assert!(validate_preparation_root(&base,&inputs).is_err());
        let nested_server=Inputs{server_jar:horizon.join("server.jar"),..inputs};
        assert!(validate_preparation_root(&horizon,&nested_server).is_err());
        assert_eq!(fs::read_dir(&base).unwrap().count(),0);
    }
    #[test] fn preparation_rejects_missing_consent_without_writes(){
        let dir=tempfile::tempdir().unwrap();
        let absent=dir.path().join("missing");
        assert_eq!(prepare_local(&absent,&absent,&absent,dir.path(),false).unwrap_err().kind(),io::ErrorKind::PermissionDenied);
        assert_eq!(fs::read_dir(dir.path()).unwrap().count(),0);
    }
    #[test] fn output_requires_nonempty_directory_inside_root(){
        let dir=tempfile::tempdir().unwrap();
        let root=fs::canonicalize(dir.path()).unwrap();
        let output=root.join("output");
        assert!(check_output(&root,&output).is_err());
        fs::create_dir(&output).unwrap();
        assert!(check_output(&root,&output).is_err());
        fs::write(output.join("fixture"),b"test").unwrap();
        assert_eq!(check_output(&root,&output).unwrap(),fs::canonicalize(&output).unwrap());
        assert!(check_output(&root,&root).is_err());
    }
    #[test] fn preparation_arguments_preserve_path_boundaries(){
        let dir=tempfile::tempdir().unwrap();
        let game=dir.path().join("Minecraft local");
        let server=dir.path().join("server 26.3.jar");
        let root=dir.path().join("Horizon runtime");
        let inputs=Inputs{minecraft:game.clone(),client_jar:game.join("client.jar"),manifest:game.join("version.json"),server_jar:server.clone()};
        let args=prepare_args(&inputs,&root);
        assert_eq!(args.len(),7);
        assert_eq!(args[0],"--prepare");
        assert_eq!(args[1],"--server-jar");
        assert_eq!(args[2],server.as_os_str());
        assert_eq!(args[3],"--minecraft-dir");
        assert_eq!(args[4],game.as_os_str());
        assert_eq!(args[5],"--root");
        assert_eq!(args[6],root.as_os_str());
        assert_eq!(plan_preparation(&game,&server,25,&root,false).unwrap_err().kind(),io::ErrorKind::PermissionDenied);
    }
    #[test] fn verifies_known_digest_and_rejects_corruption(){
        let dir=tempfile::tempdir().unwrap();
        let p=dir.path().join("fixture");
        fs::write(&p,b"abc").unwrap();
        let hash="a9993e364706816aba3e25717850c26c9cd0d89d";
        assert!(verify_file(&p,3,&[hash]).is_ok());
        assert!(verify_file(&p,2,&[hash]).is_err());
        assert!(verify_file(&p,3,&[CLIENT]).is_err());
        fs::write(&p,b"abd").unwrap();
        assert!(verify_file(&p,3,&[hash]).is_err());
    }
    #[test] fn rejects_official_manifest_outside_horizon_pins(){
        for checksum in MANIFESTS {
            assert!(verify_manifest(checksum).is_ok());
        }
        assert_eq!(verify_manifest(INCOMPATIBLE_OFFICIAL_MANIFEST).unwrap_err().kind(),
            io::ErrorKind::Unsupported);
        assert_eq!(verify_manifest("unknown").unwrap_err().kind(),io::ErrorKind::InvalidData);
    }
    #[test] fn requires_local_files_and_java25(){
        let root=tempfile::tempdir().unwrap();
        let game=root.path().join("game");
        fs::create_dir_all(game.join("versions/26.3")).unwrap();
        let server=root.path().join("server.jar");
        fs::write(&server,b"fixture").unwrap();
        assert!(inspect(&game,&server,25).is_err());
        fs::write(game.join("versions/26.3/26.3.json"),b"{}").unwrap();
        fs::write(game.join("versions/26.3/26.3.jar"),b"fixture").unwrap();
        assert!(inspect(&game,&server,21).is_err());
        let found=inspect(&game,&server,25).unwrap();
        assert!(found.client_jar.starts_with(&found.minecraft));
        fs::write(&server,b"").unwrap();
        assert!(inspect(&game,&server,25).is_err());
    }
    #[cfg(unix)]
    #[test] fn rejects_external_symlink(){
        let root=tempfile::tempdir().unwrap();
        let game=root.path().join("game");
        fs::create_dir_all(game.join("versions/26.3")).unwrap();
        let outside=root.path().join("outside.jar");
        fs::write(&outside,b"fixture").unwrap();
        fs::write(game.join("versions/26.3/26.3.json"),b"{}").unwrap();
        std::os::unix::fs::symlink(&outside,game.join("versions/26.3/26.3.jar")).unwrap();
        assert!(inspect(&game,&outside,25).is_err());
    }
}
