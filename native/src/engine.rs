//! Engine selection and isolated instance planning.
//! No process execution, network access, or automatic fallback between engines.
use serde::{Deserialize,Serialize};
use std::path::{Path,PathBuf};
use crate::{artifact::safe_filename,profile::Profile};

#[derive(Debug,Clone,Copy,PartialEq,Eq,Serialize,Deserialize,Default)]
#[serde(rename_all="snake_case")]
pub enum Engine {
    #[default]
    Java,
    Horizon,
}

#[derive(Debug,Clone,PartialEq,Eq,Serialize,Deserialize)]
#[serde(deny_unknown_fields)]
pub struct EngineProfile {
    pub schema:u32,
    pub id:String,
    #[serde(default)]
    pub engine:Engine,
    pub minecraft:String,
    pub loader:String,
}

#[derive(Debug,Clone,Copy,PartialEq,Eq)]
pub enum PlanError {
    InvalidProfile,
    ExperimentalConsentRequired,
    UnsupportedVersion,
    UnsupportedLoader,
    JavaUnavailable,
    NativeRuntimeUnverified,
}

#[derive(Debug,Clone,PartialEq,Eq)]
pub struct EnginePlan {
    pub engine:Engine,
    pub instance:PathBuf,
    pub java_major:Option<u8>,
}

// Instance IDs are local identifiers, not user-facing display names.
fn valid_id(id:&str)->bool {
    id.len()<=64 && safe_filename(id) &&
        id.bytes().all(|b|b.is_ascii_lowercase()||b.is_ascii_digit()||b==b'-'||b==b'_')
}

impl EngineProfile {
    pub fn from_java(id:&str,profile:&Profile)->Result<Self,PlanError> {
        if !valid_id(id)||!profile.validate(){return Err(PlanError::InvalidProfile);}
        Ok(Self{schema:1,id:id.into(),engine:Engine::Java,minecraft:profile.minecraft.clone(),loader:profile.loader.clone()})
    }
}

/// Plan only. A caller must own the root, reject symlink ancestors, verify
/// executable identity and independently enforce process-launch policy.
pub fn plan(profile:&EngineProfile,root:&Path,installed_java:&[u8],experimental_consent:bool)->Result<EnginePlan,PlanError> {
    if profile.schema!=1 || !valid_id(&profile.id)||!root.is_absolute() {
        return Err(PlanError::InvalidProfile);
    }
    let (folder,major)=match profile.engine {
        Engine::Java=>{
            if !matches!(profile.loader.as_str(),"vanilla"|"fabric"|"forge"|"quilt"|"neoforge"){
                return Err(PlanError::UnsupportedLoader);
            }
            if crate::required_java(&profile.minecraft).is_none(){return Err(PlanError::UnsupportedVersion);}
            let major=crate::java::choose(installed_java,&profile.minecraft,&profile.loader).ok_or(PlanError::JavaUnavailable)?;
            ("java",Some(major))
        },
        Engine::Horizon=>{
            if !experimental_consent{return Err(PlanError::ExperimentalConsentRequired);}
            // Initial target, not a claim of validated upstream compatibility.
            if profile.minecraft!="26.3"{return Err(PlanError::UnsupportedVersion);}
            if profile.loader!="vanilla"{return Err(PlanError::UnsupportedLoader);}
            // Fail closed until a verified native runtime adapter exists.
            return Err(PlanError::NativeRuntimeUnverified);
        },
    };
    Ok(EnginePlan{engine:profile.engine,instance:root.join("instances").join(folder).join(&profile.id),java_major:major})
}

pub fn import(bytes:&[u8])->Result<EngineProfile,PlanError>{
    if bytes.len()>4096{return Err(PlanError::InvalidProfile);}
    let p:EngineProfile=serde_json::from_slice(bytes).map_err(|_|PlanError::InvalidProfile)?;
    if p.schema!=1||!valid_id(&p.id)||p.minecraft.len()>40||p.loader.len()>32{return Err(PlanError::InvalidProfile);}
    Ok(p)
}

#[cfg(test)]
mod tests {
    use super::*;
    fn profile()->EngineProfile {
        EngineProfile{schema:1,id:"pvp-01".into(),engine:Engine::Java,minecraft:"1.21.11".into(),loader:"fabric".into()}
    }
    #[test] fn java_default_and_isolation(){
        let dir=tempfile::tempdir().unwrap();
        let root=dir.path().canonicalize().unwrap();
        let p=import(br#"{"schema":1,"id":"pvp-01","minecraft":"1.21.11","loader":"fabric"}"#).unwrap();
        assert_eq!(p.engine,Engine::Java);
        let plan=plan(&p,&root,&[8,17,21,25],false).unwrap();
        assert_eq!(plan.java_major,Some(21));
        assert_eq!(plan.instance,root.join("instances/java/pvp-01"));
        assert!(!plan.instance.exists());
    }
    #[test] fn horizon_never_silently_falls_back(){
        let dir=tempfile::tempdir().unwrap();
        let mut p=profile();
        p.engine=Engine::Horizon;
        p.minecraft="26.3".into();
        p.loader="vanilla".into();
        assert_eq!(plan(&p,dir.path(),&[25],false),Err(PlanError::ExperimentalConsentRequired));
        assert_eq!(plan(&p,dir.path(),&[25],true),Err(PlanError::NativeRuntimeUnverified));
        p.loader="fabric".into();
        assert_eq!(plan(&p,dir.path(),&[25],true),Err(PlanError::UnsupportedLoader));
    }
    #[test] fn same_profile_id_cannot_fall_back_from_horizon_into_java(){
        let dir=tempfile::tempdir().unwrap();
        let root=dir.path().canonicalize().unwrap();
        let java=profile();
        let java_plan=plan(&java,&root,&[21,25],false).unwrap();
        std::fs::create_dir_all(&java_plan.instance).unwrap();
        let marker=java_plan.instance.join("java-only.txt");
        std::fs::write(&marker,b"java state").unwrap();
        let horizon=EngineProfile{engine:Engine::Horizon,minecraft:"26.3".into(),loader:"vanilla".into(),..java.clone()};
        assert_eq!(plan(&horizon,&root,&[21,25],false),Err(PlanError::ExperimentalConsentRequired));
        assert_eq!(plan(&horizon,&root,&[21,25],true),Err(PlanError::NativeRuntimeUnverified));
        assert_eq!(std::fs::read(&marker).unwrap(),b"java state");
        assert!(!root.join("instances/horizon").exists());
        let second=EngineProfile{id:"pvp-02".into(),..java};
        let second_plan=plan(&second,&root,&[21,25],false).unwrap();
        assert_ne!(second_plan.instance,java_plan.instance);
        assert!(!second_plan.instance.exists());
    }
    #[test] fn rejects_paths_and_executable_overrides(){
        let dir=tempfile::tempdir().unwrap();
        let mut p=profile();
        p.id="../escape".into();
        assert_eq!(plan(&p,dir.path(),&[21],false),Err(PlanError::InvalidProfile));
        assert!(import(br#"{"schema":1,"id":"safe","minecraft":"26.3","loader":"vanilla","executable":"evil"}"#).is_err());
        p.id="safe".into();
        assert_eq!(plan(&p,dir.path(),&[8],false),Err(PlanError::JavaUnavailable));
    }
}
