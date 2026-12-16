//! Single native account session, with optional OS credential vault. No IPC, scheduler
//! or remote sign-out is provided. The caller must obtain consent and approved
//! Microsoft/Minecraft application access before constructing real tokens.
use crate::{minecraft_auth::{self, AuthError, MinecraftSession}, oauth_pkce::MicrosoftTokens};
use crate::credential_vault::{StoredGrant,SystemVault,Vault,VaultError};
use std::time::Duration;

const RENEW_BEFORE: Duration = Duration::from_secs(300);

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum SessionError {
    AlreadySignedIn,
    NoSession,
    InteractiveSignInRequired,
    AccountChanged,
    ConsentRequired,
    Vault(VaultError),
    Minecraft(AuthError),
}
/// Redacted status: only visible Minecraft profile data, not secrets.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct AccountSnapshot {
    pub profile_id: String,
    pub player_name: String,
    pub expires_in_seconds: u64,
    pub expired: bool,
    pub can_renew: bool,
    pub remembered: bool,
}
struct Active {
    microsoft: MicrosoftTokens,
    minecraft: MinecraftSession,
}
/// The mutable owner serializes login, renewal and logout. Never Clone, Debug
/// or Serialize. Does not promise memory zeroization. Persistence requires consent.
#[derive(Default)]
pub struct AccountSession { active: Option<Active>, remembered:bool }
impl AccountSession {
    pub fn new() -> Self { Self::default() }
    pub fn snapshot(&self) -> Option<AccountSnapshot> {
        let active=self.active.as_ref()?;
        let remaining=active.minecraft.expires_in();
        Some(AccountSnapshot {
            profile_id:active.minecraft.profile().id().into(),
            player_name:active.minecraft.profile().name().into(),
            expires_in_seconds:remaining.as_secs(),
            expired:remaining.is_zero(),
            can_renew:active.microsoft.can_refresh(),
            remembered:self.remembered,
        })
    }
    /// Activate one profile after the full entitlement and profile checks.
    /// An explicit local logout is required before selecting a different account.
    pub fn sign_in(&mut self,tokens:MicrosoftTokens)->Result<(),SessionError>{
        self.sign_in_with(tokens,minecraft_auth::complete_login)
    }
    fn sign_in_with(&mut self,tokens:MicrosoftTokens,
        authenticate:impl FnOnce(&MicrosoftTokens)->Result<MinecraftSession,AuthError>)->Result<(),SessionError>{
        if self.active.is_some()||self.remembered{return Err(SessionError::AlreadySignedIn);}
        let minecraft=authenticate(&tokens).map_err(SessionError::Minecraft)?;
        if minecraft.is_expired(){return Err(SessionError::InteractiveSignInRequired);}
        self.active=Some(Active{microsoft:tokens,minecraft});
        Ok(())
    }
    /// Check and renew on demand (for example before a future game launch).
    /// No background timer or real UI integration exists.
    /// Returns false when the current Minecraft token is not near expiration.
    pub fn renew_if_due(&mut self)->Result<bool,SessionError>{
        self.renew_if_due_with(MicrosoftTokens::renew,minecraft_auth::complete_login)
    }
    fn renew_if_due_with(&mut self,
        refresh:impl FnOnce(MicrosoftTokens)->std::io::Result<MicrosoftTokens>,
        authenticate:impl FnOnce(&MicrosoftTokens)->Result<MinecraftSession,AuthError>)->Result<bool,SessionError>{
        let current=self.active.as_ref().ok_or(SessionError::NoSession)?;
        if current.minecraft.expires_in()>RENEW_BEFORE{return Ok(false);}
        // A still valid session with no refresh grant remains usable until expiry.
        // Once expired, renew_with drops it and requires interactive login.
        if !current.microsoft.can_refresh() && !current.minecraft.is_expired(){return Ok(false);}
        self.renew_with(refresh,authenticate)?;
        Ok(true)
    }
    /// Explicit renewal. The previous session is removed first: if any stage
    /// fails, do not reuse stale or potentially revoked credentials.
    pub fn renew(&mut self)->Result<(),SessionError>{
        self.renew_with(MicrosoftTokens::renew,minecraft_auth::complete_login)
    }
    fn renew_with(&mut self,
        refresh:impl FnOnce(MicrosoftTokens)->std::io::Result<MicrosoftTokens>,
        authenticate:impl FnOnce(&MicrosoftTokens)->Result<MinecraftSession,AuthError>)->Result<(),SessionError>{
        self.renew_with_vault(&mut SystemVault,refresh,authenticate)
    }
    fn renew_with_vault(&mut self,vault:&mut impl Vault,
        refresh:impl FnOnce(MicrosoftTokens)->std::io::Result<MicrosoftTokens>,
        authenticate:impl FnOnce(&MicrosoftTokens)->Result<MinecraftSession,AuthError>)->Result<(),SessionError>{
        if self.active.is_none(){return Err(SessionError::NoSession);}
        let remember=self.remembered;
        // Remove a saved refresh grant before attempting rotation. If removal
        // fails, do not make any network call or use stale persisted credentials.
        if remember{delete_saved(vault)?;self.remembered=false;}
        let previous=self.active.take().ok_or(SessionError::NoSession)?;
        let Active{microsoft,minecraft}=previous;
        let expected_id=minecraft.profile().id().to_owned();
        drop(minecraft);
        if !microsoft.can_refresh(){return Err(SessionError::InteractiveSignInRequired);}
        let microsoft=refresh(microsoft).map_err(|_|SessionError::InteractiveSignInRequired)?;
        let minecraft=authenticate(&microsoft).map_err(SessionError::Minecraft)?;
        if minecraft.profile().id()!=expected_id{return Err(SessionError::AccountChanged);}
        if minecraft.is_expired(){return Err(SessionError::InteractiveSignInRequired);}
        let next=Active{microsoft,minecraft};
        if remember{write_saved(vault,&next)?;self.remembered=true;}
        self.active=Some(next);
        Ok(())
    }
    /// Save only the refresh grant in the OS vault after explicit user consent.
    pub fn remember(&mut self,consent:bool)->Result<(),SessionError>{
        self.remember_with(&mut SystemVault,consent)
    }
    fn remember_with(&mut self,vault:&mut impl Vault,consent:bool)->Result<(),SessionError>{
        if !consent{return Err(SessionError::ConsentRequired);}
        let active=self.active.as_ref().ok_or(SessionError::NoSession)?;
        if active.minecraft.is_expired(){return Err(SessionError::InteractiveSignInRequired);}
        write_saved(vault,active)?;
        self.remembered=true;
        Ok(())
    }
    /// Restore an explicitly selected saved account using the project's trusted
    /// registered client ID. A fresh Minecraft entitlement/profile check is mandatory.
    pub fn restore(&mut self,approved_client_id:&str,consent:bool)->Result<(),SessionError>{
        self.restore_with(&mut SystemVault,approved_client_id,consent,MicrosoftTokens::renew_grant,minecraft_auth::complete_login)
    }
    fn restore_with(&mut self,vault:&mut impl Vault,approved_client_id:&str,consent:bool,
        refresh:impl FnOnce(&str,String)->std::io::Result<MicrosoftTokens>,
        authenticate:impl FnOnce(&MicrosoftTokens)->Result<MinecraftSession,AuthError>)->Result<(),SessionError>{
        if !consent{return Err(SessionError::ConsentRequired);}
        if self.active.is_some()||self.remembered{return Err(SessionError::AlreadySignedIn);}
        let grant=vault.read().map_err(SessionError::Vault)?;
        if !grant.client_id.eq_ignore_ascii_case(approved_client_id){return Err(SessionError::AccountChanged);}
        delete_saved(vault)?;
        let microsoft=refresh(&grant.client_id,grant.refresh).map_err(|_|SessionError::InteractiveSignInRequired)?;
        let minecraft=authenticate(&microsoft).map_err(SessionError::Minecraft)?;
        if minecraft.profile().id()!=grant.profile_id{return Err(SessionError::AccountChanged);}
        if minecraft.is_expired(){return Err(SessionError::InteractiveSignInRequired);}
        let next=Active{microsoft,minecraft};
        write_saved(vault,&next)?;
        self.remembered=true;
        self.active=Some(next);
        Ok(())
    }
    /// Drops memory and deletes the persistent grant if this session saved one.
    /// No Microsoft revocation, browser logout or game termination is implied.
    pub fn sign_out(&mut self)->Result<(),SessionError>{
        self.sign_out_with(&mut SystemVault,false)
    }
    /// Explicitly forget any saved account, even with no active session.
    pub fn forget_saved_account(&mut self)->Result<(),SessionError>{
        self.sign_out_with(&mut SystemVault,true)
    }
    fn sign_out_with(&mut self,vault:&mut impl Vault,forget:bool)->Result<(),SessionError>{
        self.active=None;
        if self.remembered||forget{
            self.remembered=true; // keep blocked on deletion failure until user retries
            delete_saved(vault)?;
            self.remembered=false;
        }
        Ok(())
    }
}
fn delete_saved(vault:&mut impl Vault)->Result<(),SessionError>{
    match vault.delete(){Ok(())|Err(VaultError::NotFound)=>Ok(()),Err(e)=>Err(SessionError::Vault(e))}
}
fn write_saved(vault:&mut impl Vault,active:&Active)->Result<(),SessionError>{
    let (client,refresh)=active.microsoft.refresh_binding().ok_or(SessionError::InteractiveSignInRequired)?;
    let grant=StoredGrant::new(client,active.minecraft.profile().id(),refresh).map_err(SessionError::Vault)?;
    vault.write(&grant).map_err(SessionError::Vault)
}

#[cfg(test)]
mod tests{
    use super::*;
    use crate::minecraft_auth::{Failure,Stage};
    const ID:&str="0123456789abcdef0123456789abcdef";
    const OTHER:&str="abcdef0123456789abcdef0123456789";
    fn fixture_session(remaining:u64,refresh:bool)->AccountSession{
        let mut s=AccountSession::new();
        s.sign_in_with(MicrosoftTokens::fixture(refresh),|_|Ok(MinecraftSession::fixture(ID,"Nova_Test",Duration::from_secs(remaining)))).unwrap();
        s
    }
    fn auth_error()->AuthError{AuthError{stage:Stage::Entitlements,failure:Failure::NoJavaEntitlement}}
    #[test]fn guest_sign_in_and_sign_out(){
        let mut s=AccountSession::new();
        assert!(s.snapshot().is_none());
        assert_eq!(s.renew(),Err(SessionError::NoSession));
        assert_eq!(s.sign_in_with(MicrosoftTokens::fixture(true),|_|Err(auth_error())),Err(SessionError::Minecraft(auth_error())));
        assert!(s.snapshot().is_none());
        let mut s=fixture_session(3600,true);
        let snap=s.snapshot().unwrap();
        assert_eq!(snap.profile_id,ID);assert_eq!(snap.player_name,"Nova_Test");
        assert!(snap.can_renew&&!snap.expired);
        assert!(!format!("{snap:?}").contains("fixture-refresh"));
        assert_eq!(s.sign_in_with(MicrosoftTokens::fixture(true),|_|panic!("must not switch accounts")),Err(SessionError::AlreadySignedIn));
        s.sign_out().unwrap();s.sign_out().unwrap();assert!(s.snapshot().is_none());
    }
    #[test]fn renew_only_when_due_and_rechecks_entitlement(){
        let mut s=fixture_session(3600,true);
        assert_eq!(s.renew_if_due_with(|_|panic!("too early"),|_|panic!("too early")),Ok(false));
        let mut s=fixture_session(60,true);
        assert_eq!(s.renew_if_due_with(|_|Ok(MicrosoftTokens::fixture(true)),
            |_|Ok(MinecraftSession::fixture(ID,"Renamed",Duration::from_secs(3600)))),Ok(true));
        let snap=s.snapshot().unwrap();assert_eq!(snap.player_name,"Renamed");assert!(snap.expires_in_seconds>300);
        assert_eq!(s.renew_with(|_|Ok(MicrosoftTokens::fixture(true)),|_|Err(auth_error())),Err(SessionError::Minecraft(auth_error())));
        assert!(s.snapshot().is_none());
    }
    #[test]fn rejects_changed_identity_after_renewal(){
        let mut s=fixture_session(60,true);
        assert_eq!(s.renew_with(|_|Ok(MicrosoftTokens::fixture(true)),
            |_|Ok(MinecraftSession::fixture(OTHER,"Other",Duration::from_secs(3600)))),Err(SessionError::AccountChanged));
        assert!(s.snapshot().is_none());
    }
    #[test]fn network_failure_discards_stale_credentials(){
        let mut s=fixture_session(60,true);
        assert_eq!(s.renew_with(|_|Err(std::io::Error::other("synthetic secret")),|_|panic!("must not authenticate")),
            Err(SessionError::InteractiveSignInRequired));
        assert!(s.snapshot().is_none());
    }
    #[test]fn missing_refresh_grant_requires_interactive_sign_in(){
        let mut s=fixture_session(120,false);
        assert_eq!(s.renew_if_due_with(|_|panic!("no refresh token"),|_|panic!("no refresh token")),Ok(false));
        assert!(s.snapshot().is_some());
        assert_eq!(s.renew_with(|_|panic!("no refresh token"),|_|panic!("no refresh token")),Err(SessionError::InteractiveSignInRequired));
        assert!(s.snapshot().is_none());
    }
    #[test]fn expired_session_cannot_be_activated(){
        let mut s=AccountSession::new();
        assert_eq!(s.sign_in_with(MicrosoftTokens::fixture(true),
            |_|Ok(MinecraftSession::fixture(ID,"Nova_Test",Duration::ZERO))),Err(SessionError::InteractiveSignInRequired));
        assert!(s.snapshot().is_none());
        let mut s=fixture_session(60,true);
        assert_eq!(s.renew_with(|_|Ok(MicrosoftTokens::fixture(true)),
            |_|Ok(MinecraftSession::fixture(ID,"Nova_Test",Duration::ZERO))),Err(SessionError::InteractiveSignInRequired));
        assert!(s.snapshot().is_none());
    }
    const CLIENT:&str="12345678-1234-1234-1234-123456789abc";
    #[derive(Default)]
    struct MockVault{grant:Option<StoredGrant>,fail_delete:bool,fail_write:bool}
    impl Vault for MockVault{
        fn write(&mut self,g:&StoredGrant)->Result<(),VaultError>{
            if self.fail_write{return Err(VaultError::Unavailable);}
            self.grant=Some(StoredGrant::new(&g.client_id,&g.profile_id,&g.refresh)?);Ok(())
        }
        fn read(&mut self)->Result<StoredGrant,VaultError>{
            let g=self.grant.as_ref().ok_or(VaultError::NotFound)?;
            StoredGrant::new(&g.client_id,&g.profile_id,&g.refresh)
        }
        fn delete(&mut self)->Result<(),VaultError>{
            if self.fail_delete{return Err(VaultError::Unavailable);}
            self.grant.take().map(|_|()).ok_or(VaultError::NotFound)
        }
    }
    #[test]fn remembers_only_after_consent_and_forgets_on_logout(){
        let mut v=MockVault::default();let mut s=fixture_session(90,true);
        assert_eq!(s.remember_with(&mut v,false),Err(SessionError::ConsentRequired));assert!(v.grant.is_none());
        s.remember_with(&mut v,true).unwrap();assert!(s.snapshot().unwrap().remembered);
        assert_eq!(v.grant.as_ref().unwrap().profile_id,ID);
        assert_eq!(v.grant.as_ref().unwrap().refresh,"fixture-refresh");
        s.sign_out_with(&mut v,false).unwrap();assert!(v.grant.is_none()&&s.snapshot().is_none());
    }
    #[test]fn restore_requires_same_app_and_profile_and_consumes_saved_grant(){
        let mut v=MockVault::default();let mut s=fixture_session(60,true);
        s.remember_with(&mut v,true).unwrap();
        let mut fresh=AccountSession::new();
        assert_eq!(fresh.restore_with(&mut v,"00000000-0000-0000-0000-000000000000",true,|_,_|panic!("wrong app"),|_|panic!("wrong app")),Err(SessionError::AccountChanged));
        assert!(v.grant.is_some());
        assert_eq!(fresh.restore_with(&mut v,CLIENT,true,|_,_|Ok(MicrosoftTokens::fixture(true)),|_|Ok(MinecraftSession::fixture(OTHER,"Other",Duration::from_secs(3600)))),Err(SessionError::AccountChanged));
        assert!(v.grant.is_none()&&fresh.snapshot().is_none());
        s.remember_with(&mut v,true).unwrap();
        fresh.restore_with(&mut v,CLIENT,true,|c,r|{assert_eq!(c,CLIENT);assert_eq!(r,"fixture-refresh");Ok(MicrosoftTokens::fixture(true))},
            |_|Ok(MinecraftSession::fixture(ID,"Nova_Test",Duration::from_secs(3600)))).unwrap();
        assert!(fresh.snapshot().unwrap().remembered&&v.grant.is_some());
    }
    #[test]fn vault_failure_prevents_rotation_and_failed_logout_blocks_account_switch(){
        let mut v=MockVault::default();let mut s=fixture_session(60,true);
        s.remember_with(&mut v,true).unwrap();v.fail_delete=true;
        assert_eq!(s.renew_with_vault(&mut v,|_|panic!("must not rotate"),|_|panic!("must not authenticate")),Err(SessionError::Vault(VaultError::Unavailable)));
        assert!(s.snapshot().is_some());
        assert_eq!(s.sign_out_with(&mut v,false),Err(SessionError::Vault(VaultError::Unavailable)));
        assert!(s.snapshot().is_none());
        assert_eq!(s.sign_in_with(MicrosoftTokens::fixture(true),|_|panic!("must not switch")),Err(SessionError::AlreadySignedIn));
        v.fail_delete=false;s.sign_out_with(&mut v,true).unwrap();
        assert!(!s.remembered&&v.grant.is_none());
    }
    #[test]fn remembered_renewal_deletes_old_grant_on_failed_authentication(){
        let mut v=MockVault::default();let mut s=fixture_session(60,true);
        s.remember_with(&mut v,true).unwrap();
        assert_eq!(s.renew_with_vault(&mut v,|_|Ok(MicrosoftTokens::fixture(true)),|_|Err(auth_error())),Err(SessionError::Minecraft(auth_error())));
        assert!(s.snapshot().is_none()&&v.grant.is_none());
    }

}
