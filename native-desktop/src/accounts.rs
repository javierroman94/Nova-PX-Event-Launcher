//! Native desktop account view. Authentication and vault restoration remain
//! blocked until application approval and platform validation are complete.
use nova_native::account_session::{AccountSession, AccountSnapshot};
use std::sync::{Mutex, OnceLock};

static ACCOUNT: OnceLock<Mutex<AccountSession>> = OnceLock::new();
fn session() -> &'static Mutex<AccountSession> {
    ACCOUNT.get_or_init(|| Mutex::new(AccountSession::new()))
}
const BLOCKED: &str = "El acceso Microsoft nativo permanece deshabilitado";
const BUSY: &str = "Otra operación de cuenta está en curso";
const LOGOUT_FAILED: &str = "La sesión local se cerró, pero no se pudo confirmar el borrado de la credencial";
/// IPC schema 1: state, profile name/ID, remaining seconds, remembered, login policy.
/// No access/refresh tokens, paths, account emails or error bodies leave native code.
fn project(snapshot: Option<AccountSnapshot>) -> Vec<String> {
    match snapshot {
        None => vec!["1".into(),"guest".into(),String::new(),String::new(),"0".into(),"false".into(),"blocked".into()],
        Some(s) => vec!["1".into(),(if s.expired{"expired"}else{"active"}).into(),
            s.player_name,s.profile_id,s.expires_in_seconds.to_string(),s.remembered.to_string(),"blocked".into()],
    }
}
fn action(session:&mut AccountSession, action:&str, confirmed:bool)->Result<Vec<String>,&'static str>{
    // No authentication endpoint, client ID, browser launch, token import or
    // keychain restore is callable from the renderer in this preview.
    match action {
        "login" | "restore" => Err(BLOCKED),
        "logout" if !confirmed => Err("Confirma el cierre de sesión local"),
        "logout" => {
            session.sign_out().map_err(|_|LOGOUT_FAILED)?;
            Ok(project(session.snapshot()))
        }
        _ => Err("Acción de cuenta no admitida"),
    }
}
#[tauri::command]
pub fn account_snapshot()->Result<Vec<String>,&'static str>{
    let guard=session().try_lock().map_err(|_|BUSY)?;
    Ok(project(guard.snapshot()))
}
#[tauri::command]
pub async fn account_action(request:String,confirmed:bool)->Result<Vec<String>,&'static str>{
    if request.len()>16{return Err("Acción de cuenta no admitida");}
    // Block before any native or OS operation, regardless of renderer state.
    if matches!(request.as_str(),"login"|"restore"){return Err(BLOCKED);}
    if request!="logout"||!confirmed{return Err(if request=="logout"{"Confirma el cierre de sesión local"}else{"Acción de cuenta no admitida"});}
    tauri::async_runtime::spawn_blocking(move||{
        let mut guard=session().try_lock().map_err(|_|BUSY)?;
        action(&mut guard,&request,confirmed)
    }).await.map_err(|_|"Operación de cuenta interrumpida")?
}

#[cfg(test)]
mod tests{
    use super::*;
    #[test]fn guest_projection_is_fixed_and_redacted(){
        assert_eq!(project(None),["1","guest","","","0","false","blocked"]);
    }
    #[test]fn profile_projection_preserves_safe_fields_and_policy(){
        let snapshot=AccountSnapshot{profile_id:"0123456789abcdef0123456789abcdef".into(),
            player_name:"Nova_Test".into(),expires_in_seconds:120,expired:false,can_renew:true,remembered:true};
        assert_eq!(project(Some(snapshot.clone())),["1","active","Nova_Test","0123456789abcdef0123456789abcdef","120","true","blocked"]);
        let expired=AccountSnapshot{expired:true,expires_in_seconds:0,..snapshot};
        assert_eq!(project(Some(expired))[1],"expired");
    }
    #[test]fn guest_actions_fail_closed_without_network_or_vault(){
        let mut s=AccountSession::new();
        for request in ["login","restore"]{
            assert_eq!(action(&mut s,request,true),Err(BLOCKED));
        }
        assert!(action(&mut s,"logout",false).is_err());
        assert!(action(&mut s,"forget",true).is_err());
        assert_eq!(action(&mut s,"logout",true).unwrap(),project(None));
    }
}
