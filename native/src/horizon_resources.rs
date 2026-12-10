//! Read-only preflight for locally owned Minecraft inputs.
//! Does not prove ownership; the official account flow remains separate.
use std::{fs,io,path::{Path,PathBuf}};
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
    let canonical=fs::canonicalize(candidate)?;
    if !canonical.starts_with(root){return Err(io::ErrorKind::PermissionDenied.into());}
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

fn verify_file(path:&Path,limit:u64,expected:&[&str])->io::Result<()>{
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
    let actual=hash.finish().as_ref().iter().map(|b|format!("{b:02x}")).collect::<String>();
    if !expected.contains(&actual.as_str()){return Err(io::ErrorKind::InvalidData.into());}
    Ok(())
}
/// Read-only integrity check. No entitlement claim; upstream must independently
/// verify all other resources. Local files may change after this check.
pub fn verify(minecraft:&Path,server_jar:&Path,java_major:u8)->io::Result<Inputs>{
    let inputs=inspect(minecraft,server_jar,java_major)?;
    verify_file(&inputs.manifest,4*1024*1024,MANIFESTS)?;
    verify_file(&inputs.client_jar,512*1024*1024,&[CLIENT])?;
    verify_file(&inputs.server_jar,512*1024*1024,&[SERVER])?;
    Ok(inputs)
}

/// Fixed upstream CLI arguments, using OS-native paths (no shell or lossy
/// string conversion). Kept private until full process-tree supervision exists.
fn prepare_args(inputs:&Inputs,root:&Path)->Vec<std::ffi::OsString>{
    use std::ffi::OsString;
    vec![OsString::from("--prepare"),OsString::from("--server-jar"),
        inputs.server_jar.as_os_str().to_owned(),OsString::from("--minecraft-dir"),
        inputs.minecraft.as_os_str().to_owned(),OsString::from("--root"),
        root.as_os_str().to_owned()]
}
/// A verified preparation plan is intentionally opaque; no public execution
/// method yet. The caller must own and serialize the runtime root.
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
    if root.starts_with(&inputs.minecraft)||inputs.minecraft.starts_with(&root){
        return Err(io::ErrorKind::InvalidInput.into());
    }
    Ok(PreparationPlan{args:prepare_args(&inputs,&root),output:root.join(".local/horizon-client/26.3")})
}

#[cfg(test)]
mod tests{
    use super::*;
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
