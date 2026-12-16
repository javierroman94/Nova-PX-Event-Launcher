//! Single native account session, only in memory. No IPC, file storage, scheduler
//! or remote sign-out is provided. The caller must obtain consent and approved
//! Microsoft/Minecraft application access before constructing real tokens.
use crate::{minecraft_auth::{self, AuthError, MinecraftSession}, oauth_pkce::MicrosoftTokens};
use std::time::Duration;

const RENEW_BEFORE: Duration = Duration::from_secs(300);

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum SessionError {
    AlreadySignedIn,
    NoSession,
    InteractiveSignInRequired,
    AccountChanged,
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
}
struct Active {
    microsoft: MicrosoftTokens,
    minecraft: MinecraftSession,
}
/// The mutable owner serializes login, renewal and logout. Never Clone, Debug
/// or Serialize. Does not promise memory zeroization or OS credential storage.
#[derive(Default)]
pub struct AccountSession { active: Option<Active> }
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
        })
    }
    /// Activate one profile after the full entitlement and profile checks.
    /// An explicit local logout is required before selecting a different account.
    pub fn sign_in(&mut self,tokens:MicrosoftTokens)->Result<(),SessionError>{
        self.sign_in_with(tokens,minecraft_auth::complete_login)
    }
    fn sign_in_with(&mut self,tokens:MicrosoftTokens,
        authenticate:impl FnOnce(&MicrosoftTokens)->Result<MinecraftSession,AuthError>)->Result<(),SessionError>{
        if self.active.is_some(){return Err(SessionError::AlreadySignedIn);}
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
        let previous=self.active.take().ok_or(SessionError::NoSession)?;
        let Active{microsoft,minecraft}=previous;
        let expected_id=minecraft.profile().id().to_owned();
        drop(minecraft);
        if !microsoft.can_refresh(){return Err(SessionError::InteractiveSignInRequired);}
        let microsoft=refresh(microsoft).map_err(|_|SessionError::InteractiveSignInRequired)?;
        let minecraft=authenticate(&microsoft).map_err(SessionError::Minecraft)?;
        if minecraft.profile().id()!=expected_id{return Err(SessionError::AccountChanged);}
        if minecraft.is_expired(){return Err(SessionError::InteractiveSignInRequired);}
        self.active=Some(Active{microsoft,minecraft});
        Ok(())
    }
    /// Drops this launcher's in-memory credential set. This is not revocation
    /// at Microsoft or a logout of the system browser and does not stop a game.
    pub fn sign_out(&mut self){self.active=None;}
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
        s.sign_out();s.sign_out();assert!(s.snapshot().is_none());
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
}
