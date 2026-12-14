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
    expires_in:u64,
}
impl MicrosoftTokens {
    pub fn into_parts(self)->(String,Option<String>,u64){(self.access,self.refresh,self.expires_in)}
}
fn parse_tokens(bytes:&[u8])->io::Result<MicrosoftTokens>{
    if bytes.len()>65536{return Err(invalid());}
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
    Ok(MicrosoftTokens{access,refresh,expires_in})
}
impl Grant {
    /// Exchange only the consumed native grant, at the fixed Microsoft endpoint.
    /// No retries, response bodies, credentials or error URLs are logged.
    pub fn exchange(self)->io::Result<MicrosoftTokens>{
        let client=reqwest::blocking::Client::builder().https_only(true)
            .redirect(reqwest::redirect::Policy::none()).no_proxy()
            .connect_timeout(Duration::from_secs(10)).timeout(Duration::from_secs(20))
            .build().map_err(|_|io::Error::other("Microsoft connection unavailable"))?;
        let response=client.post("https://login.microsoftonline.com/consumers/oauth2/v2.0/token")
            .form(&[("client_id",self.client_id.as_str()),("grant_type","authorization_code"),
                ("code",self.code.as_str()),("code_verifier",self.verifier.as_str()),
                ("redirect_uri",self.redirect.as_str()),("scope","XboxLive.signin offline_access")])
            .send().map_err(|_|io::Error::other("Microsoft exchange failed"))?;
        if !response.status().is_success(){return Err(io::Error::other("Microsoft authorization rejected"));}
        let mut bytes=Vec::new();
        response.take(65537).read_to_end(&mut bytes).map_err(|_|io::Error::other("Microsoft response unavailable"))?;
        parse_tokens(&bytes)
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
        assert_eq!(parse_tokens(valid).unwrap().into_parts(),("fixture".into(),Some("refresh".into()),3600));
        assert!(parse_tokens(br#"{"token_type":"Bearer","access_token":"bad token","expires_in":3600}"#).is_err());
        assert!(parse_tokens(br#"{"error":"invalid_grant"}"#).is_err());
        assert!(parse_tokens(&vec![0;65537]).is_err());
        assert!(open_authorization_browser(&Url::parse("https://example.com/").unwrap()).is_err());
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
