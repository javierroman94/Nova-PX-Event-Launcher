//! OAuth PKCE primitives for a future native public-client login.
//! Native authorization primitives. No account persistence or IPC is enabled.
use ring::rand::{SecureRandom,SystemRandom};
use sha2::{Digest,Sha256};
use std::{io::{self,Read,Write},net::{TcpListener,TcpStream,Ipv4Addr},sync::atomic::{AtomicBool,Ordering},thread,time::{Duration,Instant}};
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
    client_id:String,
    verifier:String,
    state:String,
    redirect:Url,
    expires:Instant,
}
/// Consumed authorization grant; fields remain native and are not serializable.
pub struct Grant{
    client_id:String,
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
        Ok((Self{client_id:client_id.into(),verifier,state,redirect,expires:Instant::now()+Duration::from_secs(180)},url))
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
        Ok(Grant{client_id:self.client_id,code,verifier:self.verifier,redirect:self.redirect.to_string()})
    }
}
/// Tokens stay in native memory. Never derive Debug or Serialize.
pub struct MicrosoftTokens {
    access:String,
    refresh:Option<String>,
    client_id:String,
    expires_at:Instant,
}
impl MicrosoftTokens {
    pub(crate) fn access_token(&self)->io::Result<&str>{
        if Instant::now()>=self.expires_at{return Err(io::ErrorKind::TimedOut.into());}
        Ok(&self.access)
    }
    pub(crate) fn can_refresh(&self)->bool{self.refresh.is_some()}
    pub(crate) fn refresh_binding(&self)->Option<(&str,&str)>{
        self.refresh.as_deref().map(|refresh|(self.client_id.as_str(),refresh))
    }
    /// Renew using the same registered public client. Consumes the old token set.
    /// No retries or logging; failure requires a new interactive sign-in.
    pub(crate) fn renew(self)->io::Result<Self>{
        let Self{access,refresh,client_id,..}=self;
        drop(access);
        let refresh=refresh.ok_or_else(||io::Error::other("Microsoft sign-in required"))?;
        Self::renew_grant(&client_id,refresh)
    }
    /// Used only after an explicitly approved native vault restore.
    pub(crate) fn renew_grant(client_id:&str,refresh:String)->io::Result<Self>{
        if !client_id_valid(client_id)||refresh.is_empty()||refresh.len()>32768||
            !refresh.bytes().all(|b|b.is_ascii_graphic()){return Err(invalid());}
        let client=token_client()?;
        let started=Instant::now();
        let response=client.post(TOKEN_ENDPOINT)
            .form(&refresh_form(client_id,&refresh))
            .send().map_err(|_|io::Error::other("Microsoft renewal failed"))?;
        let bytes=read_token_response(response)?;
        parse_refresh_response(&bytes,client_id,started,refresh)
    }
    #[cfg(test)]
    pub(crate) fn fixture(refresh:bool)->Self{
        Self{access:"fixture-access".into(),refresh:refresh.then(||"fixture-refresh".into()),
            client_id:"12345678-1234-1234-1234-123456789abc".into(),
            expires_at:Instant::now()+Duration::from_secs(3600)}
    }
}
const TOKEN_ENDPOINT:&str="https://login.microsoftonline.com/consumers/oauth2/v2.0/token";
const TOKEN_SCOPE:&str="XboxLive.signin offline_access";
fn refresh_form<'a>(client_id:&'a str,refresh:&'a str)->[(&'static str,&'a str);4]{
    [("client_id",client_id),("grant_type","refresh_token"),("refresh_token",refresh),("scope",TOKEN_SCOPE)]
}
fn token_client()->io::Result<reqwest::blocking::Client>{
    reqwest::blocking::Client::builder().https_only(true)
        .redirect(reqwest::redirect::Policy::none()).no_proxy()
        .connect_timeout(Duration::from_secs(10)).timeout(Duration::from_secs(20))
        .build().map_err(|_|io::Error::other("Microsoft connection unavailable"))
}
fn read_token_response(response:reqwest::blocking::Response)->io::Result<Vec<u8>>{
    if !response.status().is_success(){return Err(io::Error::other("Microsoft authorization rejected"));}
    if response.content_length().is_some_and(|n|n>65536){return Err(invalid());}
    let mut bytes=Vec::new();
    response.take(65537).read_to_end(&mut bytes).map_err(|_|io::Error::other("Microsoft response unavailable"))?;
    Ok(bytes)
}
fn parse_tokens(bytes:&[u8],client_id:&str,started:Instant)->io::Result<MicrosoftTokens>{
    if bytes.len()>65536||!client_id_valid(client_id){return Err(invalid());}
    let v:serde_json::Value=serde_json::from_slice(bytes).map_err(|_|invalid())?;
    if !v["token_type"].as_str().is_some_and(|s|s.eq_ignore_ascii_case("Bearer")){return Err(invalid());}
    let token=|value:&serde_json::Value|->io::Result<String>{
        let s=value.as_str().ok_or_else(invalid)?;
        if s.is_empty()||s.len()>32768||s.bytes().any(|b|!b.is_ascii_graphic()){return Err(invalid());}
        Ok(s.into())
    };
    let access=token(&v["access_token"])?;
    let refresh=v.get("refresh_token").map(token).transpose()?;
    let expires_in=v["expires_in"].as_u64().filter(|n|*n>0&&*n<=86400).ok_or_else(invalid)?;
    let expires_at=started+Duration::from_secs(expires_in);
    if Instant::now()>=expires_at{return Err(io::ErrorKind::TimedOut.into());}
    Ok(MicrosoftTokens{access,refresh,client_id:client_id.into(),expires_at})
}
fn parse_refresh_response(bytes:&[u8],client_id:&str,started:Instant,previous:String)->io::Result<MicrosoftTokens>{
    let mut tokens=parse_tokens(bytes,client_id,started)?;
    // An omitted refresh token can retain the previous grant (RFC 6749).
    // A present but malformed token is rejected, not treated as omitted.
    if tokens.refresh.is_none(){tokens.refresh=Some(previous);}
    Ok(tokens)
}
impl Grant {
    /// Exchange only the consumed native grant, at the fixed Microsoft endpoint.
    /// No retries, response bodies, credentials or error URLs are logged.
    pub fn exchange(self)->io::Result<MicrosoftTokens>{
        let client=token_client()?;
        let started=Instant::now();
        let response=client.post(TOKEN_ENDPOINT)
            .form(&[("client_id",self.client_id.as_str()),("grant_type","authorization_code"),
                ("code",self.code.as_str()),("code_verifier",self.verifier.as_str()),
                ("redirect_uri",self.redirect.as_str()),("scope",TOKEN_SCOPE)])
            .send().map_err(|_|io::Error::other("Microsoft exchange failed"))?;
        parse_tokens(&read_token_response(response)?,&self.client_id,started)
    }
}
/// Launch only a URL generated for this attempt. No shell interpolation.
/// The caller must have explicit consent and an approved Microsoft app registration.
/// Windows uses ShellExecuteW directly, without cmd.exe or PowerShell.
pub fn open_authorization_browser(url:&Url)->io::Result<()>{
    if url.scheme()!="https"||url.host_str()!=Some("login.microsoftonline.com")
        ||url.port_or_known_default()!=Some(443)||!url.username().is_empty()||url.password().is_some()
        ||url.path()!="/consumers/oauth2/v2.0/authorize"||url.fragment().is_some()||url.as_str().len()>4096{return Err(invalid());}
    #[cfg(any(target_os="macos",target_os="linux"))]{
        #[cfg(target_os="macos")]
        let program="/usr/bin/open";
        #[cfg(target_os="linux")]
        let program="/usr/bin/xdg-open";
        let mut child=std::process::Command::new(program).arg(url.as_str())
            .stdin(std::process::Stdio::null()).stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null()).spawn()?;
        thread::spawn(move||{let _=child.wait();});
        Ok(())
    }
    #[cfg(windows)]{
        use std::os::windows::ffi::OsStrExt;
        use std::ffi::{OsStr,c_void};
        #[link(name="shell32")]
        extern "system" {
            fn ShellExecuteW(hwnd:*mut c_void,operation:*const u16,file:*const u16,
                parameters:*const u16,directory:*const u16,show:i32)->*mut c_void;
        }
        let wide=|s:&str|OsStr::new(s).encode_wide().chain(Some(0)).collect::<Vec<u16>>();
        let operation=wide("open");
        let address=wide(url.as_str());
        // The validated HTTPS URL is passed as the file, not as command arguments.
        let result=unsafe{ShellExecuteW(std::ptr::null_mut(),operation.as_ptr(),address.as_ptr(),
            std::ptr::null(),std::ptr::null(),1)};
        if result as usize<=32 {return Err(io::Error::other("Default browser unavailable"));}
        Ok(())
    }
    #[cfg(not(any(target_os="macos",target_os="linux",windows)))]{
        Err(io::ErrorKind::Unsupported.into())
    }
}
/// Listener owned by the attempt; never exposed to the LAN or IPC.
pub struct Loopback {
    listener: TcpListener,
    attempt: Attempt,
}
impl Loopback {
    pub fn bind(client_id:&str)->io::Result<(Self,Url)> {
        let listener=TcpListener::bind((Ipv4Addr::LOCALHOST,0))?;
        listener.set_nonblocking(true)?;
        let (attempt,url)=Attempt::new(client_id,listener.local_addr()?.port())?;
        Ok((Self{listener,attempt},url))
    }
    /// One callback only. Invalid requests fail closed; no credentials are echoed.
    pub fn receive(self,cancel:&AtomicBool)->io::Result<Grant>{
        let deadline=self.attempt.expires;
        loop {
            if cancel.load(Ordering::Acquire){return Err(io::ErrorKind::Interrupted.into());}
            if Instant::now()>=deadline{return Err(io::ErrorKind::TimedOut.into());}
            match self.listener.accept(){
                Ok((mut stream,peer))=>{
                    if !peer.ip().is_loopback(){return Err(invalid());}
                    let request_deadline=deadline.min(Instant::now()+Duration::from_secs(3));
                    let target=read_request(&mut stream,request_deadline,cancel,self.listener.local_addr()?.port());
                    let result=target.and_then(|t|self.attempt.accept(&t));
                    let body=if result.is_ok(){"Authorization response received. Return to NOVA PX."}else{"Authorization response rejected. Return to NOVA PX."};
                    let status=if result.is_ok(){"200 OK"}else{"400 Bad Request"};
                    let response=format!("HTTP/1.1 {status}\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: {}\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nContent-Security-Policy: default-src 'none'\r\nConnection: close\r\n\r\n{body}",body.len());
                    let _=stream.set_write_timeout(Some(Duration::from_millis(500)));
                    let _=stream.write_all(response.as_bytes());
                    return result;
                }
                Err(e) if e.kind()==io::ErrorKind::WouldBlock=>thread::sleep(Duration::from_millis(25)),
                Err(e)=>return Err(e),
            }
        }
    }
}
fn read_request(stream:&mut TcpStream,deadline:Instant,cancel:&AtomicBool,port:u16)->io::Result<String>{
    stream.set_nonblocking(false)?;
    let mut bytes=Vec::new();
    let mut chunk=[0u8;1024];
    loop{
        if cancel.load(Ordering::Acquire){return Err(io::ErrorKind::Interrupted.into());}
        let remaining=deadline.saturating_duration_since(Instant::now());
        if remaining.is_zero(){return Err(io::ErrorKind::TimedOut.into());}
        stream.set_read_timeout(Some(remaining.min(Duration::from_millis(200))))?;
        match stream.read(&mut chunk){
            Ok(0)=>return Err(invalid()),
            Ok(n)=>{bytes.extend_from_slice(&chunk[..n]);if bytes.len()>16384{return Err(invalid());}
                if bytes.windows(4).any(|w|w==b"\r\n\r\n"){break;}}
            Err(e) if matches!(e.kind(),io::ErrorKind::TimedOut|io::ErrorKind::WouldBlock)=>continue,
            Err(e)=>return Err(e),
        }
    }
    let raw=std::str::from_utf8(&bytes).map_err(|_|invalid())?;
    let (headers,body)=raw.split_once("\r\n\r\n").ok_or_else(invalid)?;
    if !body.is_empty(){return Err(invalid());}
    let mut lines=headers.split("\r\n");
    let mut first=lines.next().ok_or_else(invalid)?.split(' ');
    if first.next()!=Some("GET"){return Err(invalid());}
    let target=first.next().ok_or_else(invalid)?;
    if first.next()!=Some("HTTP/1.1")||first.next().is_some(){return Err(invalid());}
    let expected=format!("127.0.0.1:{port}");
    let mut host=false;
    for line in lines{
        let (key,value)=line.split_once(':').ok_or_else(invalid)?;
        if key.eq_ignore_ascii_case("host"){
            if host||value.trim()!=expected{return Err(invalid());}host=true;
        }
        if key.eq_ignore_ascii_case("transfer-encoding") || (key.eq_ignore_ascii_case("content-length")&&value.trim()!="0"){return Err(invalid());}
    }
    if !host{return Err(invalid());}
    Ok(target.into())
}
#[cfg(test)]
mod tests{
    use super::*;
    const ID:&str="12345678-1234-1234-1234-123456789abc";
    #[test]fn loopback_callback_and_cancel(){
        let (receiver,url)=Loopback::bind(ID).unwrap();
        let addr=receiver.listener.local_addr().unwrap();
        assert!(addr.ip().is_loopback());
        let state=url.query_pairs().find(|(k,_)|k=="state").unwrap().1.into_owned();
        let worker=thread::spawn(move||receiver.receive(&AtomicBool::new(false)));
        let mut client=TcpStream::connect(addr).unwrap();
        client.set_read_timeout(Some(Duration::from_secs(4))).unwrap();
        let request=format!("GET /oauth/callback?code=fixture&state={state} HTTP/1.1\r\nHost: {addr}\r\nConnection: close\r\n\r\n");
        client.write_all(request.as_bytes()).unwrap();
        let mut response=String::new();client.read_to_string(&mut response).unwrap();
        assert!(response.starts_with("HTTP/1.1 200 OK"));
        assert!(!response.contains("fixture")&&!response.contains(&state));
        assert_eq!(worker.join().unwrap().unwrap().into_parts().0,"fixture");
        let (receiver,_)=Loopback::bind(ID).unwrap();
        assert!(receiver.receive(&AtomicBool::new(true)).is_err());
    }
    #[test]fn token_response_is_bounded_and_validated(){
        let valid=br#"{"token_type":"Bearer","access_token":"fixture","refresh_token":"refresh","expires_in":3600}"#;
        let tokens=parse_tokens(valid,ID,Instant::now()).unwrap();
        assert_eq!(tokens.access_token().unwrap(),"fixture");
        assert_eq!(tokens.refresh.as_deref(),Some("refresh"));
        assert_eq!(tokens.client_id,ID);
        assert!(parse_tokens(br#"{"token_type":"Bearer","access_token":"bad token","expires_in":3600}"#,ID,Instant::now()).is_err());
        assert!(parse_tokens(br#"{"error":"invalid_grant"}"#,ID,Instant::now()).is_err());
        assert!(parse_tokens(&vec![0;65537],ID,Instant::now()).is_err());
        assert!(parse_tokens(valid,"invalid",Instant::now()).is_err());
        assert!(open_authorization_browser(&Url::parse("https://example.com/").unwrap()).is_err());
    }
    #[test]fn refresh_rotation_and_expiry(){
        let rotated=br#"{"token_type":"Bearer","access_token":"fresh","refresh_token":"rotated","expires_in":3600}"#;
        let omitted=br#"{"token_type":"Bearer","access_token":"fresh","expires_in":3600}"#;
        let malformed=br#"{"token_type":"Bearer","access_token":"fresh","refresh_token":null,"expires_in":3600}"#;
        let tokens=parse_refresh_response(rotated,ID,Instant::now(),"previous".into()).unwrap();
        assert_eq!(tokens.refresh.as_deref(),Some("rotated"));
        assert_eq!(tokens.client_id,ID);
        let tokens=parse_refresh_response(omitted,ID,Instant::now(),"previous".into()).unwrap();
        assert_eq!(tokens.refresh.as_deref(),Some("previous"));
        assert!(parse_refresh_response(malformed,ID,Instant::now(),"previous".into()).is_err());
        let mut expired=MicrosoftTokens::fixture(false);expired.expires_at=Instant::now();
        assert!(expired.access_token().is_err());
        assert!(expired.renew().is_err()); // no refresh grant, no network
        assert_eq!(refresh_form(ID,"previous"),[("client_id",ID),("grant_type","refresh_token"),("refresh_token","previous"),("scope",TOKEN_SCOPE)]);
        assert!(parse_tokens(omitted,ID,Instant::now()-Duration::from_secs(3601)).is_err());
    }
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
