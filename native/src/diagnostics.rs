//! Local bounded log classification. Never returns log excerpts or credentials.
use std::{collections::BTreeSet, io};
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum Finding { JavaVersion, Memory, Dependencies, Graphics, DiskSpace, Integrity, Network, Access, Unknown }
impl Finding {
    pub fn advice(self) -> &'static str {
        match self {
            Self::JavaVersion => "Revisa la versión de Java requerida por Minecraft y el loader.",
            Self::Memory => "Revisa la memoria disponible y la asignación de RAM.",
            Self::Dependencies => "Comprueba las versiones y dependencias de los mods.",
            Self::Graphics => "Comprueba los controladores gráficos y la compatibilidad OpenGL.",
            Self::DiskSpace => "Comprueba el espacio disponible en la unidad de instalación.",
            Self::Integrity => "Comprueba las huellas de los archivos y repara los dañados.",
            Self::Network => "Revisa la conexión y la disponibilidad del servidor.",
            Self::Access => "Comprueba los permisos y si otro proceso utiliza el archivo.",
            Self::Unknown => "No se identificó una causa conocida; revisa el registro local.",
        }
    }
}
pub fn analyze(log: &str) -> io::Result<Vec<Finding>> {
    if log.len() > 1024 * 1024 { return Err(io::ErrorKind::InvalidInput.into()); }
    let text = log.to_ascii_lowercase();
    let patterns: &[(Finding, &[&str])] = &[
        (Finding::JavaVersion, &["unsupportedclassversionerror","unsupported class file major version"]),
        (Finding::Memory, &["outofmemoryerror","could not reserve enough space for object heap"]),
        (Finding::Dependencies, &["modresolutionexception","missing mandatory dependencies","incompatible mods found"]),
        (Finding::Graphics, &["glfw error 65542","failed to create opengl context"]),
        (Finding::DiskSpace, &["no space left on device","not enough space on the disk"]),
        (Finding::Integrity, &["sha-256 mismatch","checksum mismatch","zipexception"]),
        (Finding::Network, &["sockettimeoutexception","unknownhostexception","connection refused"]),
        (Finding::Access, &["accessdeniedexception","permission denied"]),
    ];
    let mut findings = BTreeSet::new();
    for (finding, needles) in patterns {
        if needles.iter().any(|needle| text.contains(needle)) { findings.insert(*finding); }
    }
    if findings.is_empty() { findings.insert(Finding::Unknown); }
    Ok(findings.into_iter().collect())
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn detects_multiple_causes_without_echoing_logs() {
        let findings = analyze("secret=example\nGLFW error 65542\nOutOfMemoryError").unwrap();
        assert_eq!(findings, vec![Finding::Memory, Finding::Graphics]);
        assert!(findings.iter().all(|f| !f.advice().contains("example")));
    }
    #[test] fn bounds_and_unknown() {
        assert_eq!(analyze("other").unwrap(),vec![Finding::Unknown]);
        assert!(analyze(&"x".repeat(1024*1024+1)).is_err());
    }
}
