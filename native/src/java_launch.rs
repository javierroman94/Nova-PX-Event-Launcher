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

#[cfg(test)]
mod tests{
    use super::*;
    fn profile()->EngineProfile{
        EngineProfile{schema:1,id:"nova-test".into(),engine:Engine::Java,minecraft:"1.21.11".into(),loader:"fabric".into()}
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
