//! Read-only signed launcher configuration; never grants access or executes commands.
use crate::events::{verify_named,stamp,newer_or_same,fetch};
use serde_json::Value;
use std::{io,sync::Mutex,time::Duration};
use reqwest::{blocking::Client,redirect::Policy};
const DATA:&[u8]=include_bytes!("../../data/launcher.json");
const SIG:&[u8]=include_bytes!("../../data/launcher.firma.json");
const KEY:&str=include_str!("../../config/firma-datos.pub.pem");
static LAST:Mutex<Option<((String,String),Vec<Vec<String>>)>>=Mutex::new(None);
static BUSY:Mutex<()>=Mutex::new(());
fn bad()->io::Error{io::ErrorKind::InvalidData.into()}
fn text(v:&Value,max:usize)->String{v.as_str().unwrap_or("").chars().filter(|c|!c.is_control()).take(max).collect()}
fn enabled(v:&Value)->bool{v.as_bool()==Some(true)}
fn project(v:&Value)->io::Result<Vec<Vec<String>>>{
    if v["version"].as_u64()!=Some(1){return Err(bad());}
    let mut out=Vec::new();
    if enabled(&v["announcement"]["enabled"]){
        let level=match v["announcement"]["level"].as_str(){Some("warn")=>"warn",Some("danger")=>"danger",_=>"info"};
        out.push(vec!["announcement".into(),level.into(),text(&v["announcement"]["text"],240)]);
    }
    if enabled(&v["maintenance"]["enabled"]){out.push(vec!["maintenance".into(),text(&v["maintenance"]["text"],240)]);}
    let min=text(&v["minVersion"],20);
    if !min.is_empty() && min.split('.').count()==3 && min.split('.').all(|s|!s.is_empty()&&s.bytes().all(|b|b.is_ascii_digit())&&s.parse::<u32>().is_ok()){
        out.push(vec!["minimum".into(),min]);
    }
    // Show recommendations only if explicitly enabled; addresses are not queried or imported.
    if enabled(&v["features"]["publicServers"]){
        if let Some(list)=v["servers"].as_array(){
            for s in list.iter().take(12){
                let name=text(&s["name"],40);
                if !name.is_empty(){out.push(vec!["server".into(),name,text(&s["description"],120),text(&s["mc"],20)]);}
            }
        }
    }
    Ok(out)
}
pub fn snapshot()->io::Result<Vec<Vec<String>>>{
    if let Some((_,rows))=LAST.lock().map_err(|_|bad())?.as_ref(){return Ok(rows.clone());}
    let mut rows=project(&verify_named("launcher",DATA,SIG,KEY)?)?;
    rows.insert(0,vec!["source".into(),"local".into(),stamp(SIG)?.0]);
    Ok(rows)
}
pub fn refresh()->io::Result<Vec<Vec<String>>>{
    let _busy=BUSY.try_lock().map_err(|_|bad())?;
    verify_named("launcher",DATA,SIG,KEY)?;
    let client=Client::builder().https_only(true).redirect(Policy::none()).no_proxy()
        .connect_timeout(Duration::from_secs(10)).timeout(Duration::from_secs(20))
        .user_agent("NovaPX/2.0-preview").build().map_err(|_|bad())?;
    let data=fetch(&client,"launcher.json",1024*1024)?;
    let sig=fetch(&client,"launcher.firma.json",4096)?;
    let mut rows=project(&verify_named("launcher",&data,&sig,KEY)?)?;
    let candidate=stamp(&sig)?;
    let mut last=LAST.lock().map_err(|_|bad())?;
    let known=last.as_ref().map(|(s,_)|s.clone()).unwrap_or(stamp(SIG)?);
    if !newer_or_same(&candidate,&known){return Err(bad());}
    rows.insert(0,vec!["source".into(),"remote".into(),candidate.0.clone()]);
    *last=Some((candidate,rows.clone()));
    Ok(rows)
}
#[cfg(test)]
mod tests{
    use super::*;
    #[test]fn signed_snapshot_and_domain(){
        assert!(snapshot().is_ok());
        assert!(verify_named("manifest",DATA,SIG,KEY).is_err());
        let mut changed=DATA.to_vec();changed.push(b' ');
        assert!(verify_named("launcher",&changed,SIG,KEY).is_err());
    }
    #[test]fn projection_never_exports_addresses_or_links(){
        let v=serde_json::json!({"version":1,"announcement":{"enabled":true,"level":"warn","text":"Notice","url":"https://example.com"},"maintenance":{"enabled":true,"text":"Test"},"minVersion":"2.0.0","features":{"publicServers":true},"servers":[{"name":"Nova","address":"private.example","description":"Public","mc":"1.21"}]});
        let rows=project(&v).unwrap();
        assert_eq!(rows.len(),4);
        let raw=serde_json::to_string(&rows).unwrap();
        assert!(!raw.contains("private.example")&&!raw.contains("https://"));
        assert!(project(&serde_json::json!({"version":1,"servers":[{"name":"Hidden"}]})).unwrap().is_empty());
    }
}
