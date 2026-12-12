//! Native Java preflight only; authenticated game launch remains with Electron.
use std::{io,path::{Path,PathBuf},time::Duration};
use crate::{engine::{Engine,EngineProfile,PlanError},java::Runtime};

#[derive(Debug,PartialEq,Eq)]
pub struct JavaPlan {
    pub instance:PathBuf,
    pub java_major:u8,
    pub memory_mib:u32,
}
/// Pure planning, no filesystem writes and no credentials or JVM arguments.
pub fn plan(profile:&EngineProfile,root:&Path,installed:&[u8],memory_mib:u32)->Result<JavaPlan,PlanError>{
    if profile.engine!=Engine::Java||!(1024..=65536).contains(&memory_mib){
        return Err(PlanError::InvalidProfile);
    }
    let p=crate::engine::plan(profile,root,installed,false)?;
    Ok(JavaPlan{instance:p.instance,java_major:p.java_major.ok_or(PlanError::JavaUnavailable)?,memory_mib})
}

/// Probe only a freshly installed, verified provider runtime.
/// Does not accept paths, arguments, or credentials from an imported profile.
/// The runtime and working directory must be private, caller-controlled.
pub fn probe_managed(major:u8,root:&Path)->io::Result<()>{
    if !matches!(major,8|16|17|21|25){return Err(io::ErrorKind::InvalidInput.into());}
    let workspace=tempfile::tempdir_in(root)?;
    let runtimes=workspace.path().join("runtimes");
    let instance=workspace.path().join("instance");
    std::fs::create_dir(&runtimes)?;
    std::fs::create_dir(&instance)?;
    let releases=crate::adoptium::latest(major)?;
    let release=releases.first().ok_or(io::ErrorKind::NotFound)?;
    let runtime=crate::adoptium::install(release,&runtimes)?;
    probe_runtime(&runtime,major,&runtimes,&instance)
}

fn probe_runtime(runtime:&Runtime,major:u8,root:&Path,instance:&Path)->io::Result<()>{
    let root=std::fs::canonicalize(root)?;
    let home=std::fs::canonicalize(&runtime.home)?;
    let executable=std::fs::canonicalize(&runtime.executable)?;
    if runtime.major!=major||!home.starts_with(&root)||!executable.starts_with(&home){
        return Err(io::ErrorKind::InvalidData.into());
    }
    let status=crate::process::probe(&executable,&std::fs::canonicalize(instance)?,&["-version"],Duration::from_secs(30))?;
    if !status.success(){return Err(io::Error::other(format!("Java runtime probe failed: {status}")));}
    Ok(())
}


// Original fixture (classfile version 49, no external dependencies):
// public final class NovaLaunchProbe {
//   public static void main(String[] args) {
//     if (args.length != 1 || !"nova smoke".equals(args[0])) System.exit(9);
//   }
// }
// Fixed bytecode rather than requiring a system javac or downloading code.
const LAUNCH_FIXTURE:&[u8]=&[
    0xca,0xfe,0xba,0xbe,0x00,0x00,0x00,0x31,0x00,0x16,0x01,0x00,0x0f,0x4e,0x6f,0x76,
    0x61,0x4c,0x61,0x75,0x6e,0x63,0x68,0x50,0x72,0x6f,0x62,0x65,0x07,0x00,0x01,0x01,
    0x00,0x10,0x6a,0x61,0x76,0x61,0x2f,0x6c,0x61,0x6e,0x67,0x2f,0x4f,0x62,0x6a,0x65,
    0x63,0x74,0x07,0x00,0x03,0x01,0x00,0x04,0x6d,0x61,0x69,0x6e,0x01,0x00,0x16,0x28,
    0x5b,0x4c,0x6a,0x61,0x76,0x61,0x2f,0x6c,0x61,0x6e,0x67,0x2f,0x53,0x74,0x72,0x69,
    0x6e,0x67,0x3b,0x29,0x56,0x01,0x00,0x04,0x43,0x6f,0x64,0x65,0x01,0x00,0x0a,0x6e,
    0x6f,0x76,0x61,0x20,0x73,0x6d,0x6f,0x6b,0x65,0x08,0x00,0x08,0x01,0x00,0x10,0x6a,
    0x61,0x76,0x61,0x2f,0x6c,0x61,0x6e,0x67,0x2f,0x53,0x74,0x72,0x69,0x6e,0x67,0x07,
    0x00,0x0a,0x01,0x00,0x06,0x65,0x71,0x75,0x61,0x6c,0x73,0x01,0x00,0x15,0x28,0x4c,
    0x6a,0x61,0x76,0x61,0x2f,0x6c,0x61,0x6e,0x67,0x2f,0x4f,0x62,0x6a,0x65,0x63,0x74,
    0x3b,0x29,0x5a,0x0c,0x00,0x0c,0x00,0x0d,0x0a,0x00,0x0b,0x00,0x0e,0x01,0x00,0x10,
    0x6a,0x61,0x76,0x61,0x2f,0x6c,0x61,0x6e,0x67,0x2f,0x53,0x79,0x73,0x74,0x65,0x6d,
    0x07,0x00,0x10,0x01,0x00,0x04,0x65,0x78,0x69,0x74,0x01,0x00,0x04,0x28,0x49,0x29,
    0x56,0x0c,0x00,0x12,0x00,0x13,0x0a,0x00,0x11,0x00,0x14,0x00,0x21,0x00,0x02,0x00,
    0x04,0x00,0x00,0x00,0x00,0x00,0x01,0x00,0x09,0x00,0x05,0x00,0x06,0x00,0x01,0x00,
    0x07,0x00,0x00,0x00,0x23,0x00,0x03,0x00,0x01,0x00,0x00,0x00,0x17,0x2a,0xbe,0x04,
    0xa0,0x00,0x0e,0x12,0x09,0x2a,0x03,0x32,0xb6,0x00,0x0f,0x9a,0x00,0x08,0x10,0x09,
    0xb8,0x00,0x15,0xb1,0x00,0x00,0x00,0x00,0x00,0x00,
];

// Fixed fixture command composition. No external input, Minecraft token,
// arbitrary main class or classpath can enter the production smoke command.
fn supervised_fixture_arguments(argument:&str)->io::Result<Vec<std::ffi::OsString>>{
    if !matches!(argument,"nova smoke"|"incorrect"){return Err(io::ErrorKind::InvalidInput.into());}
    let preview=LaunchPreview{
        jvm:["-Xms64m","-Xmx128m","-cp","."].map(std::ffi::OsString::from).to_vec(),
        game:vec![argument.into()],
        main_class:"NovaLaunchProbe",
    };
    Ok(compose_process_arguments(preview.jvm,preview.main_class,preview.game))
}

// Internal argument composition only; never log or format the resulting vector.
fn compose_process_arguments(mut jvm:Vec<std::ffi::OsString>,main_class:&str,game:Vec<std::ffi::OsString>)->Vec<std::ffi::OsString>{
    jvm.push(main_class.into());
    jvm.extend(game);
    jvm
}

/// Execute a real JVM class under the managed supervisor with fixed arguments.
/// No account data, Minecraft files, arbitrary classpath, or renderer input.
pub fn smoke_class(root:&Path)->io::Result<()>{
    smoke_official_templates()?;
    let workspace=tempfile::tempdir_in(root)?;
    let runtime_root=workspace.path().join("runtime");
    let instance=workspace.path().join("instance with spaces");
    std::fs::create_dir(&runtime_root)?;
    std::fs::create_dir(&instance)?;
    let releases=crate::adoptium::latest(21)?;
    let runtime=crate::adoptium::install(releases.first().ok_or(io::ErrorKind::NotFound)?,&runtime_root)?;
    probe_runtime(&runtime,21,&runtime_root,&instance)?;
    let instance=std::fs::canonicalize(instance)?;
    std::fs::write(instance.join("NovaLaunchProbe.class"),LAUNCH_FIXTURE)?;
    let executable=std::fs::canonicalize(&runtime.executable)?;
    let home=std::fs::canonicalize(&runtime.home)?;
    // Exercise the same internal argument-composition boundary used by the
    // authenticated prototype, but execute only the fixed original fixture.
    let fixture_args=supervised_fixture_arguments("nova smoke")?;
    if !crate::process::run(&executable,&instance,&fixture_args,Duration::from_secs(30),Some(&home))?.success(){
        return Err(io::Error::other("Composed Java fixture execution failed"));
    }
    // Relative classpath is safe here: the current directory is freshly created.
    // Test an argument containing a space and an intentional nonzero exit.
    let run=|argument:&str|{
        let args=["-Xms64m","-Xmx128m","-cp",".","NovaLaunchProbe",argument].map(std::ffi::OsString::from);
        crate::process::run(&executable,&instance,&args,Duration::from_secs(30),Some(&home))
    };
    if !run("nova smoke")?.success(){return Err(io::Error::other("Java class execution failed"));}
    if run("incorrect")?.code()!=Some(9){return Err(io::Error::other("Java exit status mismatch"));}
    Ok(())
}


/// Prepared vanilla workspace, not an authenticated session or executable command.
/// Paths are private; the caller must retain exclusive control over the workspace.
#[derive(Debug)]
pub struct PreparedVanilla {
    workspace:PathBuf,
    instance:PathBuf,
    runtime:Runtime,
    client:PathBuf,
    libraries:Vec<PathBuf>,
    assets:PathBuf,
    asset_id:String,
    memory_mib:u32,
    argument_templates:crate::mojang::ArgumentTemplates,
}
impl PreparedVanilla {
    pub fn workspace(&self)->&Path{&self.workspace}
    pub fn instance(&self)->&Path{&self.instance}
    pub fn assets(&self)->&Path{&self.assets}
    pub fn asset_id(&self)->&str{&self.asset_id}
    pub fn library_count(&self)->usize{self.libraries.len()}
    pub fn java_major(&self)->u8{self.runtime.major}
    pub fn client_path(&self)->&Path{&self.client}
    pub fn memory_mib(&self)->u32{self.memory_mib}
}
// Check the real path and type while the temporary workspace is still owned.
// A failure before keep() removes the incomplete workspace automatically.
fn validate_workspace_entry(base:&Path,entry:&Path,directory:bool)->io::Result<()>{
    if !base.is_absolute()||entry==base||!entry.starts_with(base){
        return Err(io::ErrorKind::InvalidInput.into());
    }
    let metadata=std::fs::symlink_metadata(entry)?;
    if (directory&&!metadata.is_dir())||(!directory&&!metadata.is_file()){
        return Err(io::ErrorKind::InvalidData.into());
    }
    let canonical=std::fs::canonicalize(entry)?;
    if canonical!=entry||!canonical.starts_with(base){
        return Err(io::ErrorKind::InvalidData.into());
    }
    Ok(())
}
fn validate_vanilla_request(profile:&EngineProfile,root:&Path,memory_mib:u32,consent:bool)->io::Result<()>{
    if !consent{return Err(io::ErrorKind::PermissionDenied.into());}
    if profile.minecraft!="1.21.11"||profile.loader!="vanilla"{
        return Err(io::ErrorKind::Unsupported.into());
    }
    let p=plan(profile,root,&[21],memory_mib).map_err(|_|io::ErrorKind::InvalidInput)?;
    if p.java_major!=21||!root.is_absolute(){return Err(io::ErrorKind::InvalidInput.into());}
    Ok(())
}
/// Prepare all official files locally, in a fresh isolated workspace.
/// No credentials, executable overrides, shell commands or game launch.
/// Call only after local consent and the caller's entitlement checks.
/// An incomplete workspace is removed on error; no files are redistributed.
pub fn prepare_vanilla(profile:&EngineProfile,root:&Path,memory_mib:u32,consent:bool)->io::Result<PreparedVanilla>{
    validate_vanilla_request(profile,root,memory_mib,consent)?;
    if !std::fs::symlink_metadata(root)?.is_dir(){return Err(io::ErrorKind::InvalidInput.into());}
    let root=std::fs::canonicalize(root)?;
    let workspace=tempfile::Builder::new().prefix("nova-vanilla-").tempdir_in(&root)?;
    let base=std::fs::canonicalize(workspace.path())?;
    let runtime_root=base.join("runtime");
    let libraries_root=base.join("libraries");
    let client_root=base.join("client");
    let assets=base.join("assets");
    let instance=base.join("instance");
    let natives=base.join("natives");
    for path in [&runtime_root,&libraries_root,&client_root,&assets,&instance,&natives]{
        std::fs::create_dir(path)?;
    }
    let manifest=crate::mojang::resolve()?;
    let asset_plan=crate::mojang::resolve_assets(&manifest)?;
    let releases=crate::adoptium::latest(21)?;
    let runtime=crate::adoptium::install(releases.first().ok_or(io::ErrorKind::NotFound)?,&runtime_root)?;
    probe_runtime(&runtime,21,&runtime_root,&instance)?;
    let libraries=crate::mojang::cache_libraries(&manifest,&libraries_root)?;
    crate::mojang::validate_natives(&manifest,&libraries_root)?;
    let client=crate::mojang::cache_client(&manifest,&client_root,true)?;
    let count=crate::mojang::cache_assets(&asset_plan,&assets,true)?;
    if libraries.len()!=manifest.libraries.len()||count!=asset_plan.unique_count(){
        return Err(io::ErrorKind::InvalidData.into());
    }
    let asset_id=asset_plan.id().to_owned();
    let argument_templates=manifest.argument_templates().clone();
    for dir in [&runtime_root,&libraries_root,&client_root,&assets,&instance,&natives]{
        validate_workspace_entry(&base,dir,true)?;
    }
    for file in libraries.iter().chain(std::iter::once(&client)){
        validate_workspace_entry(&base,file,false)?;
    }
    // Recheck every prepared JAR against the original manifest before
    // retaining the workspace. A failed check leaves no completed install.
    for (file,artifact) in libraries.iter().zip(&manifest.libraries){
        crate::mojang::revalidate_artifact(file,artifact)?;
    }
    crate::mojang::revalidate_artifact(&client,&manifest.client)?;
    let _retained=workspace.keep();
    Ok(PreparedVanilla{workspace:base,instance,runtime,client,libraries,assets,asset_id,memory_mib,argument_templates})
}


/// Non-secret portion of the vanilla 1.21.11 launch plan.
/// Deliberately lacks authentication arguments and cannot execute a game.
/// The caller must not treat this as a ready-to-run authenticated command.
#[derive(Debug)]
pub struct LaunchPreview{
    pub jvm:Vec<std::ffi::OsString>,
    pub game:Vec<std::ffi::OsString>,
    pub main_class:&'static str,
}
fn preview_args(base:&Path,instance:&Path,assets:&Path,asset_id:&str,libraries:&[PathBuf],client:&Path,memory_mib:u32,resolution:Option<(u32,u32)>)->io::Result<LaunchPreview>{
    use std::ffi::OsString;
    let invalid=||io::Error::from(io::ErrorKind::InvalidInput);
    if !base.is_absolute()||!instance.starts_with(base)||!assets.starts_with(base)
        ||!client.starts_with(base)||libraries.is_empty()||libraries.len()>512
        ||!libraries.iter().all(|p|p.is_absolute()&&p.starts_with(base))
        ||!(1024..=65536).contains(&memory_mib)||asset_id.is_empty()||asset_id.len()>32
        ||!asset_id.bytes().all(|b|b.is_ascii_digit()){return Err(invalid());}
    if resolution.is_some_and(|(w,h)|!(320..=16384).contains(&w)||!(240..=16384).contains(&h)){return Err(invalid());}
    let cp=std::env::join_paths(libraries.iter().map(PathBuf::as_path).chain(std::iter::once(client))).map_err(|_|invalid())?;
    let mut jvm=vec![OsString::from("-Xms512m"),OsString::from(format!("-Xmx{memory_mib}m"))];
    if cfg!(target_os="macos"){jvm.push("-XstartOnFirstThread".into());}
    jvm.extend([OsString::from("-Dminecraft.launcher.brand=NovaPX"),OsString::from("-Dminecraft.launcher.version=2.0-preview"),OsString::from("-cp"),cp]);
    let mut game=vec![OsString::from("--version"),"1.21.11".into(),"--gameDir".into(),instance.as_os_str().to_owned(),
        "--assetsDir".into(),assets.as_os_str().to_owned(),"--assetIndex".into(),asset_id.into(),"--versionType".into(),"release".into()];
    if let Some((w,h))=resolution{game.extend([OsString::from("--width"),w.to_string().into(),"--height".into(),h.to_string().into()]);}
    Ok(LaunchPreview{jvm,game,main_class:"net.minecraft.client.main.Main"})
}
// Resolve only known, non-secret placeholders. Account placeholders remain
// literal in this non-executable preview; unknown placeholders fail closed.
fn substitute_public_template(template:&str,values:&[(&str,&std::ffi::OsStr)],game:bool)->io::Result<std::ffi::OsString>{
    use std::ffi::OsString;
    let invalid=||io::Error::from(io::ErrorKind::InvalidData);
    let mut out=OsString::new();
    let mut rest=template;
    while let Some(start)=rest.find("${"){
        out.push(&rest[..start]);
        let after=&rest[start+2..];
        let end=after.find('}').ok_or_else(invalid)?;
        let key=&after[..end];
        if let Some((_,value))=values.iter().find(|(name,_)|*name==key){
            out.push(value);
        }else if game&&matches!(key,"auth_player_name"|"auth_uuid"|"auth_access_token"|"auth_xuid"|"clientid"|"user_type"|"auth_session"|"user_properties"){
            out.push(&rest[start..start+2+end+1]);
        }else{return Err(io::ErrorKind::Unsupported.into());}
        rest=&after[end+1..];
    }
    out.push(rest);
    Ok(out)
}

/// Native-only account metadata validation, independent of OAuth transport.
/// These checks are not proof of ownership, token validity or entitlement.
fn validate_account_identity(name:&str,uuid:&str)->io::Result<()>{
    if !(3..=16).contains(&name.len())||!name.bytes().all(|b|b.is_ascii_alphanumeric()||b==b'_')
        ||uuid.len()!=32||!uuid.bytes().all(|b|b.is_ascii_hexdigit())
        ||uuid.bytes().all(|b|b==b'0'){
        return Err(io::ErrorKind::InvalidInput.into());
    }
    Ok(())
}

/// Validate an account identity before a future authenticated handoff.
/// Does not accept tokens, make network requests or authorize launching.
pub fn check_account_identity(name:&str,uuid:&str)->io::Result<()>{
    validate_account_identity(name,uuid)
}

/// Verify the Minecraft profile associated with a short-lived Minecraft
/// access token. Only the official fixed HTTPS endpoint receives the token.
/// No refresh tokens, renderer IPC, disk persistence, or launch authorization.
/// A matching profile is not independent proof of a permanent purchase.
pub fn verify_minecraft_profile(token:&str,name:&str,uuid:&str)->io::Result<()>{
    use std::io::Read;
    validate_account_identity(name,uuid)?;
    if token.is_empty()||token.len()>16384||!token.bytes().all(|b|(33..=126).contains(&b)){
        return Err(io::ErrorKind::InvalidInput.into());
    }
    let client=reqwest::blocking::Client::builder()
        .https_only(true).no_proxy().redirect(reqwest::redirect::Policy::none())
        .connect_timeout(Duration::from_secs(10)).timeout(Duration::from_secs(30))
        .build().map_err(|_|io::Error::other("Minecraft verification client unavailable"))?;
    let response=client.get("https://api.minecraftservices.com/minecraft/profile")
        .bearer_auth(token).header(reqwest::header::ACCEPT_ENCODING,"identity")
        .send().map_err(|_|io::Error::other("Minecraft profile verification failed"))?;
    match response.status().as_u16(){
        200=>{},
        401|403|404=>return Err(io::ErrorKind::PermissionDenied.into()),
        _=>return Err(io::Error::other("Minecraft profile service unavailable")),
    }
    const LIMIT:u64=256*1024;
    if response.content_length().is_some_and(|n|n>LIMIT)
        ||response.headers().get(reqwest::header::CONTENT_ENCODING).is_some_and(|v|v.as_bytes()!=b"identity"){
        return Err(io::ErrorKind::InvalidData.into());
    }
    let mut body=Vec::new();
    response.take(LIMIT+1).read_to_end(&mut body).map_err(|_|io::Error::other("Minecraft profile response failed"))?;
    if body.len() as u64>LIMIT{return Err(io::ErrorKind::InvalidData.into());}
    verify_profile_response(&body,name,uuid)
}

/// Conservative entitlement preflight for the native experimental launcher.
/// Requires a recognized Java entitlement and a matching official profile.
/// This does not establish perpetual ownership or support every subscription
/// entitlement variant. No token is persisted or returned to the caller.
pub fn verify_java_access(token:&str,name:&str,uuid:&str)->io::Result<()>{
    use std::io::Read;
    validate_account_identity(name,uuid)?;
    if token.is_empty()||token.len()>16384||!token.bytes().all(|b|(33..=126).contains(&b)){
        return Err(io::ErrorKind::InvalidInput.into());
    }
    let client=reqwest::blocking::Client::builder()
        .https_only(true).no_proxy().redirect(reqwest::redirect::Policy::none())
        .connect_timeout(Duration::from_secs(10)).timeout(Duration::from_secs(30))
        .build().map_err(|_|io::Error::other("Minecraft entitlement client unavailable"))?;
    let response=client.get("https://api.minecraftservices.com/entitlements/mcstore")
        .bearer_auth(token).header(reqwest::header::ACCEPT_ENCODING,"identity")
        .send().map_err(|_|io::Error::other("Minecraft entitlement request failed"))?;
    match response.status().as_u16(){
        200=>{},
        401|403|404=>return Err(io::ErrorKind::PermissionDenied.into()),
        _=>return Err(io::Error::other("Minecraft entitlement service unavailable")),
    }
    const LIMIT:u64=256*1024;
    if response.content_length().is_some_and(|n|n>LIMIT)
        ||response.headers().get(reqwest::header::CONTENT_ENCODING).is_some_and(|v|v.as_bytes()!=b"identity"){
        return Err(io::ErrorKind::InvalidData.into());
    }
    let mut body=Vec::new();
    response.take(LIMIT+1).read_to_end(&mut body).map_err(|_|io::Error::other("Minecraft entitlement response failed"))?;
    if body.len() as u64>LIMIT{return Err(io::ErrorKind::InvalidData.into());}
    verify_entitlements_response(&body)?;
    verify_minecraft_profile(token,name,uuid)
}

fn verify_entitlements_response(body:&[u8])->io::Result<()>{
    #[derive(serde::Deserialize)]
    struct Item{name:String}
    #[derive(serde::Deserialize)]
    struct Entitlements{items:Vec<Item>}
    let data:Entitlements=serde_json::from_slice(body).map_err(|_|io::ErrorKind::InvalidData)?;
    if data.items.len()>1024{return Err(io::ErrorKind::InvalidData.into());}
    if !data.items.iter().any(|item|matches!(item.name.as_str(),"game_minecraft"|"product_minecraft")){
        return Err(io::ErrorKind::PermissionDenied.into());
    }
    Ok(())
}

fn verify_profile_response(body:&[u8],name:&str,uuid:&str)->io::Result<()>{
    #[derive(serde::Deserialize)]
    struct Profile{ id:String, name:String }
    let profile:Profile=serde_json::from_slice(body).map_err(|_|io::ErrorKind::InvalidData)?;
    validate_account_identity(&profile.name,&profile.id)?;
    if !profile.id.eq_ignore_ascii_case(uuid)||profile.name!=name{
        return Err(io::ErrorKind::PermissionDenied.into());
    }
    Ok(())
}

/// Bounded, one-shot request from a trusted local parent via an anonymous pipe.
/// The token is never returned or formatted. No executable path or command
/// arguments are accepted. This is a preflight protocol, not a game launcher.
#[derive(serde::Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct AccessRequest {
    schema:u8,
    pub(crate) name:String,
    pub(crate) uuid:String,
    pub(crate) access_token:String,
}
pub(crate) fn parse_access_request(reader:impl io::Read)->io::Result<AccessRequest>{
    use std::io::Read;
    const LIMIT:u64=32768;
    let mut bytes=Vec::new();
    reader.take(LIMIT+1).read_to_end(&mut bytes)?;
    if bytes.len() as u64>LIMIT{return Err(io::ErrorKind::InvalidData.into());}
    let request:AccessRequest=serde_json::from_slice(&bytes).map_err(|_|io::ErrorKind::InvalidData)?;
    if request.schema!=1{return Err(io::ErrorKind::Unsupported.into());}
    validate_account_identity(&request.name,&request.uuid)?;
    if request.access_token.is_empty()||request.access_token.len()>16384
        ||!request.access_token.bytes().all(|b|(33..=126).contains(&b)){
        return Err(io::ErrorKind::InvalidInput.into());
    }
    Ok(request)
}
/// Experimental local preflight; call only from a trusted native parent.
/// Network authorization is checked afresh, not cached as a launch grant.
pub fn verify_access_pipe(reader:impl io::Read)->io::Result<()>{
    let request=parse_access_request(reader)?;
    verify_java_access(&request.access_token,&request.name,&request.uuid)
}

#[cfg(test)]
// Account arguments are resolved only as complete, known placeholders.
// Never run a second interpolation pass over public paths or secret values.
// Intentionally no Debug, Serialize, public getter, or process execution.
struct AuthenticatedArguments {
    args:Vec<std::ffi::OsString>,
}
#[cfg(test)]
fn bind_account_arguments(templates:&[String],request:&AccessRequest,xuid:&str,client_id:&str)->io::Result<AuthenticatedArguments>{
    use std::ffi::OsString;
    validate_account_identity(&request.name,&request.uuid)?;
    if request.access_token.is_empty()||request.access_token.len()>16384
        ||!request.access_token.bytes().all(|b|(33..=126).contains(&b))
        ||xuid.is_empty()||xuid.len()>20||!xuid.bytes().all(|b|b.is_ascii_digit())
        ||client_id.is_empty()||client_id.len()>128||!client_id.bytes().all(|b|b.is_ascii_alphanumeric()||b==b'-'){
        return Err(io::ErrorKind::InvalidInput.into());
    }
    let mut args=Vec::new();
    let mut token_count=0;
    let mut name_count=0;
    let mut uuid_count=0;
    for arg in templates{
        let value=match arg.as_str(){
            "${auth_player_name}"=>{name_count+=1;request.name.as_str()},
            "${auth_uuid}"=>{uuid_count+=1;request.uuid.as_str()},
            "${auth_access_token}"=>{token_count+=1;request.access_token.as_str()},
            "${auth_xuid}"=>xuid,
            "${clientid}"=>client_id,
            "${user_type}"=>"msa",
            "${user_properties}"=>"{}",
            other if !other.contains("${")=>other,
            _=>return Err(io::ErrorKind::Unsupported.into()),
        };
        args.push(OsString::from(value));
    }
    if token_count!=1||name_count!=1||uuid_count!=1{return Err(io::ErrorKind::InvalidData.into());}
    Ok(AuthenticatedArguments{args})
}

#[cfg(test)]
fn combine_authenticated_preview(preview:LaunchPreview,templates:&[String],bound:AuthenticatedArguments)->io::Result<AuthenticatedArguments>{
    if preview.game.len()!=templates.len()||bound.args.len()!=templates.len(){return Err(io::ErrorKind::InvalidData.into());}
    let mut args=Vec::new();
    for ((template,public),authenticated) in templates.iter().zip(preview.game).zip(bound.args){
        if matches!(template.as_str(),"${auth_player_name}"|"${auth_uuid}"|"${auth_access_token}"|"${auth_xuid}"|"${clientid}"|"${user_type}"|"${user_properties}"){
            args.push(authenticated);
        }else if template.contains("${auth_")||template.contains("${clientid}")||template.contains("${user_type}")||template.contains("${user_properties}"){
            return Err(io::ErrorKind::Unsupported.into());
        }else{args.push(public);}
    }
    Ok(AuthenticatedArguments{args:compose_process_arguments(preview.jvm,preview.main_class,args)})
}

/// Validate selected live official templates with non-secret sample values.
/// No game files, account credentials or game execution are required.
pub fn smoke_official_templates()->io::Result<()>{
    use std::ffi::OsStr;
    let plan=crate::mojang::resolve()?;
    let (os,arch)=match (std::env::consts::OS,std::env::consts::ARCH){
        ("windows","x86_64")=>("windows","x86_64"),
        ("linux","x86_64")=>("linux","x86_64"),
        ("macos","aarch64")=>("osx","arm64"),
        _=>return Err(io::ErrorKind::Unsupported.into()),
    };
    let values=[
        ("classpath",OsStr::new("fixture-classpath")),("version_name",OsStr::new("1.21.11")),
        ("game_directory",OsStr::new("fixture instance")),("assets_root",OsStr::new("fixture assets")),
        ("assets_index_name",OsStr::new("29")),("version_type",OsStr::new("release")),
        ("launcher_name",OsStr::new("NovaPX")),("launcher_version",OsStr::new("2.0-preview")),
        ("library_directory",OsStr::new("fixture libraries")),("natives_directory",OsStr::new("fixture natives")),
        ("classpath_separator",OsStr::new(if cfg!(windows){";"}else{":"})),
        ("resolution_width",OsStr::new("1280")),("resolution_height",OsStr::new("720")),
    ];
    for custom in [false,true]{
        let (jvm,game)=plan.argument_templates().select(os,arch,custom)?;
        for arg in &jvm{substitute_public_template(arg,&values,false)?;}
        for arg in &game{substitute_public_template(arg,&values,true)?;}
        for (flag,placeholder) in [("--username","${auth_player_name}"),("--uuid","${auth_uuid}"),("--accessToken","${auth_access_token}")]{
            if game.windows(2).filter(|pair|pair[0]==flag&&pair[1]==placeholder).count()!=1{
                return Err(io::Error::other("Official account argument layout changed"));
            }
        }
        if game.iter().any(|a|a=="--width")!=custom||game.iter().any(|a|a=="--height")!=custom{
            return Err(io::Error::other("Official resolution argument layout changed"));
        }
    }
    println!("NOVA_MOJANG_ARGUMENTS PASS");
    Ok(())
}

impl PreparedVanilla{
    /// Selected official manifest templates, still unsubstituted and non-executable.
    /// No authentication values are accepted or stored.
    pub fn official_argument_templates(&self,custom_resolution:bool)->io::Result<(Vec<String>,Vec<String>)>{
        let os=match std::env::consts::OS{
            "windows"=>"windows",
            "linux"=>"linux",
            "macos"=>"osx",
            _=>return Err(io::ErrorKind::Unsupported.into()),
        };
        self.argument_templates.select(os,if std::env::consts::ARCH=="aarch64"{"arm64"}else{std::env::consts::ARCH},custom_resolution)
    }
    /// Resolve public values from the verified workspace, leaving account
    /// placeholders unresolved. Never use this preview as a process command.
    fn resolve_official_preview(&self,resolution:Option<(u32,u32)>)->io::Result<LaunchPreview>{
        use std::ffi::{OsStr,OsString};
        // Reuse validation of paths, memory, asset ID and resolution.
        let checked=self.launch_preview(resolution)?;
        let cp=checked.jvm.last().ok_or(io::ErrorKind::InvalidData)?;
        let (width,height)=resolution.unwrap_or((0,0));
        let width=width.to_string();
        let height=height.to_string();
        let library_dir=self.workspace.join("libraries");
        let natives_dir=self.workspace.join("natives");
        let values=[
            ("classpath",cp.as_os_str()),("version_name",OsStr::new("1.21.11")),
            ("game_directory",self.instance.as_os_str()),("assets_root",self.assets.as_os_str()),
            ("assets_index_name",OsStr::new(&self.asset_id)),("version_type",OsStr::new("release")),
            ("launcher_name",OsStr::new("NovaPX")),("launcher_version",OsStr::new("2.0-preview")),
            ("library_directory",library_dir.as_os_str()),("natives_directory",natives_dir.as_os_str()),
            ("classpath_separator",OsStr::new(if cfg!(windows){";"}else{":"})),
            ("resolution_width",OsStr::new(&width)),("resolution_height",OsStr::new(&height)),
        ];
        let (jvm,game)=self.official_argument_templates(resolution.is_some())?;
        let mut resolved_jvm=vec![OsString::from("-Xms512m"),OsString::from(format!("-Xmx{}m",self.memory_mib))];
        for arg in jvm{resolved_jvm.push(substitute_public_template(&arg,&values,false)?);}
        let resolved_game=game.iter().map(|arg|substitute_public_template(arg,&values,true)).collect::<io::Result<Vec<_>>>()?;
        Ok(LaunchPreview{jvm:resolved_jvm,game:resolved_game,main_class:checked.main_class})
    }
    /// Public preview remains credential-free.
    pub fn official_launch_preview(&self,resolution:Option<(u32,u32)>)->io::Result<LaunchPreview>{
        self.resolve_official_preview(resolution)
    }
    // Test-only combined builder: resolve each original template exactly once.
    // Never interpolate a path or a token that happens to contain ${...}.
    #[cfg(test)]
    fn authenticated_preview(&self,resolution:Option<(u32,u32)>,request:&AccessRequest,xuid:&str,client_id:&str)->io::Result<AuthenticatedArguments>{
        let preview=self.resolve_official_preview(resolution)?;
        let (_,templates)=self.official_argument_templates(resolution.is_some())?;
        if templates.len()!=preview.game.len(){return Err(io::ErrorKind::InvalidData.into());}
        let auth_templates:Vec<String>=templates.iter().map(|arg|{
            if matches!(arg.as_str(),"${auth_player_name}"|"${auth_uuid}"|"${auth_access_token}"|"${auth_xuid}"|"${clientid}"|"${user_type}"|"${user_properties}"){
                arg.clone()
            }else{"nova-public-argument".into()}
        }).collect();
        let bound=bind_account_arguments(&auth_templates,request,xuid,client_id)?;
        combine_authenticated_preview(preview,&templates,bound)
    }
    pub fn launch_preview(&self,resolution:Option<(u32,u32)>)->io::Result<LaunchPreview>{
        preview_args(&self.workspace,&self.instance,&self.assets,&self.asset_id,&self.libraries,&self.client,self.memory_mib,resolution)
    }
}

#[cfg(test)]
mod tests{
    use super::*;
    fn profile()->EngineProfile{
        EngineProfile{schema:1,id:"nova-test".into(),engine:Engine::Java,minecraft:"1.21.11".into(),loader:"fabric".into()}
    }
    #[test] fn supervised_fixture_command_is_fixed_and_preserves_spaces(){
        use std::ffi::OsString;
        let args=supervised_fixture_arguments("nova smoke").unwrap();
        assert_eq!(args,["-Xms64m","-Xmx128m","-cp",".","NovaLaunchProbe","nova smoke"].map(OsString::from).to_vec());
        assert!(supervised_fixture_arguments("external command").is_err());
    }
    #[test] fn combined_arguments_do_not_reinterpret_public_paths(){
        use std::ffi::OsString;
        let raw=br#"{"schema":1,"name":"Nova_Player","uuid":"0123456789abcdef0123456789abcdef","access_token":"fixture-token"}"#;
        let request=parse_access_request(&raw[..]).unwrap();
        let templates=["${game_directory}","${auth_player_name}","${auth_uuid}","${auth_access_token}"].map(str::to_owned);
        let preview=LaunchPreview{jvm:vec!["-Xmx4096m".into()],game:vec!["literal-${auth_access_token}".into(),"${auth_player_name}".into(),"${auth_uuid}".into(),"${auth_access_token}".into()],main_class:"net.minecraft.client.main.Main"};
        let bindings=["public","${auth_player_name}","${auth_uuid}","${auth_access_token}"].map(str::to_owned);
        let bound=bind_account_arguments(&bindings,&request,"12345","fixture-client").unwrap();
        let args=combine_authenticated_preview(preview,&templates,bound).unwrap().args;
        assert_eq!(args[2],OsString::from("literal-${auth_access_token}"));
        assert_eq!(args[5],OsString::from("fixture-token"));
    }
    #[test] fn authenticated_arguments_bind_once_and_reject_unknowns(){
        let raw=br#"{"schema":1,"name":"Nova_Player","uuid":"0123456789abcdef0123456789abcdef","access_token":"fixture-token"}"#;
        let request=parse_access_request(&raw[..]).unwrap();
        let templates=["--username","${auth_player_name}","--uuid","${auth_uuid}","--accessToken","${auth_access_token}","--xuid","${auth_xuid}","--clientId","${clientid}","--userType","${user_type}"].map(str::to_owned);
        let result=bind_account_arguments(&templates,&request,"12345","fixture-client").unwrap();
        assert_eq!(result.args[5],std::ffi::OsString::from("fixture-token"));
        assert_eq!(result.args[11],std::ffi::OsString::from("msa"));
        let mut bad=templates.to_vec();
        bad.push("${unknown}".into());
        assert!(bind_account_arguments(&bad,&request,"12345","fixture-client").is_err());
        let mut duplicate=templates.to_vec();
        duplicate.push("${auth_access_token}".into());
        assert!(bind_account_arguments(&duplicate,&request,"12345","fixture-client").is_err());
        assert!(bind_account_arguments(&templates,&request,"invalid","fixture-client").is_err());
        assert!(bind_account_arguments(&templates[..4],&request,"12345","fixture-client").is_err());
    }
    #[test] fn access_pipe_rejects_unknown_fields_and_bad_protocol(){
        let valid=br#"{"schema":1,"name":"Nova_Player","uuid":"0123456789abcdef0123456789abcdef","access_token":"fixture"}"#;
        assert!(parse_access_request(&valid[..]).is_ok());
        let extra=br#"{"schema":1,"name":"Nova_Player","uuid":"0123456789abcdef0123456789abcdef","access_token":"fixture","command":"anything"}"#;
        assert!(parse_access_request(&extra[..]).is_err());
        assert!(parse_access_request(&b"{}"[..]).is_err());
        assert!(parse_access_request(&vec![b' ';32769][..]).is_err());
        let bad=br#"{"schema":2,"name":"Nova_Player","uuid":"0123456789abcdef0123456789abcdef","access_token":"fixture"}"#;
        assert!(parse_access_request(&bad[..]).is_err());
    }
    #[test] fn java_entitlements_fail_closed(){
        assert!(verify_entitlements_response(br#"{"items":[{"name":"game_minecraft"}]}"#).is_ok());
        assert!(verify_entitlements_response(br#"{"items":[{"name":"product_minecraft"}]}"#).is_ok());
        assert_eq!(verify_entitlements_response(br#"{"items":[]}"#).unwrap_err().kind(),io::ErrorKind::PermissionDenied);
        assert!(verify_entitlements_response(br#"{"items":[{"name":"unrelated"}]}"#).is_err());
        assert!(verify_entitlements_response(br#"{"items":[{}]}"#).is_err());
        assert!(verify_entitlements_response(b"{}").is_err());
        assert!(verify_java_access("", "Nova_Player","0123456789abcdef0123456789abcdef").is_err());
    }
    #[test] fn minecraft_profile_must_match_authenticated_identity(){
        let id="0123456789abcdef0123456789abcdef";
        let body=br#"{"id":"0123456789abcdef0123456789abcdef","name":"Nova_Player"}"#;
        assert!(verify_profile_response(body,"Nova_Player",id).is_ok());
        assert!(verify_profile_response(body,"Other_Player",id).is_err());
        assert!(verify_profile_response(body,"Nova_Player","1123456789abcdef0123456789abcdef").is_err());
        assert!(verify_profile_response(b"{}", "Nova_Player",id).is_err());
        assert!(verify_minecraft_profile("", "Nova_Player",id).is_err());
        assert!(verify_minecraft_profile("invalid\nheader", "Nova_Player",id).is_err());
    }
    #[test] fn account_identity_rejects_malformed_values(){
        let id="0123456789abcdef0123456789abcdef";
        assert!(check_account_identity("Nova_Player",id).is_ok());
        assert!(check_account_identity("ab",id).is_err());
        assert!(check_account_identity("Nova Player",id).is_err());
        assert!(check_account_identity("Nova_Player","00000000000000000000000000000000").is_err());
        assert!(check_account_identity("Nova_Player","invalid").is_err());
    }
    #[test] fn public_substitution_preserves_native_paths_and_rejects_unknowns(){
        use std::ffi::{OsStr,OsString};
        let values=[("game_directory",OsStr::new("folder with spaces"))];
        assert_eq!(substitute_public_template("-Dpath=${game_directory}",&values,false).unwrap(),OsString::from("-Dpath=folder with spaces"));
        assert_eq!(substitute_public_template("${auth_access_token}",&values,true).unwrap(),OsString::from("${auth_access_token}"));
        assert!(substitute_public_template("${auth_access_token}",&values,false).is_err());
        assert!(substitute_public_template("${unknown}",&values,true).is_err());
        assert!(substitute_public_template("${game_directory",&values,true).is_err());
    }
    #[test] fn preview_keeps_paths_and_classpath_as_os_arguments(){
        let dir=tempfile::tempdir().unwrap();
        let base=dir.path();
        let lib=base.join("library with space.jar");
        let client=base.join("client.jar");
        let p=preview_args(base,&base.join("instance with spaces"),&base.join("assets"),"29",&[lib.clone()],&client,4096,Some((1280,720))).unwrap();
        assert_eq!(p.main_class,"net.minecraft.client.main.Main");
        assert!(p.jvm.contains(&std::ffi::OsString::from("-Xmx4096m")));
        assert_eq!(std::env::split_paths(p.jvm.last().unwrap()).collect::<Vec<_>>(),vec![lib.clone(),client.clone()]);
        assert!(p.game.contains(&std::ffi::OsString::from("29")));
        assert!(!p.game.iter().any(|a|a=="--accessToken"||a=="--username"));
        assert!(preview_args(base,&base.join("instance"),&base.join("assets"),"../29",&[lib.clone()],&client,4096,None).is_err());
        assert!(preview_args(base,&base.join("instance"),&base.join("assets"),"29",&[lib.clone()],&client,4096,Some((0,720))).is_err());
        assert!(preview_args(base,&base.join("instance"),&base.join("assets"),"29",&[PathBuf::from("relative.jar")],&client,4096,None).is_err());
    }
    #[test] fn workspace_validation_requires_contained_entries_of_expected_type(){
        let root=tempfile::tempdir().unwrap();
        let base=std::fs::canonicalize(root.path()).unwrap();
        let dir=base.join("natives");
        std::fs::create_dir(&dir).unwrap();
        let file=dir.join("fixture.jar");
        std::fs::write(&file,b"fixture").unwrap();
        assert!(validate_workspace_entry(&base,&dir,true).is_ok());
        assert!(validate_workspace_entry(&base,&file,false).is_ok());
        assert!(validate_workspace_entry(&base,&dir,false).is_err());
        assert!(validate_workspace_entry(&base,&file,true).is_err());
        assert!(validate_workspace_entry(&base,&base,true).is_err());
        assert!(validate_workspace_entry(&base,&base.join("missing"),false).is_err());
        let outside=tempfile::tempdir().unwrap();
        assert!(validate_workspace_entry(&base,outside.path(),true).is_err());
        #[cfg(unix)]
        {
            let link=base.join("link");
            std::os::unix::fs::symlink(outside.path(),&link).unwrap();
            assert!(validate_workspace_entry(&base,&link,true).is_err());
        }
    }
    #[test] fn vanilla_preparation_rejects_unsupported_requests_before_io(){
        let dir=tempfile::tempdir().unwrap();
        let missing=dir.path().join("missing");
        let mut p=profile();
        p.loader="vanilla".into();
        assert!(validate_vanilla_request(&p,&missing,4096,true).is_ok());
        assert_eq!(prepare_vanilla(&p,&missing,4096,false).unwrap_err().kind(),io::ErrorKind::PermissionDenied);
        assert!(prepare_vanilla(&p,&missing,4096,true).is_err());
        assert!(validate_vanilla_request(&p,&missing,0,true).is_err());
        p.loader="fabric".into();
        assert_eq!(prepare_vanilla(&p,&missing,4096,true).unwrap_err().kind(),io::ErrorKind::Unsupported);
        assert!(!missing.exists());
    }
    #[test] fn plans_java_without_creating_instance(){
        let dir=tempfile::tempdir().unwrap();
        let p=plan(&profile(),dir.path(),&[17,21,25],4096).unwrap();
        assert_eq!(p.java_major,21);
        assert_eq!(p.memory_mib,4096);
        assert_eq!(p.instance,dir.path().join("instances/java/nova-test"));
        assert!(!p.instance.exists());
    }
    #[test] fn rejects_wrong_engine_memory_and_runtime(){
        let dir=tempfile::tempdir().unwrap();
        let mut p=profile();
        assert_eq!(plan(&p,dir.path(),&[21],0),Err(PlanError::InvalidProfile));
        assert_eq!(plan(&p,dir.path(),&[21],65537),Err(PlanError::InvalidProfile));
        assert_eq!(plan(&p,dir.path(),&[17],4096),Err(PlanError::JavaUnavailable));
        p.engine=Engine::Horizon;
        assert_eq!(plan(&p,dir.path(),&[21],4096),Err(PlanError::InvalidProfile));
    }
}
