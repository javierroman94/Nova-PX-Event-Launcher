# Nova Native — prototipo MIT

Núcleo experimental propio, sin código de CubicLauncher; usa bibliotecas Rust externas para TLS, SHA-256 y archivos temporales. No reemplaza Electron ni se distribuye con el Launcher actual.

```sh
cargo test --locked --manifest-path native/Cargo.toml
cargo run --locked --manifest-path native/Cargo.toml -- java 1.21.11
```

La biblioteca contiene reglas iniciales de Java para versiones numéricas conocidas y clasificación básica de errores. No descarga Java, no instala mods, no ejecuta Minecraft ni procesa credenciales. Las reglas actuales del Launcher siguen siendo autoritativas; faltan pruebas de paridad, especialmente Forge y versiones no numéricas.

## Validación de artefactos

El módulo `artifact` valida nombres de archivo portables, formato de digest SHA-256 y tamaño de flujos de lectura con un límite explícito. No calcula el digest, no descarga ni instala archivos. Las pruebas cubren rutas peligrosas, nombres reservados de Windows, formatos de digest inválidos y exceso de tamaño. Estas comprobaciones son preparatorias; no sustituyen la verificación criptográfica ni los controles de extracción y escritura atómica.

## Descargas e instalación verificada

`install::install_verified` calcula SHA-256 mientras escribe en un archivo temporal, aplica un límite de tamaño, sincroniza y publica sin sobrescribir destinos existentes. El directorio debe estar controlado por el usuario de la aplicación.

`download::download` añade HTTPS con TLS, orígenes explícitamente autorizados, sin credenciales, proxies ambientales ni redirecciones, tiempos límite y respuesta HTTP 200 obligatoria. El digest debe proceder de un manifiesto confiable independiente. La lista de dominios no debe venir de datos no confiables. Incluye descarga por lotes de hasta ocho trabajos y hasta dos reintentos por error transitorio de conexión. No implementa reanudación parcial ni integración con Electron. No admite URLs de GitHub Releases que requieran redirecciones. Faltan pruebas reales de transporte TLS antes de distribuir. Ambos proyectos Rust tienen Cargo.lock versionado y CI con --locked.

## Módulos adicionales

- `batch`: concurrencia acotada y reintentos de errores transitorios.
- `cache`: almacenamiento por SHA-256 y comprobación al consultar. El consumidor debe volver a verificar durante la instalación; no confiar en rutas modificables por terceros.
- `java`: selección de versión compatible a partir de runtimes conocidos, con la regla especial de Forge antiguo; no descubre ni instala ejecutables.
- `mods`: detección de duplicados, dependencias ausentes y conflictos por ID exacto; no resuelve rangos de versiones ni inspecciona archivos JAR.

## Perfiles compartibles y rendimiento

El módulo `profile` importa y exporta metadatos JSON con esquema 1, nombre, versión Minecraft, loader y lista de mods con SHA-256. Rechaza campos desconocidos, nombres de archivos inseguros, duplicados, más de 512 mods y documentos de más de 256 KiB. No contiene tokens, rutas locales, argumentos JVM ni URLs; no instala automáticamente archivos ni sincroniza mundos. Es un formato experimental propio, no compatible con OneLauncher.

El módulo `benchmark` mide duraciones de operaciones internas con muestras ordenadas. No mide RAM, arranque de escritorio ni FPS de Minecraft. Para comparar Electron y un futuro prototipo nativo, utilizar el mismo equipo, perfiles, Java y condiciones, separar caché fría y caliente y registrar al menos 10 ejecuciones.

## Referencias de arquitectura

- [CubicLauncher](https://github.com/CubicLauncherDevs/CubicLauncher): referencia de separación entre interfaz y núcleo nativo.
- [OneLauncher / OneClient](https://github.com/Polyfrost/OneLauncher): referencia de perfiles portables, organización modular y distribución multiplataforma firmada.

Ambos son referencias externas; no se incorpora su código GPL. Mantener MIT. No confundir el empaquetador cargo-packager de OneLauncher con una prueba de que use Tauri como interfaz actual. La elección de Tauri para Nova sigue pendiente de un prototipo comparativo.

## Ruta de migración

1. Medir arranque, memoria RSS, tamaño instalado y tiempos de descarga de Electron con datos reproducibles en el mismo equipo.
2. Validar este núcleo en Windows, Linux y macOS; comparar reglas Java y diagnóstico con la implementación existente.
3. Implementar descarga HTTPS con límite, reanudación segura, digest obligatorio y escritura atómica; probar con servidor local y archivos de ensayo.
4. Añadir proveedores Java con manifiestos verificables y resolución de dependencias de mods; no sustituir el flujo existente sin paridad.
5. Crear prototipo Tauri separado y evaluar permisos, IPC, actualización firmada, OAuth Microsoft y almacenamiento seguro. Nunca exponer secretos a la interfaz.
6. Migrar eventos, amigos, perfiles, capas, Pexy y Nova Core gradualmente. Mantener Electron como alternativa hasta validar Windows y otras plataformas.

No hay resultados de rendimiento todavía. No se promete menor RAM, tamaño o más FPS sin medición. No publicar versiones ni fusionar automáticamente.

## Nova Desktop Preview

El proyecto separado `native-desktop/` contiene una ventana Tauri 2 con frontend local y dos comandos explícitos: consultar Java y validar perfiles JSON. No incluye plugins, cuentas, lanzamiento de Minecraft ni permisos de archivos. La configuración restringe contenido remoto y no genera instaladores todavía. Compilar con `cargo check --locked --manifest-path native-desktop/Cargo.toml` o ejecutar con `cargo run --locked --manifest-path native-desktop/Cargo.toml` después de instalar los requisitos de Tauri de cada sistema. La comprobación inicial cargo check pasó en las tres plataformas. La compilación completa y la prueba gráfica IPC de Linux añadidas posteriormente requieren resultados del CI. No sustituye Electron.

## Licencias y validación de distribución

Consultar [inventario Rust](LICENSE-INVENTORY.md). Antes de publicar, generar avisos y textos de licencia para los componentes realmente distribuidos, revisar MPL y dependencias nativas de cada plataforma y ejecutar una auditoría de vulnerabilidades Rust. La prueba gráfica `--smoke` solo se usa en modo explícito y verifica respuestas IPC; no prueba lanzamiento de Minecraft. No publicar instaladores sin revisión y autorización.

## Fase 2: reparación

`repair::inspect` comprueba tamaño y SHA-256, distingue archivos ausentes, válidos o corruptos y rechaza enlaces simbólicos. `repair::repair` conserva el archivo válido y verifica el reemplazo temporal antes de publicar. `cache::ensure` reutiliza esta operación para la caché. El llamador debe controlar el directorio y serializar operaciones sobre el mismo destino; no es seguro contra escrituras concurrentes externas. No se integra todavía con la interfaz ni descarga por sí solo. Pruebas nuevas pendientes de CI.
