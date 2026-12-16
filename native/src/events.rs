//! Read-only embedded event snapshot. No protected data crosses IPC.
use ring::signature::{UnparsedPublicKey, ED25519};
use sha2::{Digest,Sha256};
use serde_json::Value;
use std::{io::{self,Read},sync::Mutex,time::Duration};
use reqwest::{blocking::Client,redirect::Policy};
struct VerifiedEvent {
    stamp:(String,String),
    public:Vec<String>,
    review:Vec<String>,
}
static LATEST: Mutex<Option<VerifiedEvent>> = Mutex::new(None);
static REFRESH: Mutex<()> = Mutex::new(());
const BASE: &str = "https://raw.githubusercontent.com/javierroman94/Nova-PX-Event-Launcher/main/data/";
const MANIFEST: &[u8] = include_bytes!("../../data/manifest.json");
const SIGNATURE: &[u8] = include_bytes!("../../data/manifest.firma.json");
const KEY: &str = include_str!("../../config/firma-datos.pub.pem");
fn invalid()->io::Error {io::ErrorKind::InvalidData.into()}
fn decode64(s:&str)->io::Result<Vec<u8>> {
    let s=s.trim().as_bytes();
    if s.is_empty() || s.len()>256 || s.len()%4!=0{return Err(invalid());}
    let mut out=Vec::new();
    let digit=|b:u8|->io::Result<u8>{match b {b'A'..=b'Z'=>Ok(b-b'A'),b'a'..=b'z'=>Ok(b-b'a'+26),b'0'..=b'9'=>Ok(b-b'0'+52),b'+'=>Ok(62),b'/'=>Ok(63),_=>Err(invalid())}};
    for (i,q) in s.chunks_exact(4).enumerate(){
        let a=digit(q[0])?;let b=digit(q[1])?;
        out.push((a<<2)|(b>>4));
        if q[2]==b'=' {if q[3]!=b'=' || i+1!=s.len()/4 || b&15!=0{return Err(invalid());}continue;}
        let c=digit(q[2])?;out.push((b<<4)|(c>>2));
        if q[3]==b'=' {if i+1!=s.len()/4 || c&3!=0{return Err(invalid());}continue;}
        out.push((c<<6)|digit(q[3])?);
    }
    Ok(out)
}
pub(crate) fn verify_named(name:&str,bytes:&[u8],signature:&[u8],pem:&str)->io::Result<Value>{
    if !matches!(name,"manifest"|"launcher"){return Err(invalid());}
    if bytes.len()>4*1024*1024 || signature.len()>4096{return Err(invalid());}
    let sig:Value=serde_json::from_slice(signature).map_err(|_|invalid())?;
    if sig["v"].as_u64()!=Some(1) || sig["nombre"].as_str()!=Some(name) || sig.get("alg").is_some_and(|v|v.as_str()!=Some("ed25519")){return Err(invalid());}
    let date=sig["firmadoEn"].as_str().ok_or_else(invalid)?;
    if date.len()>40 || date.is_empty() || !date.bytes().all(|b|b.is_ascii_digit()||matches!(b,b'-'|b':'|b'T'|b'Z'|b'.')){return Err(invalid());}
    let hash=format!("{:x}",Sha256::digest(bytes));
    if sig["sha256"].as_str()!=Some(hash.as_str()){return Err(invalid());}
    let b64=pem.lines().filter(|l|!l.starts_with("-----")).collect::<String>();
    let der=decode64(&b64)?;
    let prefix=[0x30,0x2a,0x30,0x05,0x06,0x03,0x2b,0x65,0x70,0x03,0x21,0x00];
    if der.len()!=44 || !der.starts_with(&prefix){return Err(invalid());}
    let signature=decode64(sig["firma"].as_str().ok_or_else(invalid)?)?;
    if signature.len()!=64{return Err(invalid());}
    let message=format!("NPX-DATA1\n{name}\n{date}\n{hash}");
    UnparsedPublicKey::new(&ED25519,&der[12..]).verify(message.as_bytes(),&signature).map_err(|_|invalid())?;
    serde_json::from_slice(bytes).map_err(|_|invalid())
}
fn verify(bytes:&[u8],signature:&[u8],pem:&str)->io::Result<Value>{verify_named("manifest",bytes,signature,pem)}
fn text(v:&Value,max:usize)->String{v.as_str().unwrap_or("").chars().filter(|c|!c.is_control()).take(max).collect()}
fn public_event(m:&Value)->io::Result<Vec<String>>{
    let e=&m["event"];
    if !e.is_object(){return Err(invalid());}
    Ok(vec![text(&e["name"],100),text(&e["tagline"],240),text(&e["startsAt"],50),
        text(&e["status"],80),text(&m["minecraftVersion"],40),text(&m["loader"]["type"],32),
        if e["active"].as_bool()==Some(true){"activo"}else{"inactivo"}.into(),
        if m.get("protected").is_some_and(|p|p.is_object()){"protegido"}else{"no protegido"}.into()])
}
/// Signed manifest review only. No downloads, URLs, mod identifiers, hashes,
/// protected payload, keys, server addresses, unlock or launch instructions.
fn preload_review(m:&Value)->Vec<String>{
    let e=&m["event"];
    let active=e["active"].as_bool()==Some(true);
    let protected=m.get("protected").is_some_and(|v|!v.is_null());
    // Missing/malformed policy never grants an unlocked pack.
    let locked=m["lockPack"].as_bool()!=Some(false);
    let auto=e["autoStart"].as_bool()==Some(true);
    fn identifier(v:&Value,max:usize)->Option<&str>{
        v.as_str().filter(|s|!s.is_empty()&&s.len()<=max&&s.bytes().all(|b|b.is_ascii_alphanumeric()||matches!(b,b'.'|b'-'|b'_'|b'+')))
    }
    let version=identifier(&m["minecraftVersion"],40);
    let loader=identifier(&m["loader"]["type"],32);
    let loader_version=identifier(&m["loader"]["version"],40);
    let mods=m["mods"].as_array().filter(|a|a.len()<=512&&a.iter().all(|row|row.is_object()));
    let declared=e["status"].as_str();
    let java=version.and_then(crate::required_java);
    let status=if e["active"].as_bool().is_none()||m["lockPack"].as_bool().is_none()
        || declared.is_none()||version.is_none()||loader.is_none()||mods.is_none(){"invalid"}
        else if !active||matches!(declared,Some("ended"|"cancelled")){"inactive"}
        else if protected{"protected"}
        else if locked{"locked"}
        else if !matches!(declared,Some("active"|"preload"))||java.is_none()
            || !matches!(loader,Some("vanilla"|"fabric"|"forge"|"quilt"|"neoforge"))
            || (loader!=Some("vanilla")&&loader_version.is_none()){"unsupported"}
        else{"review"};
    vec!["1".into(),status.into(),active.to_string(),protected.to_string(),locked.to_string(),auto.to_string(),
        mods.map(|a|a.len().to_string()).unwrap_or_default(),version.unwrap_or("").into(),
        loader.unwrap_or("").into(),loader_version.unwrap_or("").into(),
        java.map(|n|n.to_string()).unwrap_or_default()]
}
fn bundle(event:&VerifiedEvent,source:&str)->Vec<Vec<String>>{
    let mut public=event.public.clone();public.push(event.stamp.0.clone());
    let mut plan=vec![source.into(),event.stamp.0.clone()];
    plan.extend(event.review.clone());
    vec![public,plan]
}
/// Public event and preload summary are selected atomically from the same
/// verified signed snapshot; never combine a remote event with an older plan.
pub fn current_bundle()->io::Result<Vec<Vec<String>>>{
    let guard=LATEST.lock().map_err(|_|invalid())?;
    if let Some(remote)=guard.as_ref(){return Ok(bundle(remote,"remote"));}
    let m=verify(MANIFEST,SIGNATURE,KEY)?;
    let event=VerifiedEvent{stamp:stamp(SIGNATURE)?,public:public_event(&m)?,review:preload_review(&m)};
    Ok(bundle(&event,"local"))
}
pub fn current()->io::Result<Vec<String>>{
    public_event(&verify(MANIFEST,SIGNATURE,KEY)?)
}
pub(crate) fn stamp(bytes:&[u8])->io::Result<(String,String)>{
    let sig:Value=serde_json::from_slice(bytes).map_err(|_|invalid())?;
    let date=sig["firmadoEn"].as_str().ok_or_else(invalid)?;
    // Canonical UTC millisecond timestamps generated by the original signer.
    if date.len()!=24 || !date.bytes().enumerate().all(|(i,b)|match i{
        4|7=>b==b'-',10=>b==b'T',13|16=>b==b':',19=>b==b'.',23=>b==b'Z',_=>b.is_ascii_digit()
    }){return Err(invalid());}
    let hash=sig["sha256"].as_str().ok_or_else(invalid)?;
    if hash.len()!=64 || !hash.bytes().all(|b|b.is_ascii_hexdigit()){return Err(invalid());}
    Ok((date.into(),hash.into()))
}
pub(crate) fn newer_or_same(candidate:&(String,String),known:&(String,String))->bool{
    candidate.0>known.0 || candidate==known
}
pub(crate) fn fetch(client:&Client,file:&str,max:usize)->io::Result<Vec<u8>>{
    let response=client.get(format!("{BASE}{file}")).send().map_err(|_|io::Error::other("event fetch"))?;
    if response.status()!=reqwest::StatusCode::OK{return Err(io::Error::other("event HTTP error"));}
    let mut bytes=Vec::new();
    response.take((max+1) as u64).read_to_end(&mut bytes)?;
    if bytes.len()>max{return Err(invalid());}
    Ok(bytes)
}
/// Manual refresh from the original fixed endpoint. No URLs supplied by IPC.
/// Reject rollback within this process and before the embedded baseline.
pub fn refresh_current()->io::Result<Vec<String>>{
    let _busy=REFRESH.try_lock().map_err(|_|io::Error::other("refresh busy"))?;
    verify(MANIFEST,SIGNATURE,KEY)?;
    let baseline=stamp(SIGNATURE)?;
    let client=Client::builder().https_only(true).redirect(Policy::none()).no_proxy()
        .connect_timeout(Duration::from_secs(10)).timeout(Duration::from_secs(20))
        .user_agent("NovaPX/2.0-preview").build().map_err(|_|invalid())?;
    let bytes=fetch(&client,"manifest.json",4*1024*1024)?;
    let sig=fetch(&client,"manifest.firma.json",4096)?;
    let m=verify(&bytes,&sig,KEY)?;
    let candidate=stamp(&sig)?;
    let public=public_event(&m)?;
    let mut latest=LATEST.lock().map_err(|_|invalid())?;
    let known=latest.as_ref().map(|event|event.stamp.clone()).unwrap_or(baseline);
    if !newer_or_same(&candidate,&known){return Err(invalid());}
    let review=preload_review(&m);
    let mut result=public.clone();
    result.push(candidate.0.clone());
    *latest=Some(VerifiedEvent{stamp:candidate,public,review});
    Ok(result)
}
pub fn last_remote()->io::Result<Option<Vec<String>>>{
    Ok(LATEST.lock().map_err(|_|invalid())?.as_ref().map(|event|{
        let mut result=event.public.clone();result.push(event.stamp.0.clone());result
    }))
}
fn rows(bytes:&[u8],fields:&[(&str,usize)],limit:usize)->io::Result<Vec<Vec<String>>>{
    if bytes.len()>1024*1024{return Err(invalid());}
    let v:Value=serde_json::from_slice(bytes).map_err(|_|invalid())?;
    let a=v.as_array().ok_or_else(invalid)?;
    Ok(a.iter().take(limit).filter(|r|r.is_object()).map(|r|fields.iter().map(|(key,max)|text(&r[*key],*max)).collect()).collect())
}
pub fn history()->io::Result<Vec<Vec<String>>>{rows(include_bytes!("../../data/events.json"),&[("name",100),("date",60),("description",400)],100)}
pub fn team()->io::Result<Vec<Vec<String>>>{rows(include_bytes!("../../data/team.json"),&[("nick",80),("role",100)],50)}
pub fn news()->io::Result<Vec<Vec<String>>>{rows(include_bytes!("../../data/news.json"),&[("title",100),("date",60),("text",600)],50)}
#[cfg(test)]
mod tests{
    use super::*;
    #[test]fn verifies_snapshot_and_rejects_tampering(){
        assert!(current().is_ok());
        let mut changed=MANIFEST.to_vec();changed.push(b' ');
        assert!(verify(&changed,SIGNATURE,KEY).is_err());
        assert!(verify(MANIFEST,b"{}",KEY).is_err());
        assert!(decode64("AAAA====").is_err());
    }
    #[test]fn rejects_rollback_and_same_date_conflict(){
        let base=("2026-11-30T02:44:17.605Z".into(),"a".repeat(64));
        assert!(newer_or_same(&base,&base));
        assert!(!newer_or_same(&("2026-11-29T02:44:17.605Z".into(),"a".repeat(64)),&base));
        assert!(!newer_or_same(&(base.0.clone(),"b".repeat(64)),&base));
        assert!(newer_or_same(&("2026-12-01T02:44:17.605Z".into(),"b".repeat(64)),&base));
        assert!(stamp(SIGNATURE).is_ok());
    }
    fn fixture()->Value{
        serde_json::json!({"event":{"active":true,"status":"preload","autoStart":true,"name":"Fixture"},
            "minecraftVersion":"1.21.1","loader":{"type":"fabric","version":"0.20.1"},"lockPack":false,
            "mods":[{"url":"https://example.invalid/private-fixture.jar","sha256":"secret-hash"}]})
    }
    #[test]fn preload_review_is_not_permission_or_download_plan(){
        let row=preload_review(&fixture());
        assert_eq!(row,["1","review","true","false","false","true","1","1.21.1","fabric","0.20.1","21"]);
        let raw=serde_json::to_string(&row).unwrap();
        assert!(!raw.contains("https://")&&!raw.contains("secret-hash"));
        let mut m=fixture();m["protected"]=serde_json::json!({"data":"ciphertext-fixture","salt":"secret-salt"});
        let row=preload_review(&m);assert_eq!(row[1],"protected");
        assert!(!serde_json::to_string(&row).unwrap().contains("ciphertext-fixture"));
        m["event"]["active"]=serde_json::json!(false);assert_eq!(preload_review(&m)[1],"inactive");
    }
    #[test]fn preload_rejects_locked_unknown_and_malformed(){
        let mut m=fixture();m["lockPack"]=serde_json::json!(true);assert_eq!(preload_review(&m)[1],"locked");
        m["lockPack"]=Value::Null;assert_eq!(preload_review(&m)[1],"invalid");
        m=fixture();m["loader"]["type"]=serde_json::json!("unknown");assert_eq!(preload_review(&m)[1],"unsupported");
        m=fixture();m["event"]["status"]=serde_json::json!("unknown");assert_eq!(preload_review(&m)[1],"unsupported");
        m=fixture();m["mods"]=serde_json::json!([{"url":"x"},17]);assert_eq!(preload_review(&m)[1],"invalid");
        m=fixture();m["minecraftVersion"]=serde_json::json!("../bad");assert_eq!(preload_review(&m)[1],"invalid");
    }
    #[test]fn bundle_uses_same_verified_stamp_for_both_rows(){
        let bytes=current_bundle().unwrap();
        assert_eq!(bytes.len(),2);
        assert_eq!(bytes[0].len(),9);assert_eq!(bytes[1].len(),13);
        assert_eq!(bytes[0][8],bytes[1][1]);assert_eq!(bytes[1][2],"1");
        assert!(matches!(bytes[1][0].as_str(),"local"|"remote"));
    }
    #[test]fn public_rows_only(){
        assert!(history().unwrap().iter().all(|r|r.len()==3));
        assert!(team().unwrap().iter().all(|r|r.len()==2));
        assert!(news().unwrap().iter().all(|r|r.len()==3));
        assert_eq!(current().unwrap().len(),8);
    }
}
