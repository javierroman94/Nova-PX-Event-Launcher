#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
#[tauri::command]
fn java_required(version: String) -> Option<u8> {
    if version.len() > 40 { return None; }
    nova_native::required_java(&version)
}
#[tauri::command]
fn validate_profile(json: String) -> bool {
    nova_native::profile::import(json.as_bytes()).is_ok()
}
fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![java_required, validate_profile])
        .run(tauri::generate_context!())
        .expect("cannot start Nova Desktop Preview");
}
