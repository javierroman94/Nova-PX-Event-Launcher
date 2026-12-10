# Nova Native — prototipo MIT

Núcleo experimental propio, sin código de CubicLauncher ni dependencias externas. No reemplaza Electron ni se distribuye con el Launcher actual.

```sh
cargo test --manifest-path native/Cargo.toml --offline
cargo run --manifest-path native/Cargo.toml -- java 1.21.11
```

La biblioteca contiene reglas iniciales de Java para versiones numéricas conocidas y clasificación básica de errores. No descarga Java, no instala mods, no ejecuta Minecraft ni procesa credenciales. Las reglas actuales del Launcher siguen siendo autoritativas; faltan pruebas de paridad, especialmente Forge y versiones no numéricas.

## Validación de artefactos

El módulo `artifact` valida nombres de archivo portables, formato de digest SHA-256 y tamaño de flujos de lectura con un límite explícito. No calcula el digest, no descarga ni instala archivos. Las pruebas cubren rutas peligrosas, nombres reservados de Windows, formatos de digest inválidos y exceso de tamaño. Estas comprobaciones son preparatorias; no sustituyen la verificación criptográfica ni los controles de extracción y escritura atómica.

## Ruta de migración

1. Medir arranque, memoria RSS, tamaño instalado y tiempos de descarga de Electron con datos reproducibles en el mismo equipo.
2. Validar este núcleo en Windows, Linux y macOS; comparar reglas Java y diagnóstico con la implementación existente.
3. Implementar descarga HTTPS con límite, reanudación segura, digest obligatorio y escritura atómica; probar con servidor local y archivos de ensayo.
4. Añadir proveedores Java con manifiestos verificables y resolución de dependencias de mods; no sustituir el flujo existente sin paridad.
5. Crear prototipo Tauri separado y evaluar permisos, IPC, actualización firmada, OAuth Microsoft y almacenamiento seguro. Nunca exponer secretos a la interfaz.
6. Migrar eventos, amigos, perfiles, capas, Pexy y Nova Core gradualmente. Mantener Electron como alternativa hasta validar Windows y otras plataformas.

No hay resultados de rendimiento todavía. No se promete menor RAM, tamaño o más FPS sin medición. No publicar versiones ni fusionar automáticamente.
