//! Native-only Xbox Live -> XSTS -> Minecraft Services authentication.
//! No IPC, disk persistence, launch command or application registration is enabled.
//! Only call with a Microsoft token obtained through NOVA's approved public client.
use crate::oauth_pkce::MicrosoftTokens;
use reqwest::blocking::{Client, Response};
use serde_json::{json, Value};
use std::{fmt, io::Read, time::{Duration, Instant}};

const MAX_RESPONSE: u64 = 1024 * 1024;
const MAX_TOKEN: usize = 32768;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Stage { XboxLive, Xsts, Minecraft, Entitlements, Profile }
impl Stage {
    fn url(self) -> &'static str {
        match self {
            Self::XboxLive => "https://user.auth.xboxlive.com/user/authenticate",
            Self::Xsts => "https://xsts.auth.xboxlive.com/xsts/authorize",
            Self::Minecraft => "https://api.minecraftservices.com/authentication/login_with_xbox",
            Self::Entitlements => "https://api.minecraftservices.com/entitlements/mcstore",
            Self::Profile => "https://api.minecraftservices.com/minecraft/profile",
        }
    }
}
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Failure { Connection, Rejected, Unavailable, InvalidResponse, IdentityMismatch, NoJavaEntitlement, NoProfile, Expired }
/// Safe error: never carries HTTP bodies, URLs, identities or credentials.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct AuthError { pub stage: Stage, pub failure: Failure }
impl fmt::Display for AuthError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "Minecraft authentication: {:?}: {:?}", self.stage, self.failure)
    }
}
impl std::error::Error for AuthError {}
type Result<T> = std::result::Result<T, AuthError>;
fn err(stage: Stage, failure: Failure) -> AuthError { AuthError { stage, failure } }
fn invalid(stage: Stage) -> AuthError { err(stage, Failure::InvalidResponse) }

/// Validated public profile only. No account email, Xbox ID or access token.
pub struct MinecraftProfile { id: String, name: String }
impl MinecraftProfile {
    pub fn id(&self) -> &str { &self.id }
    pub fn name(&self) -> &str { &self.name }
}
/// In-memory session. Deliberately not Debug, Clone or Serialize.
/// Token access and persistence are not exposed by this prototype.
pub struct MinecraftSession {
    profile: MinecraftProfile,
    _access_token: String,
    expires_at: Instant,
}
impl MinecraftSession {
    pub fn profile(&self) -> &MinecraftProfile { &self.profile }
    pub fn expires_in(&self) -> Duration { self.expires_at.saturating_duration_since(Instant::now()) }
    pub fn is_expired(&self) -> bool { self.expires_in().is_zero() }
}

struct XboxToken { access: String, user_hash: String }
fn token(value: &Value, stage: Stage) -> Result<String> {
    let s = value.as_str().ok_or_else(|| invalid(stage))?;
    if s.is_empty() || s.len() > MAX_TOKEN || !s.bytes().all(|b| b.is_ascii_graphic() && b != b';') {
        return Err(invalid(stage));
    }
    Ok(s.into())
}
fn parse_xbox(value: &Value, stage: Stage) -> Result<XboxToken> {
    let access = token(&value["Token"], stage)?;
    let users = value["DisplayClaims"]["xui"].as_array().ok_or_else(|| invalid(stage))?;
    if users.len() != 1 { return Err(invalid(stage)); }
    let user_hash = users[0]["uhs"].as_str()
        .filter(|s| !s.is_empty() && s.len() <= 64 && s.bytes().all(|b| b.is_ascii_alphanumeric()))
        .ok_or_else(|| invalid(stage))?;
    Ok(XboxToken { access, user_hash: user_hash.into() })
}
fn parse_minecraft(value: &Value) -> Result<(String, Duration)> {
    let stage = Stage::Minecraft;
    if !value["token_type"].as_str().is_some_and(|s| s.eq_ignore_ascii_case("Bearer")) {
        return Err(invalid(stage));
    }
    let access = token(&value["access_token"], stage)?;
    let seconds = value["expires_in"].as_u64().filter(|n| *n > 0 && *n <= 86400).ok_or_else(|| invalid(stage))?;
    Ok((access, Duration::from_secs(seconds)))
}
/// Online entitlement check only, over authenticated HTTPS. Not offline proof
/// or verification of entitlement JWT signatures.
fn check_entitlements(value: &Value) -> Result<()> {
    let stage = Stage::Entitlements;
    let items = value["items"].as_array().ok_or_else(|| invalid(stage))?;
    if items.len() > 256 { return Err(invalid(stage)); }
    let mut has_java = false;
    for item in items {
        let name = item["name"].as_str().filter(|s| !s.is_empty() && s.len() <= 128)
            .ok_or_else(|| invalid(stage))?;
        if matches!(name, "game_minecraft" | "product_minecraft") {
            // The endpoint includes a signature; require a nonempty bounded
            // string but do not claim cryptographic offline verification.
            token(&item["signature"], stage)?;
            has_java = true;
        }
    }
    if !has_java { return Err(err(stage, Failure::NoJavaEntitlement)); }
    Ok(())
}
fn parse_profile(value: &Value) -> Result<MinecraftProfile> {
    let stage = Stage::Profile;
    let id = value["id"].as_str().filter(|s| s.len() == 32 && s.bytes().all(|b| b.is_ascii_hexdigit())
        && s.bytes().any(|b| b != b'0')).ok_or_else(|| invalid(stage))?;
    let name = value["name"].as_str().filter(|s| (1..=16).contains(&s.len())
        && s.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_')).ok_or_else(|| invalid(stage))?;
    Ok(MinecraftProfile { id: id.to_ascii_lowercase(), name: name.into() })
}
fn response_json(stage: Stage, reader: impl Read) -> Result<Value> {
    let mut bytes = Vec::new();
    reader.take(MAX_RESPONSE + 1).read_to_end(&mut bytes).map_err(|_| err(stage, Failure::Connection))?;
    if bytes.len() as u64 > MAX_RESPONSE { return Err(invalid(stage)); }
    serde_json::from_slice(&bytes).map_err(|_| invalid(stage))
}
fn status_error(stage: Stage, code: u16) -> AuthError {
    if stage == Stage::Profile && code == 404 { return err(stage, Failure::NoProfile); }
    if code == 429 || code >= 500 { return err(stage, Failure::Unavailable); }
    err(stage, Failure::Rejected)
}

trait Transport {
    fn send(&mut self, stage: Stage, body: Option<Value>, bearer: Option<&str>) -> Result<Value>;
}
struct HttpsTransport { client: Client }
impl HttpsTransport {
    fn new() -> Result<Self> {
        let client = Client::builder().https_only(true)
            .redirect(reqwest::redirect::Policy::none()).no_proxy()
            .connect_timeout(Duration::from_secs(10)).timeout(Duration::from_secs(20))
            .build().map_err(|_| err(Stage::XboxLive, Failure::Connection))?;
        Ok(Self { client })
    }
}
fn parse_response(stage: Stage, response: Response) -> Result<Value> {
    if !response.status().is_success() { return Err(status_error(stage, response.status().as_u16())); }
    if response.content_length().is_some_and(|n| n > MAX_RESPONSE) { return Err(invalid(stage)); }
    response_json(stage, response)
}
impl Transport for HttpsTransport {
    fn send(&mut self, stage: Stage, body: Option<Value>, bearer: Option<&str>) -> Result<Value> {
        // Method/authentication is determined by the stage, never by user input.
        let mut req = match (stage, body, bearer) {
            (Stage::XboxLive | Stage::Xsts | Stage::Minecraft, Some(body), None) => {
                let bytes = serde_json::to_vec(&body).map_err(|_| invalid(stage))?;
                self.client.post(stage.url()).header("Content-Type", "application/json").body(bytes)
            }
            (Stage::Entitlements | Stage::Profile, None, Some(access)) =>
                self.client.get(stage.url()).bearer_auth(access),
            _ => return Err(invalid(stage)),
        }.header("Accept", "application/json");
        if matches!(stage, Stage::XboxLive | Stage::Xsts) {
            req = req.header("x-xbl-contract-version", "1");
        }
        let response = req.send().map_err(|_| err(stage, Failure::Connection))?;
        parse_response(stage, response)
    }
}

fn authenticate(transport: &mut impl Transport, microsoft_access: &str) -> Result<MinecraftSession> {
    let access = token(&Value::String(microsoft_access.into()), Stage::XboxLive)?;
    let xbox = parse_xbox(&transport.send(Stage::XboxLive, Some(json!({
        "Properties":{"AuthMethod":"RPS","SiteName":"user.auth.xboxlive.com","RpsTicket":format!("d={access}")},
        "RelyingParty":"http://auth.xboxlive.com","TokenType":"JWT"
    })), None)?, Stage::XboxLive)?;
    let xsts = parse_xbox(&transport.send(Stage::Xsts, Some(json!({
        "Properties":{"SandboxId":"RETAIL","UserTokens":[&xbox.access]},
        "RelyingParty":"rp://api.minecraftservices.com/","TokenType":"JWT"
    })), None)?, Stage::Xsts)?;
    if xbox.user_hash != xsts.user_hash { return Err(err(Stage::Xsts, Failure::IdentityMismatch)); }
    let start = Instant::now();
    let (mc_access, validity) = parse_minecraft(&transport.send(Stage::Minecraft, Some(json!({
        "identityToken":format!("XBL3.0 x={};{}", xsts.user_hash, xsts.access)
    })), None)?)?;
    let expires_at = start + validity;
    check_entitlements(&transport.send(Stage::Entitlements, None, Some(&mc_access))?)?;
    let profile = parse_profile(&transport.send(Stage::Profile, None, Some(&mc_access))?)?;
    if Instant::now() >= expires_at { return Err(err(Stage::Profile, Failure::Expired)); }
    Ok(MinecraftSession { profile, _access_token: mc_access, expires_at })
}

/// Exchange a native Microsoft authorization result for a verified online
/// Java profile. The caller retains the Microsoft token set in native memory.
/// This function is not wired into the launcher UI.
pub(crate) fn complete_login(tokens: &MicrosoftTokens) -> Result<MinecraftSession> {
    let access=tokens.access_token().map_err(|_|err(Stage::XboxLive,Failure::Expired))?;
    authenticate(&mut HttpsTransport::new()?,access)
}

#[cfg(test)]
impl MinecraftSession {
    pub(crate) fn fixture(id:&str,name:&str,remaining:Duration)->Self{
        Self{profile:MinecraftProfile{id:id.into(),name:name.into()},_access_token:"mc-fixture".into(),expires_at:Instant::now()+remaining}
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::VecDeque;

    struct Fixture {
        responses: VecDeque<Result<Value>>,
        stages: Vec<Stage>,
    }
    impl Transport for Fixture {
        fn send(&mut self, stage: Stage, body: Option<Value>, bearer: Option<&str>) -> Result<Value> {
            self.stages.push(stage);
            match stage {
                Stage::XboxLive => {
                    assert!(bearer.is_none());
                    let body = body.unwrap();
                    assert_eq!(body["Properties"]["RpsTicket"], "d=ms-fixture");
                    assert_eq!(body["RelyingParty"], "http://auth.xboxlive.com");
                }
                Stage::Xsts => {
                    assert!(bearer.is_none());
                    let body = body.unwrap();
                    assert_eq!(body["Properties"]["UserTokens"][0], "xbl-fixture");
                    assert_eq!(body["RelyingParty"], "rp://api.minecraftservices.com/");
                }
                Stage::Minecraft => {
                    assert!(bearer.is_none());
                    assert_eq!(body.unwrap()["identityToken"], "XBL3.0 x=123;xsts-fixture");
                }
                Stage::Entitlements | Stage::Profile => {
                    assert!(body.is_none());
                    assert_eq!(bearer, Some("mc-fixture"));
                }
            }
            self.responses.pop_front().expect("unexpected authentication step")
        }
    }
    fn xbox(access: &str, user: &str) -> Value {
        json!({"Token":access,"DisplayClaims":{"xui":[{"uhs":user}]}})
    }
    fn fixture() -> Fixture {
        Fixture { stages: vec![], responses: VecDeque::from([
            Ok(xbox("xbl-fixture", "123")), Ok(xbox("xsts-fixture", "123")),
            Ok(json!({"access_token":"mc-fixture","token_type":"Bearer","expires_in":3600})),
            Ok(json!({"items":[{"name":"game_minecraft","signature":"fixture.sig"}]})),
            Ok(json!({"id":"0123456789abcdef0123456789abcdef","name":"Nova_Test"})),
        ]) }
    }
    fn failure(f: &mut Fixture, expected: AuthError) {
        // Avoid unwrap_err, which would require Debug on secret-bearing session.
        match authenticate(f, "ms-fixture") {
            Ok(_) => panic!("unexpected authentication success"),
            Err(e) => assert_eq!(e, expected),
        }
    }
    #[test]
    fn complete_chain_validates_profile_and_license() {
        let mut f = fixture();
        let session = authenticate(&mut f, "ms-fixture").unwrap();
        assert_eq!(session.profile().name(), "Nova_Test");
        assert_eq!(session.profile().id(), "0123456789abcdef0123456789abcdef");
        assert!(!session.is_expired());
        assert_eq!(f.stages, [Stage::XboxLive, Stage::Xsts, Stage::Minecraft, Stage::Entitlements, Stage::Profile]);
        assert!(f.responses.is_empty());
    }
    #[test]
    fn rejects_xsts_identity_mismatch() {
        let mut f = fixture();
        f.responses[1] = Ok(xbox("xsts-fixture", "456"));
        failure(&mut f, err(Stage::Xsts, Failure::IdentityMismatch));
        assert_eq!(f.stages.len(), 2);
    }
    #[test]
    fn rejects_missing_java_entitlement_before_profile() {
        for items in [json!([]), json!([{"name":"game_minecraft_bedrock","signature":"fixture"}])] {
            let mut f = fixture();
            f.responses[3] = Ok(json!({"items":items}));
            failure(&mut f, err(Stage::Entitlements, Failure::NoJavaEntitlement));
            assert_eq!(f.stages.len(), 4);
        }
    }
    #[test]
    fn rejects_malformed_entitlement_and_profile() {
        let mut f = fixture();
        f.responses[3] = Ok(json!({"items":[{"name":"game_minecraft"}]}));
        failure(&mut f, invalid(Stage::Entitlements));
        let mut f = fixture();
        f.responses[4] = Ok(json!({"id":"invalid","name":"Nova_Test"}));
        failure(&mut f, invalid(Stage::Profile));
        let mut f = fixture();
        f.responses[4] = Ok(json!({"id":"0123456789abcdef0123456789abcdef","name":"bad name"}));
        failure(&mut f, invalid(Stage::Profile));
    }
    #[test]
    fn validates_tokens_and_bounded_response() {
        assert!(parse_xbox(&xbox("bad\nheader", "123"), Stage::XboxLive).is_err());
        assert!(parse_xbox(&xbox("bad;token", "123"), Stage::Xsts).is_err());
        assert!(parse_xbox(&json!({"Token":"test","DisplayClaims":{"xui":[]}}), Stage::Xsts).is_err());
        assert!(parse_minecraft(&json!({"access_token":"x","token_type":"Bearer","expires_in":0})).is_err());
        assert!(parse_minecraft(&json!({"access_token":"x","token_type":"Wrong","expires_in":3600})).is_err());
        assert!(response_json(Stage::Profile, &vec![0u8; MAX_RESPONSE as usize + 1][..]).is_err());
    }
    #[test]
    fn stops_on_every_failed_stage_and_redacts_errors() {
        let stages = [Stage::XboxLive, Stage::Xsts, Stage::Minecraft, Stage::Entitlements, Stage::Profile];
        for (i, stage) in stages.into_iter().enumerate() {
            let mut f = fixture();
            f.responses[i] = Err(err(stage, Failure::Rejected));
            failure(&mut f, err(stage, Failure::Rejected));
            assert_eq!(f.stages.len(), i + 1);
        }
        let e = status_error(Stage::Profile, 404);
        assert_eq!(e.failure, Failure::NoProfile);
        assert_eq!(status_error(Stage::Xsts, 429).failure, Failure::Unavailable);
        assert_eq!(status_error(Stage::Minecraft, 302).failure, Failure::Rejected);
        assert!(!e.to_string().contains("fixture"));
    }
}
