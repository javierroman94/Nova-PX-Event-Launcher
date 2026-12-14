//! OAuth PKCE primitives for a future native public-client login.
//! No browser, token exchange, account persistence or IPC is enabled here.
use ring::rand::{SecureRandom,SystemRandom};
use sha2::{Digest,Sha256};
use std::{io,time::{Duration,Instant}};
use reqwest::Url;
fn invalid()->io::Error{io::ErrorKind::InvalidData.into()}
fn base64url(bytes:&[u8])->String{
    const ALPHABET:&[u8]=b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    let mut out=String::new();
    for chunk in bytes.chunks(3){
        let a=chunk[0];let b=*chunk.get(1).unwrap_or(&0);let c=*chunk.get(2).unwrap_or(&0);
        out.push(ALPHABET[(a>>2) as usize] as char);
        out.push(ALPHABET[(((a&3)<<4)|(b>>4)) as usize] as char);
        if chunk.len()>1{out.push(ALPHABET[(((b&15)<<2)|(c>>6)) as usize] as char);}
        if chunk.len()>2{out.push(ALPHABET[(c&63) as usize] as char);}
    }
    out
}
fn challenge(verifier:&str)->String{base64url(&Sha256::digest(verifier.as_bytes()))}
fn random_value()->io::Result<String>{
    let mut bytes=[0u8;32];
    SystemRandom::new().fill(&mut bytes).map_err(|_|io::Error::other("secure randomness unavailable"))?;
    Ok(base64url(&bytes))
}
fn client_id_valid(id:&str)->bool{
    id.len()==36 && id.bytes().enumerate().all(|(i,b)|if matches!(i,8|13|18|23){b==b'-'}else{b.is_ascii_hexdigit()})
}
/// Own the attempt in native memory; deliberately not Clone, Debug or Serialize.
pub struct Attempt{
    verifier:String,
    state:String,
    redirect:Url,
    expires:Instant,
}
/// Consumed authorization grant; fields remain native and are not serializable.
pub struct Grant{
    code:String,
    verifier:String,
    redirect:String,
}
impl Grant{
    pub fn into_parts(self)->(String,String,String){(self.code,self.verifier,self.redirect)}
}
impl Attempt{
    /// The caller must bind the loopback listener before constructing this attempt.
    /// The corresponding URI and application ID must be registered by the project owner.
    pub fn new(client_id:&str,port:u16)->io::Result<(Self,Url)>{
        if !client_id_valid(client_id)||port==0{return Err(invalid());}
        let verifier=random_value()?;
        let state=random_value()?;
        let redirect=Url::parse(&format!("http://127.0.0.1:{port}/oauth/callback")).map_err(|_|invalid())?;
        let mut url=Url::parse("https://login.microsoftonline.com/consumers/oauth2/v2.0/authorize").map_err(|_|invalid())?;
        url.query_pairs_mut().append_pair("client_id",client_id)
            .append_pair("response_type","code").append_pair("response_mode","query")
            .append_pair("redirect_uri",redirect.as_str())
            .append_pair("scope","XboxLive.signin offline_access")
            .append_pair("state",&state).append_pair("code_challenge",&challenge(&verifier))
            .append_pair("code_challenge_method","S256").append_pair("prompt","select_account");
        Ok((Self{verifier,state,redirect,expires:Instant::now()+Duration::from_secs(180)},url))
    }
    /// Consumes the attempt on success or failure, preventing replay.
    /// The caller supplies only the request target from the bound loopback listener.
    pub fn accept(self,target:&str)->io::Result<Grant>{
        if Instant::now()>=self.expires || target.len()>8192 || !target.starts_with("/oauth/callback?") || target.contains('#') || target.bytes().any(|b|b.is_ascii_control()||b==b' '){return Err(invalid());}
        let mut callback=self.redirect.clone();
        callback.set_query(target.split_once('?').map(|(_,q)|q));
        let mut code=None;let mut state=None;
        for (key,value) in callback.query_pairs(){
            match key.as_ref(){
                "code" if code.is_none()=>code=Some(value.into_owned()),
                "state" if state.is_none()=>state=Some(value.into_owned()),
                "code"|"state"|"error"|"error_description"=>return Err(invalid()),
                _=>{}
            }
        }
        let state=state.ok_or_else(invalid)?;
        if state!=self.state{return Err(invalid());}
        let code=code.ok_or_else(invalid)?;
        if code.is_empty()||code.len()>4096||code.chars().any(|c|c.is_control()||c.is_whitespace()){return Err(invalid());}
        Ok(Grant{code,verifier:self.verifier,redirect:self.redirect.to_string()})
    }
}
#[cfg(test)]
mod tests{
    use super::*;
    const ID:&str="12345678-1234-1234-1234-123456789abc";
    #[test]fn rfc7636_vector(){
        assert_eq!(challenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"),"E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
    }
    #[test]fn attempt_is_random_and_bound(){
        let (a,url)=Attempt::new(ID,34567).unwrap();
        let (b,_)=Attempt::new(ID,34567).unwrap();
        assert_ne!(a.state,b.state);assert_ne!(a.verifier,b.verifier);
        assert_eq!(a.verifier.len(),43);
        assert_eq!(url.host_str(),Some("login.microsoftonline.com"));
        let q:std::collections::HashMap<_,_>=url.query_pairs().into_owned().collect();
        assert_eq!(q["code_challenge"],challenge(&a.verifier));
        assert_eq!(q["redirect_uri"],"http://127.0.0.1:34567/oauth/callback");
        assert!(!q.contains_key("code_verifier"));
        let target=format!("/oauth/callback?code=sample&state={}",a.state);
        assert_eq!(a.accept(&target).unwrap().into_parts().0,"sample");
    }
    #[test]fn rejects_wrong_state_duplicate_error_and_expiration(){
        assert!(Attempt::new("invalid",1234).is_err());
        assert!(Attempt::new(ID,0).is_err());
        let (a,_)=Attempt::new(ID,34567).unwrap();assert!(a.accept("/oauth/callback?code=x&state=wrong").is_err());
        let (a,_)=Attempt::new(ID,34567).unwrap();let q=format!("/oauth/callback?code=x&code=y&state={}",a.state);assert!(a.accept(&q).is_err());
        let (a,_)=Attempt::new(ID,34567).unwrap();let q=format!("/oauth/callback?error=access_denied&state={}",a.state);assert!(a.accept(&q).is_err());
        let (mut a,_)=Attempt::new(ID,34567).unwrap();a.expires=Instant::now();let q=format!("/oauth/callback?code=x&state={}",a.state);assert!(a.accept(&q).is_err());
    }
}
