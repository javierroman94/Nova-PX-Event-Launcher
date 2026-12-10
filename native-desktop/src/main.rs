#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
use tauri::Manager;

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
            Ok(vec![format!("Java {major} requerido"),"El arranque autenticado continúa en Electron".into()])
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

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![engine_status, java_required, validate_profile, diagnose_local, java_discover, java_install, smoke_enabled, smoke_result])
        .run(tauri::generate_context!())
        .expect("cannot start Nova Desktop Preview");
}
