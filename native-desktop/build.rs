use std::{fs, path::PathBuf};
fn main() {
    let root = PathBuf::from(std::env::var_os("CARGO_MANIFEST_DIR").expect("manifest directory"));
    let source = root.join("../docs/assets/images/favicon-64.png");
    println!("cargo:rerun-if-changed={}", source.display());
    let png = fs::read(&source).expect("Nova favicon missing");
    assert!(png.len() >= 33 && &png[..8] == b"\x89PNG\r\n\x1a\n", "invalid PNG");
    let width = u32::from_be_bytes(png[16..20].try_into().unwrap());
    let height = u32::from_be_bytes(png[20..24].try_into().unwrap());
    assert!((1..=256).contains(&width) && (1..=256).contains(&height), "invalid icon dimensions");
    // Embed the existing PNG in a standard single-image Windows ICO container.
    let mut ico = vec![0,0,1,0,1,0,width as u8,height as u8,0,0,1,0,32,0];
    ico.extend_from_slice(&(png.len() as u32).to_le_bytes());
    ico.extend_from_slice(&22u32.to_le_bytes());
    ico.extend_from_slice(&png);
    let dir = root.join("icons");
    fs::create_dir_all(&dir).expect("icon directory");
    for (name, data) in [("icon.png", png), ("icon.ico", ico)] {
        let path = dir.join(name);
        if fs::read(&path).ok().as_deref() != Some(data.as_slice()) {
            fs::write(path, data).expect("write icon");
        }
    }
    // Reuse the canonical project logo byte-for-byte; never redraw the brand.
    let logo_source = root.join("../docs/assets/images/logo-np.png");
    println!("cargo:rerun-if-changed={}", logo_source.display());
    let logo = fs::read(&logo_source).expect("Original Nova PX logo missing");
    assert!(logo.len() >= 33 && &logo[..8] == b"\x89PNG\r\n\x1a\n", "invalid Nova logo");
    let logo_target = root.join("ui/logo-np.png");
    if fs::read(&logo_target).ok().as_deref() != Some(logo.as_slice()) {
        fs::write(&logo_target, &logo).expect("copy original Nova logo");
    }
    tauri_build::build()
}
