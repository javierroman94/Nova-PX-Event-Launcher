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
fn smoke_result(window: tauri::WebviewWindow, passed: bool) {
    if window.label() == "main" && std::env::args().any(|a| a == "--smoke") {
        println!("NOVA_DESKTOP_SMOKE {}", if passed { "PASS" } else { "FAIL" });
        window.app_handle().exit(if passed { 0 } else { 1 });
    }
}
fn main() {
    let smoke = std::env::args().any(|a| a == "--smoke");
    tauri::Builder::default()
        .setup(move |app| {
            if smoke {
                let window = app.get_webview_window("main").ok_or("missing main window")?;
                window.eval("window.__NOVA_SMOKE = true")?;
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![java_required, validate_profile, smoke_result])
        .run(tauri::generate_context!())
        .expect("cannot start Nova Desktop Preview");
}
