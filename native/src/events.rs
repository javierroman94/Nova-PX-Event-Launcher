//! Read-only embedded event snapshot. No protected data crosses IPC.
use ring::signature::{UnparsedPublicKey, ED25519};
use sha2::{Digest,Sha256};
use serde_json::Value;
use std::io;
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
fn verify(bytes:&[u8],signature:&[u8],pem:&str)->io::Result<Value>{
    if bytes.len()>4*1024*1024 || signature.len()>4096{return Err(invalid());}
    let sig:Value=serde_json::from_slice(signature).map_err(|_|invalid())?;
    if sig["v"].as_u64()!=Some(1) || sig["nombre"].as_str()!=Some("manifest") || sig.get("alg").is_some_and(|v|v.as_str()!=Some("ed25519")){return Err(invalid());}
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
    let message=format!("NPX-DATA1\nmanifest\n{date}\n{hash}");
    UnparsedPublicKey::new(&ED25519,&der[12..]).verify(message.as_bytes(),&signature).map_err(|_|invalid())?;
    serde_json::from_slice(bytes).map_err(|_|invalid())
}
fn text(v:&Value,max:usize)->String{v.as_str().unwrap_or("").chars().filter(|c|!c.is_control()).take(max).collect()}
pub fn current()->io::Result<Vec<String>>{
    let m=verify(MANIFEST,SIGNATURE,KEY)?;
    let e=&m["event"];
    if !e.is_object(){return Err(invalid());}
    Ok(vec![text(&e["name"],100),text(&e["tagline"],240),text(&e["startsAt"],50),
        text(&e["status"],80),text(&m["minecraftVersion"],40),text(&m["loader"]["type"],32),
        if e["active"].as_bool()==Some(true){"activo"}else{"inactivo"}.into(),
        if m.get("protected").is_some_and(|p|p.is_object()){"protegido"}else{"no protegido"}.into()])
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
    #[test]fn public_rows_only(){
        assert!(history().unwrap().iter().all(|r|r.len()==3));
        assert!(team().unwrap().iter().all(|r|r.len()==2));
        assert!(news().unwrap().iter().all(|r|r.len()==3));
        assert_eq!(current().unwrap().len(),8);
    }
}
