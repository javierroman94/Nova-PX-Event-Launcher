//! Preview of single-project mod collections and required dependencies.
use nova_native::{mods::Requirement, providers::{self, Version}};
use std::{sync::Mutex, time::{Duration, Instant}};
use tauri::Manager;

struct Plan {
    catalog: Vec<Version>,
    selection: Vec<usize>,
    created: Instant,
}
static PLAN: Mutex<Option<Plan>> = Mutex::new(None);
static BUSY: Mutex<()> = Mutex::new(());

fn valid_input(project: &str, minecraft: &str, loader: &str) -> bool {
    !project.is_empty() && project.len() <= 128 && project != "." && project != ".."
        && project.bytes().all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b'.'))
        && minecraft.len() <= 40 && nova_native::required_java(minecraft).is_some()
        && matches!(loader, "fabric" | "forge" | "quilt" | "neoforge")
}
fn valid_name(name: &str) -> bool {
    !name.is_empty() && name.len() <= 64 && nova_native::artifact::safe_filename(name)
        && name.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || matches!(b,b'-'|b'_'))
}

static SEARCH_BUSY: Mutex<()> = Mutex::new(());
#[tauri::command]
pub async fn mod_search(query: String, minecraft: String, loader: String) -> Result<Vec<Vec<String>>, &'static str> {
    if !valid_input("search", &minecraft, &loader) || query.trim().is_empty() || query.len()>120 || query.chars().any(char::is_control) {
        return Err("Consulta o filtros inválidos");
    }
    tauri::async_runtime::spawn_blocking(move || {
        let _busy=SEARCH_BUSY.try_lock().map_err(|_| "Ya hay una búsqueda en curso")?;
        providers::search_mods(&query,&minecraft,&loader).map_err(|_| "No se pudo consultar Modrinth")
    }).await.map_err(|_| "Búsqueda interrumpida")?
}

#[tauri::command]
pub async fn modpack_plan(project: String, minecraft: String, loader: String) -> Result<Vec<Vec<String>>, &'static str> {
    tauri::async_runtime::spawn_blocking(move || {
        let _busy = BUSY.try_lock().map_err(|_| "Hay una operación de mods en curso")?;
        *PLAN.lock().map_err(|_| "Plan no disponible")? = None;
        if !valid_input(&project, &minecraft, &loader) { return Err("Proyecto, versión o loader inválido"); }
        let catalog = providers::dependency_catalog(&project, &minecraft, &loader)
            .map_err(|_| "No se pudo obtener un catálogo compatible de Modrinth")?;
        let root = catalog.first().ok_or("No hay versiones compatibles")?.project_id.clone();
        let selection = providers::resolve_catalog(&catalog, &[Requirement{id:root, versions:vec![]}], &minecraft, &loader)
            .map_err(|_| "Dependencias incompatibles o no resolubles")?;
        let mut rows = Vec::new();
        let mut names = std::collections::BTreeSet::new();
        let mut total = 0u64;
        for &index in &selection {
            let version = &catalog[index];
            let file = providers::primary_jar(version).ok_or("Archivo principal inválido")?;
            if !names.insert(file.filename.to_ascii_lowercase()) { return Err("Nombres de archivo duplicados"); }
            total = total.checked_add(file.size).ok_or("Tamaño inválido")?;
            rows.push(vec![version.project_id.clone(),version.id.clone(),file.filename.clone(),file.size.to_string(),file.hashes.sha512.clone()]);
        }
        if rows.is_empty() || rows.len()>128 || total>2*1024*1024*1024 { return Err("Plan fuera de los límites"); }
        *PLAN.lock().map_err(|_| "Plan no disponible")? = Some(Plan{catalog,selection,created:Instant::now()});
        Ok(rows)
    }).await.map_err(|_| "Consulta interrumpida")?
}

#[tauri::command]
pub async fn modpack_install(app: tauri::AppHandle, name: String, approved: bool, expected: Vec<Vec<String>>) -> Result<usize, &'static str> {
    if !approved || !valid_name(&name) || expected.len()>128 { return Err("Aprobación o nombre inválido"); }
    let base = app.path().app_local_data_dir().map_err(|_| "Directorio local no disponible")?;
    tauri::async_runtime::spawn_blocking(move || {
        let _busy = BUSY.try_lock().map_err(|_| "Hay una operación de mods en curso")?;
        let plan = PLAN.lock().map_err(|_| "Plan no disponible")?.take().ok_or("Consulta un plan primero")?;
        if plan.created.elapsed()>Duration::from_secs(600) { return Err("Plan caducado; consulta de nuevo"); }
        let rows: Vec<Vec<String>> = plan.selection.iter().map(|&i| {
            let v=&plan.catalog[i];
            let f=providers::primary_jar(v).expect("validated plan");
            vec![v.project_id.clone(),v.id.clone(),f.filename.clone(),f.size.to_string(),f.hashes.sha512.clone()]
        }).collect();
        if expected != rows { return Err("El plan aprobado no coincide"); }
        std::fs::create_dir_all(&base).map_err(|_| "No se pudo preparar el directorio")?;
        let root=base.join("modpacks-java");
        match std::fs::create_dir(&root) {
            Ok(()) => (),
            Err(e) if e.kind()==std::io::ErrorKind::AlreadyExists => (),
            Err(_) => return Err("No se pudo preparar el directorio de mods"),
        }
        if !std::fs::symlink_metadata(&root).map_err(|_| "Directorio inválido")?.is_dir() ||
            root.canonicalize().map_err(|_| "Directorio inválido")?.parent()!=Some(base.canonicalize().map_err(|_| "Directorio inválido")?.as_path()) {
            return Err("Directorio de mods inválido");
        }
        providers::install_selection(&plan.catalog,&plan.selection,&root,&name)
            .map_err(|_| "Instalación rechazada, archivo inválido o perfil existente")?;
        Ok(plan.selection.len())
    }).await.map_err(|_| "Instalación interrumpida")?
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn rejects_untrusted_inputs() {
        assert!(valid_input("sodium","1.21.11","fabric"));
        assert!(!valid_input("../escape","1.21.11","fabric"));
        assert!(!valid_input("sodium","26.3","vanilla"));
        assert!(!valid_input("sodium","unknown","forge"));
        assert!(valid_name("nova-pvp"));
        for name in ["../escape","CON","a/b","", "A"] { assert!(!valid_name(name)); }
    }
}
