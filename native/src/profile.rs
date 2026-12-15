//! Portable profile metadata, without accounts, local paths or executable arguments.
use serde::{Deserialize, Serialize};
use crate::{artifact::{safe_filename, valid_sha256}, required_java};
use std::{collections::BTreeSet, io};

#[derive(Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
pub struct Artifact { pub name: String, pub sha256: String }
#[derive(Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
pub struct Profile {
    pub schema: u32,
    pub name: String,
    pub minecraft: String,
    pub loader: String,
    pub mods: Vec<Artifact>,
}
impl Profile {
    pub fn validate(&self) -> bool {
        let mut names=BTreeSet::new();
        self.schema==1 && !self.name.trim().is_empty() && self.name.len()<=100
            && !self.name.chars().any(char::is_control)
            && required_java(&self.minecraft).is_some()
            && matches!(self.loader.as_str(),"vanilla"|"fabric"|"forge"|"quilt"|"neoforge")
            && self.mods.len()<=512
            && self.mods.iter().all(|m| safe_filename(&m.name) && m.name.to_ascii_lowercase().ends_with(".jar")
                && valid_sha256(&m.sha256) && names.insert(m.name.to_ascii_lowercase()))
    }
}
pub fn import(bytes: &[u8]) -> io::Result<Profile> {
    if bytes.len()>262144 {return Err(io::ErrorKind::InvalidData.into());}
    let profile:Profile=serde_json::from_slice(bytes).map_err(|_|io::ErrorKind::InvalidData)?;
    if !profile.validate() {return Err(io::ErrorKind::InvalidData.into());}
    Ok(profile)
}
pub fn export(profile:&Profile)->io::Result<Vec<u8>>{
    if !profile.validate(){return Err(io::ErrorKind::InvalidInput.into());}
    serde_json::to_vec_pretty(profile).map_err(|_|io::ErrorKind::InvalidData.into())
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn round_trip(){
        let p=Profile{schema:1,name:"Nova PvP".into(),minecraft:"1.21.11".into(),loader:"fabric".into(),mods:vec![Artifact{name:"nova.jar".into(),sha256:"a".repeat(64)}]};
        assert_eq!(import(&export(&p).unwrap()).unwrap(),p);
    }
    #[test] fn rejects_unknown_fields_and_paths(){
        let data=br#"{"schema":1,"name":"Nova","minecraft":"1.21.11","loader":"fabric","mods":[],"token":"secret"}"#;
        assert!(import(data).is_err());
        let p=Profile{schema:1,name:"Nova".into(),minecraft:"1.21.11".into(),loader:"fabric".into(),mods:vec![Artifact{name:"../evil.jar".into(),sha256:"a".repeat(64)}]};
        assert!(export(&p).is_err());
    }
}
