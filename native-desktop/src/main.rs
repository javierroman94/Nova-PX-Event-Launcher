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
async fn java_discover() -> Result<Vec<u8>, &'static str> {
    tauri::async_runtime::spawn_blocking(|| {
        let mut versions: Vec<u8> = nova_native::java::discover(&nova_native::java::system_roots())
            .into_iter().map(|runtime| runtime.major).collect();
        versions.sort_unstable();
        versions.dedup();
        versions
    }).await.map_err(|_| "No se pudo consultar Java")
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
fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![java_required, validate_profile, diagnose_local, java_discover, smoke_enabled, smoke_result])
        .run(tauri::generate_context!())
        .expect("cannot start Nova Desktop Preview");
}
