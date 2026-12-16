#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
use tauri::Manager;
mod modpacks;
mod accounts;

#[tauri::command]
fn java_required(version: String) -> Option<u8> {
    if version.len() > 40 { return None; }
    nova_native::required_java(&version)
}
#[tauri::command]
fn validate_profile(json: String) -> bool {
    nova_native::profile::import(json.as_bytes()).is_ok()
}
#[tauri::command]
fn diagnose_local(log: String) -> Result<Vec<&'static str>, &'static str> {
    nova_native::diagnostics::analyze(&log)
        .map(|findings| findings.into_iter().map(|f| f.advice()).collect())
        .map_err(|_| "Registro demasiado grande")
}
#[tauri::command]
async fn java_discover(app:tauri::AppHandle) -> Result<Vec<u8>, &'static str> {
    let managed=app.path().app_local_data_dir().ok().map(|p|p.join("managed-java"));
    tauri::async_runtime::spawn_blocking(move || {
        let mut roots=nova_native::java::system_roots();
        if let Some(root)=managed {roots.insert(0,root);}
        let mut versions: Vec<u8> = nova_native::java::discover(&roots)
            .into_iter().map(|runtime| runtime.major).collect();
        versions.sort_unstable();
        versions.dedup();
        versions
    }).await.map_err(|_| "No se pudo consultar Java")
}
// Serialize installations; renderer can select a major, never paths or URLs.
static JAVA_INSTALL: std::sync::Mutex<()> = std::sync::Mutex::new(());
#[tauri::command]
async fn java_install(app:tauri::AppHandle,major:u8)->Result<u8,&'static str> {
    if !matches!(major,8|16|17|21|25) {return Err("Versión Java no admitida");}
    let root=app.path().app_local_data_dir().map_err(|_|"Directorio local no disponible")?.join("managed-java");
    tauri::async_runtime::spawn_blocking(move || {
        let _guard=JAVA_INSTALL.try_lock().map_err(|_|"Hay una instalación en curso")?;
        std::fs::create_dir_all(&root).map_err(|_|"No se pudo preparar el directorio")?;
        if !std::fs::symlink_metadata(&root).map_err(|_|"Directorio inválido")?.is_dir() {
            return Err("Directorio inválido");
        }
        let releases=nova_native::adoptium::latest(major).map_err(|_|"No se pudo consultar el proveedor de Java")?;
        let release=releases.first().ok_or("No hay un paquete compatible disponible")?;
        nova_native::adoptium::install(release,&root).map(|r|r.major).map_err(|e| {
            if e.kind()==std::io::ErrorKind::AlreadyExists {"El paquete ya existe; comprueba Java instalado"} else {"No se pudo verificar o instalar el paquete"}
        })
    }).await.map_err(|_|"Instalación interrumpida")?
}
// Coarse hardware information only; no hostnames, paths or identifiers.
#[tauri::command]
fn system_info() -> Vec<String> {
    let threads = std::thread::available_parallelism().map(|n| n.get().to_string()).unwrap_or_else(|_| "desconocido".into());
    vec![format!("Sistema: {}", std::env::consts::OS), format!("Arquitectura: {}", std::env::consts::ARCH), format!("Paralelismo disponible: {threads}")]
}
#[tauri::command]
fn smoke_enabled() -> bool { std::env::args().any(|a| a == "--smoke") }
#[tauri::command]
fn smoke_result(window: tauri::WebviewWindow, passed: bool) {
    if window.label() == "main" && std::env::args().any(|a| a == "--smoke") {
        println!("NOVA_DESKTOP_SMOKE {}", if passed { "PASS" } else { "FAIL" });
        window.app_handle().exit(if passed { 0 } else { 1 });
    }
}
// Read-only engine readiness; no executable or local path crosses IPC.
#[tauri::command]
fn engine_status(engine: String, version: String, loader: String) -> Result<Vec<String>, &'static str> {
    if version.len()>40 || loader.len()>32 {return Err("Selección inválida");}
    match engine.as_str() {
        "java" => {
            if !matches!(loader.as_str(),"vanilla"|"fabric"|"forge"|"quilt"|"neoforge"){return Err("Loader no admitido");}
            let major=nova_native::required_java(&version).ok_or("Versión no admitida")?;
            let runtime_policy = if major == 8 && loader == "forge" {
                "Forge antiguo: la política local exige Java 8 exacto"
            } else {
                "Requisito de runtime estimado; no verifica disponibilidad del loader"
            };
            Ok(vec![format!("Java {major} requerido"),runtime_policy.into(),"El arranque autenticado continúa en Electron".into()])
        },
        "horizon" => {
            if version!=nova_native::horizon::GAME||loader!="vanilla"{return Err("Horizon experimental requiere Minecraft 26.3 vanilla");}
            let asset=nova_native::horizon::asset_for(std::env::consts::OS,std::env::consts::ARCH).ok_or("Plataforma Horizon no admitida")?;
            Ok(vec![format!("Horizon {} — {} bytes",nova_native::horizon::TAG,asset.size),
                "Experimental: preparación de recursos y partida aún no habilitadas".into()])
        },
        _ => Err("Motor no admitido"),
    }
}

#[cfg(test)]
mod engine_tests {
    use super::engine_status;
    #[test]
    fn java_runtime_policy() {
        for (version, major) in [("1.8.9",8),("1.17.1",16),("1.20.4",17),("1.21.11",21),("26.3",25)] {
            let result = engine_status("java".into(),version.into(),"vanilla".into()).unwrap();
            assert_eq!(result[0], format!("Java {major} requerido"));
        }
        assert!(engine_status("java".into(),"1.8.9".into(),"forge".into()).unwrap()[1].contains("Java 8 exacto"));
        assert!(engine_status("java".into(),"invalid".into(),"vanilla".into()).is_err());
        assert!(engine_status("java".into(),"1.21.11".into(),"invalid".into()).is_err());
    }
    #[test]
    fn rejects_unsupported_engine_combinations() {
        assert!(engine_status("horizon".into(),"1.8.9".into(),"vanilla".into()).is_err());
        assert!(engine_status("horizon".into(),"26.3".into(),"fabric".into()).is_err());
        assert!(engine_status("unknown".into(),"26.3".into(),"vanilla".into()).is_err());
        assert!(engine_status("java".into(),"1".repeat(41),"vanilla".into()).is_err());
    }
}

static SERVER_QUERY: std::sync::Mutex<()> = std::sync::Mutex::new(());
#[tauri::command]
async fn server_status(address: String) -> Result<Vec<String>, &'static str> {
    if address.len()>260 {return Err("Dirección inválida");}
    tauri::async_runtime::spawn_blocking(move || {
        let _guard=SERVER_QUERY.try_lock().map_err(|_|"Ya hay una consulta en curso")?;
        nova_native::server_status::query(&address).map_err(|_|"Sin respuesta válida o dirección no admitida")
    }).await.map_err(|_|"Consulta interrumpida")?
}
#[tauri::command]
fn event_snapshot(section: String) -> Result<Vec<Vec<String>>, &'static str> {
    use nova_native::events;
    let result = match section.as_str() {
        "current" => events::current().map(|row| vec![row]),
        "last_remote" => events::last_remote().map(|row| row.into_iter().collect()),
        "history" => events::history(),
        "team" => events::team(),
        "news" => events::news(),
        _ => return Err("Sección de eventos inválida"),
    };
    result.map_err(|_| "Datos locales no disponibles o firma inválida")
}
#[tauri::command]
fn event_preload_bundle() -> Result<Vec<Vec<String>>, &'static str> {
    nova_native::events::current_bundle().map_err(|_| "Datos de precarga no disponibles o firma inválida")
}
#[tauri::command]
async fn event_refresh() -> Result<Vec<String>, &'static str> {
    tauri::async_runtime::spawn_blocking(|| {
        nova_native::events::refresh_current().map_err(|_| "Actualización no disponible o firma inválida; se conserva la copia anterior")
    }).await.map_err(|_| "Actualización interrumpida")?
}
#[tauri::command]
fn config_snapshot() -> Result<Vec<Vec<String>>, &'static str> {
    nova_native::remote_config::snapshot().map_err(|_| "Configuración no disponible o firma inválida")
}
#[tauri::command]
async fn config_refresh() -> Result<Vec<Vec<String>>, &'static str> {
    tauri::async_runtime::spawn_blocking(|| {
        nova_native::remote_config::refresh().map_err(|_| "No se pudo verificar la actualización")
    }).await.map_err(|_| "Actualización interrumpida")?
}
// Host administration is opt-in, local only, with no user-supplied URL or token over IPC.
static HOST_CALL: std::sync::Mutex<()> = std::sync::Mutex::new(());
#[tauri::command]
async fn host_snapshot() -> Result<Vec<String>, &'static str> {
    tauri::async_runtime::spawn_blocking(|| {
        let _guard=HOST_CALL.try_lock().map_err(|_|"Otra operación local en curso")?;
        nova_native::host_client::HostClient::from_env()?.snapshot()
    }).await.map_err(|_|"Consulta interrumpida")?
}
#[tauri::command]
async fn host_action(action: String, instance: String, confirmed: bool) -> Result<Vec<String>, &'static str> {
    if !confirmed { return Err("Confirma la operación local"); }
    let action=nova_native::host_client::Action::parse(&action)?;
    if instance.len()>48 { return Err("Instancia inválida"); }
    tauri::async_runtime::spawn_blocking(move || {
        let _guard=HOST_CALL.try_lock().map_err(|_|"Otra operación local en curso")?;
        nova_native::host_client::HostClient::from_env()?.operate(action,&instance)
    }).await.map_err(|_|"Operación interrumpida; comprueba el panel")?
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![accounts::account_snapshot, accounts::account_action, host_snapshot, host_action, config_snapshot, config_refresh, event_refresh, event_preload_bundle, event_snapshot, server_status, system_info, engine_status, java_required, validate_profile, diagnose_local, java_discover, java_install, smoke_enabled, smoke_result, modpacks::mod_search, modpacks::modpack_plan, modpacks::modpack_install])
        .run(tauri::generate_context!())
        .expect("cannot start Nova Desktop Preview");
}
