//! Opt-in native refresh credential store. No plaintext file fallback, IPC,
//! arbitrary account key, shell or token in process arguments.
//! Platform adapters require a user session and real OS validation.
use std::str;

const SERVICE:&str="dev.novapx.preview.account.v1";
const ACCOUNT:&str="microsoft-refresh";
const MAX_BLOB:usize=2560; // Windows generic credential limit; portable bound.
#[derive(Clone,Copy,Debug,PartialEq,Eq)]
pub enum VaultError{Unavailable,NotFound,Invalid,TooLarge}
type Result<T>=std::result::Result<T,VaultError>;

/// Stored refresh grant only, never access tokens, passwords or profile name.
/// Deliberately not Debug, Clone or Serialize.
pub(crate) struct StoredGrant{pub(crate) client_id:String,pub(crate) profile_id:String,pub(crate) refresh:String}
fn valid_client(id:&str)->bool{
    id.len()==36&&id.bytes().enumerate().all(|(i,b)|if matches!(i,8|13|18|23){b==b'-'}else{b.is_ascii_hexdigit()})
}
fn valid_profile(id:&str)->bool{
    id.len()==32&&id.bytes().all(|b|b.is_ascii_hexdigit())&&id.bytes().any(|b|b!=b'0')
}
impl StoredGrant{
    pub(crate) fn new(client_id:&str,profile_id:&str,refresh:&str)->Result<Self>{
        if !valid_client(client_id)||!valid_profile(profile_id)||refresh.is_empty()||
            !refresh.bytes().all(|b|b.is_ascii_graphic()){return Err(VaultError::Invalid);}
        let grant=Self{client_id:client_id.into(),profile_id:profile_id.to_ascii_lowercase(),refresh:refresh.into()};
        grant.encode()?;
        Ok(grant)
    }
    fn encode(&self)->Result<Vec<u8>>{
        let bytes=format!("NOVA1\n{}\n{}\n{}",self.client_id,self.profile_id,self.refresh).into_bytes();
        if bytes.len()>MAX_BLOB{return Err(VaultError::TooLarge);}
        Ok(bytes)
    }
    fn decode(bytes:&[u8])->Result<Self>{
        if bytes.len()>MAX_BLOB{return Err(VaultError::TooLarge);}
        let input=str::from_utf8(bytes).map_err(|_|VaultError::Invalid)?;
        let mut fields=input.splitn(4,'\n');
        if fields.next()!=Some("NOVA1"){return Err(VaultError::Invalid);}
        let client=fields.next().ok_or(VaultError::Invalid)?;
        let profile=fields.next().ok_or(VaultError::Invalid)?;
        let refresh=fields.next().ok_or(VaultError::Invalid)?;
        Self::new(client,profile,refresh)
    }
}
/// Private interface supports deterministic tests without touching real keychains.
pub(crate) trait Vault{
    fn write(&mut self,grant:&StoredGrant)->Result<()>;
    fn read(&mut self)->Result<StoredGrant>;
    fn delete(&mut self)->Result<()>;
}
pub(crate) struct SystemVault;
impl Vault for SystemVault{
    fn write(&mut self,grant:&StoredGrant)->Result<()>{platform::write(&grant.encode()?)}
    fn read(&mut self)->Result<StoredGrant>{StoredGrant::decode(&platform::read()?)}
    fn delete(&mut self)->Result<()>{platform::delete()}
}

#[cfg(windows)]
mod platform{
    use super::*;
    use std::{ptr,slice};
    use windows_sys::Win32::{Foundation::ERROR_NOT_FOUND,Security::Credentials::{
        CredWriteW,CredReadW,CredDeleteW,CredFree,CREDENTIALW,CRED_TYPE_GENERIC,CRED_PERSIST_LOCAL_MACHINE}};
    fn target()->Vec<u16>{format!("{SERVICE}/{ACCOUNT}").encode_utf16().chain(Some(0)).collect()}
    fn failed()->VaultError{
        if std::io::Error::last_os_error().raw_os_error()==Some(ERROR_NOT_FOUND as i32){VaultError::NotFound}
        else{VaultError::Unavailable}
    }
    struct Credential(*mut CREDENTIALW);
    impl Drop for Credential{
        fn drop(&mut self){unsafe{CredFree(self.0.cast());}}
    }
    pub(super) fn write(bytes:&[u8])->Result<()>{
        if bytes.is_empty()||bytes.len()>MAX_BLOB{return Err(VaultError::TooLarge);}
        let mut name=target();
        let mut user:Vec<u16>=ACCOUNT.encode_utf16().chain(Some(0)).collect();
        let mut blob=bytes.to_vec();
        // CREDENTIALW is a C struct whose pointer fields may be null; initialized
        // locally and consumed synchronously by the OS.
        let mut credential:CREDENTIALW=unsafe{std::mem::zeroed()};
        credential.Type=CRED_TYPE_GENERIC;
        credential.TargetName=name.as_mut_ptr();
        credential.UserName=user.as_mut_ptr();
        credential.CredentialBlob=blob.as_mut_ptr();
        credential.CredentialBlobSize=blob.len() as u32;
        credential.Persist=CRED_PERSIST_LOCAL_MACHINE;
        if unsafe{CredWriteW(&credential,0)}==0{return Err(failed());}
        Ok(())
    }
    pub(super) fn read()->Result<Vec<u8>>{
        let name=target();
        let mut raw=ptr::null_mut();
        if unsafe{CredReadW(name.as_ptr(),CRED_TYPE_GENERIC,0,&mut raw)}==0{return Err(failed());}
        if raw.is_null(){return Err(VaultError::Invalid);}
        let credential=Credential(raw);
        let item=unsafe{&*credential.0};
        let len=item.CredentialBlobSize as usize;
        if item.Type!=CRED_TYPE_GENERIC||len==0||len>MAX_BLOB||item.CredentialBlob.is_null(){return Err(VaultError::Invalid);}
        Ok(unsafe{slice::from_raw_parts(item.CredentialBlob,len)}.to_vec())
    }
    pub(super) fn delete()->Result<()>{
        let name=target();
        if unsafe{CredDeleteW(name.as_ptr(),CRED_TYPE_GENERIC,0)}==0{return Err(failed());}
        Ok(())
    }
}

#[cfg(target_os="macos")]
mod platform{
    use super::*;
    use std::{ffi::c_void,ptr,slice};
    type Cf=*const c_void;
    const NOT_FOUND:i32=-25300;
    #[link(name="CoreFoundation",kind="framework")]
    extern "C"{
        fn CFStringCreateWithBytes(allocator:Cf,bytes:*const u8,len:isize,encoding:u32,external:u8)->Cf;
        fn CFDataCreate(allocator:Cf,bytes:*const u8,len:isize)->Cf;
        fn CFDataGetLength(data:Cf)->isize;
        fn CFDataGetBytePtr(data:Cf)->*const u8;
        fn CFDataGetTypeID()->usize;
        fn CFGetTypeID(value:Cf)->usize;
        fn CFDictionaryCreate(allocator:Cf,keys:*const Cf,values:*const Cf,count:isize,key_callbacks:Cf,value_callbacks:Cf)->Cf;
        fn CFRelease(value:Cf);
        static kCFBooleanTrue:Cf;
        static kCFTypeDictionaryKeyCallBacks:c_void;
        static kCFTypeDictionaryValueCallBacks:c_void;
    }
    #[link(name="Security",kind="framework")]
    extern "C"{
        static kSecClass:Cf;
        static kSecClassGenericPassword:Cf;
        static kSecAttrService:Cf;
        static kSecAttrAccount:Cf;
        static kSecValueData:Cf;
        static kSecReturnData:Cf;
        fn SecItemAdd(attributes:Cf,result:*mut Cf)->i32;
        fn SecItemUpdate(query:Cf,attributes:Cf)->i32;
        fn SecItemCopyMatching(query:Cf,result:*mut Cf)->i32;
        fn SecItemDelete(query:Cf)->i32;
    }
    struct Owned(Cf);
    impl Owned{
        fn new(value:Cf)->Result<Self>{if value.is_null(){Err(VaultError::Unavailable)}else{Ok(Self(value))}}
        fn string(s:&str)->Result<Self>{Self::new(unsafe{
            CFStringCreateWithBytes(ptr::null(),s.as_ptr(),s.len() as isize,0x08000100,0)
        })}
        fn data(bytes:&[u8])->Result<Self>{Self::new(unsafe{CFDataCreate(ptr::null(),bytes.as_ptr(),bytes.len() as isize)})}
    }
    impl Drop for Owned{fn drop(&mut self){unsafe{CFRelease(self.0)}}}
    // CoreFoundation callbacks retain the supplied keys and values; Owned
    // releases every created/copied object after the synchronous call.
    fn dict(keys:&[Cf],values:&[Cf])->Result<Owned>{
        if keys.len()!=values.len(){return Err(VaultError::Invalid);}
        Owned::new(unsafe{CFDictionaryCreate(ptr::null(),keys.as_ptr(),values.as_ptr(),keys.len() as isize,ptr::addr_of!(kCFTypeDictionaryKeyCallBacks),ptr::addr_of!(kCFTypeDictionaryValueCallBacks))})
    }
    fn status(code:i32)->Result<()>{
        match code{0=>Ok(()),NOT_FOUND=>Err(VaultError::NotFound),_=>Err(VaultError::Unavailable)}
    }
    pub(super) fn write(bytes:&[u8])->Result<()>{
        if bytes.is_empty()||bytes.len()>MAX_BLOB{return Err(VaultError::TooLarge);}
        let service=Owned::string(SERVICE)?;let account=Owned::string(ACCOUNT)?;let data=Owned::data(bytes)?;
        unsafe{
            let query=dict(&[kSecClass,kSecAttrService,kSecAttrAccount],&[kSecClassGenericPassword,service.0,account.0])?;
            let update=dict(&[kSecValueData],&[data.0])?;
            match SecItemUpdate(query.0,update.0){
                0=>Ok(()),
                NOT_FOUND=>{
                    let add=dict(&[kSecClass,kSecAttrService,kSecAttrAccount,kSecValueData],
                        &[kSecClassGenericPassword,service.0,account.0,data.0])?;
                    status(SecItemAdd(add.0,ptr::null_mut()))
                }
                code=>status(code)
            }
        }
    }
    pub(super) fn read()->Result<Vec<u8>>{
        let service=Owned::string(SERVICE)?;let account=Owned::string(ACCOUNT)?;
        unsafe{
            let query=dict(&[kSecClass,kSecAttrService,kSecAttrAccount,kSecReturnData],
                &[kSecClassGenericPassword,service.0,account.0,kCFBooleanTrue])?;
            let mut raw=ptr::null();
            status(SecItemCopyMatching(query.0,&mut raw))?;
            let data=Owned::new(raw)?;
            if CFGetTypeID(data.0)!=CFDataGetTypeID(){return Err(VaultError::Invalid);}
            let len=CFDataGetLength(data.0);
            let bytes=CFDataGetBytePtr(data.0);
            if len<=0||len as usize>MAX_BLOB||bytes.is_null(){return Err(VaultError::Invalid);}
            Ok(slice::from_raw_parts(bytes,len as usize).to_vec())
        }
    }
    pub(super) fn delete()->Result<()>{
        let service=Owned::string(SERVICE)?;let account=Owned::string(ACCOUNT)?;
        unsafe{
            let query=dict(&[kSecClass,kSecAttrService,kSecAttrAccount],&[kSecClassGenericPassword,service.0,account.0])?;
            status(SecItemDelete(query.0))
        }
    }
}

#[cfg(target_os="linux")]
mod platform{
    use super::*;
    use std::{io::{Read,Write},process::{Command,Stdio},thread,time::{Duration,Instant}};
    const TOOL:&str="/usr/bin/secret-tool";
    // Passing attributes only, never a credential, on argv. Bound the subprocess
    // and all output. An unavailable/locked keyring fails closed.
    fn run(operation:&str,input:Option<&[u8]>)->Result<Vec<u8>>{
        let mut command=Command::new(TOOL);
        command.arg(operation);
        if operation=="store"{command.arg("--label=NOVA PX Preview Microsoft session");}
        command.args(["service",SERVICE,"account",ACCOUNT])
            .stdin(if input.is_some(){Stdio::piped()}else{Stdio::null()})
            .stdout(if operation=="lookup"{Stdio::piped()}else{Stdio::null()})
            .stderr(Stdio::null());
        let mut child=command.spawn().map_err(|_|VaultError::Unavailable)?;
        if let Some(bytes)=input{
            let result=child.stdin.take().ok_or(VaultError::Unavailable).and_then(|mut stdin|stdin.write_all(bytes).map_err(|_|VaultError::Unavailable));
            if result.is_err(){let _=child.kill();let _=child.wait();return Err(VaultError::Unavailable);}
        }
        let reader=child.stdout.take().map(|stdout|thread::spawn(move||{
            let mut output=Vec::new();
            stdout.take((MAX_BLOB+1) as u64).read_to_end(&mut output).map_err(|_|VaultError::Unavailable)?;
            Ok::<_,VaultError>(output)
        }));
        let deadline=Instant::now()+Duration::from_secs(30);
        let status=loop{
            match child.try_wait(){
                Ok(Some(status))=>break status,
                Ok(None) if Instant::now()<deadline=>thread::sleep(Duration::from_millis(25)),
                _=>{let _=child.kill();let _=child.wait();return Err(VaultError::Unavailable);}
            }
        };
        if !status.success(){return Err(VaultError::Unavailable);}
        if let Some(reader)=reader{
            let output=reader.join().map_err(|_|VaultError::Unavailable)??;
            if output.len()>MAX_BLOB{return Err(VaultError::TooLarge);}
            if output.is_empty(){return Err(VaultError::NotFound);}
            Ok(output)
        }else{Ok(Vec::new())}
    }
    pub(super) fn write(bytes:&[u8])->Result<()>{
        if bytes.is_empty()||bytes.len()>MAX_BLOB{return Err(VaultError::TooLarge);}
        run("store",Some(bytes)).map(|_|())
    }
    pub(super) fn read()->Result<Vec<u8>>{run("lookup",None)}
    pub(super) fn delete()->Result<()>{run("clear",None).map(|_|())}
}
#[cfg(not(any(windows,target_os="macos",target_os="linux")))]
mod platform{
    use super::*;
    pub(super) fn write(_: &[u8])->Result<()>{Err(VaultError::Unavailable)}
    pub(super) fn read()->Result<Vec<u8>>{Err(VaultError::Unavailable)}
    pub(super) fn delete()->Result<()>{Err(VaultError::Unavailable)}
}

#[cfg(test)]
mod tests{
    use super::*;
    const CLIENT:&str="12345678-1234-1234-1234-123456789abc";
    const PROFILE:&str="0123456789abcdef0123456789abcdef";
    #[test]fn record_round_trip_keeps_only_refresh_and_binding(){
        let grant=StoredGrant::new(CLIENT,PROFILE,"fixture-refresh").unwrap();
        let bytes=grant.encode().unwrap();
        let restored=StoredGrant::decode(&bytes).unwrap();
        assert_eq!(restored.client_id,CLIENT);assert_eq!(restored.profile_id,PROFILE);
        assert_eq!(restored.refresh,"fixture-refresh");
        assert!(!str::from_utf8(&bytes).unwrap().contains("access_token"));
    }
    #[test]fn record_rejects_bad_version_ids_and_control_characters(){
        assert!(StoredGrant::new("unknown",PROFILE,"secret").is_err());
        assert!(StoredGrant::new(CLIENT,"00000000000000000000000000000000","secret").is_err());
        assert!(StoredGrant::new(CLIENT,PROFILE,"bad\nsecret").is_err());
        assert!(StoredGrant::decode(b"NOVA2\ninvalid").is_err());
        assert!(StoredGrant::decode(b"\xff").is_err());
        assert!(StoredGrant::new(CLIENT,PROFILE,&"a".repeat(MAX_BLOB)).is_err());
    }
}
