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
#[cfg(test)]
mod tests{
    use super::*;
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
