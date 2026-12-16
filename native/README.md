# Nova Native — prototipo MIT

Núcleo experimental propio de NOVA PX. No reemplaza Electron ni se distribuye con el Launcher estable. No incorpora código GPL de CubicLauncher o OneLauncher.

## Compilar y probar

```sh
cargo test --locked --manifest-path native/Cargo.toml
cargo run --locked --manifest-path native/Cargo.toml -- java 1.21.11
cargo run --release --locked --manifest-path native/Cargo.toml -- benchmark
cargo run --release --locked --manifest-path native/Cargo.toml -- smoke-temurin 21
cargo run --release --locked --manifest-path native/Cargo.toml -- smoke-modrinth
```

Los comandos smoke descargan paquetes reales en directorios temporales. No ejecutan Minecraft ni mods. Los dos proyectos Rust tienen Cargo.lock versionado.

## Autenticación nativa experimental

- `oauth_pkce`: autorización Microsoft de cliente público, estado/PKCE, callback loopback y canje del código en memoria.
- `minecraft_auth`: canje Xbox Live y XSTS con verificación de correspondencia del user hash; token de Minecraft Services; comprobación en línea de entitlement Java y del perfil UUID/nombre. HTTPS con destinos fijos, sin proxy ni redirecciones, límites de respuesta y errores por etapa sin datos sensibles.
- `account_session`: una cuenta nativa con perfil público, renovación OAuth con el mismo client_id, validación completa de identidad/licencia tras renovar y cierre de sesión local. `remember` y `restore` requieren consentimiento explícito; guardan únicamente el grant de renovación asociado al client_id y UUID de Minecraft. La rotación elimina el grant anterior antes del intercambio; un fallo de identidad/licencia no conserva la sesión anterior. El cierre local de una sesión recordada elimina su grant; `forget_saved_account` permite eliminar un grant incluso sin sesión activa. No se revoca la sesión Microsoft ni se desconecta el navegador.
- `credential_vault`: Credential Manager genérico local de Windows, Keychain Services en macOS y Secret Service mediante `/usr/bin/secret-tool` en Linux (requiere instalación y sesión gráfica con keyring disponible). No hay respaldo en archivos ni secretos por argv, IPC o logs. Límite portable de 2560 bytes por registro; una credencial mayor solo puede permanecer en memoria. Linux no distingue todos los fallos del keyring de una entrada ausente y falla cerrado. La protección es la del usuario/sistema operativo, no un sandbox contra otros procesos del mismo usuario. El centro de cuentas Tauri puede consultar el estado de sesión nativo y cerrar una sesión local con confirmación. Inicio de sesión, restauración, persistencia desde la interfaz y renovación automática en segundo plano permanecen bloqueados; no se han efectuado pruebas reales de los almacenes. No habilitar hasta validar acceso Mojang, compilación, persistencia, rotación y eliminación en los tres sistemas.
- Las pruebas usan transporte simulado y no contactan cuentas reales. Ejecutar `cargo test --locked --manifest-path native/Cargo.toml --lib minecraft_auth`, `cargo test --locked --manifest-path native/Cargo.toml --lib account_session`, `cargo test --locked --manifest-path native/Cargo.toml --lib credential_vault` y `cargo test --locked --manifest-path native/Cargo.toml --lib oauth_pkce`. La aprobación de Mojang para la aplicación propia, el registro Microsoft, las pruebas de inicio de sesión autorizado, cancelación, almacenamiento seguro del sistema operativo y renovación automática desde la interfaz son requisitos pendientes antes de habilitar la interfaz.

El IPC de cuentas utiliza un snapshot de esquema 1 con estado invitado/activo/caducado, nombre/UUID, vigencia, estado recordado y política de acceso bloqueado. No expone tokens ni acepta identificadores de aplicación, rutas, contraseñas o destinos. Las acciones login/restore fallan en Rust incluso si se invocan directamente; logout requiere confirmación. El smoke gráfico y `node native-desktop/tests/account-center.cjs` comprueban el flujo invitado y la política de bloqueo sin red.

Referencias técnicas: [Microsoft Xbox sign-in](https://learn.microsoft.com/en-us/gaming/gdk/docs/services/fundamentals/s2s-auth-calls/service-authentication/live-website-authentication), [Minecraft authentication](https://minecraft.wiki/w/Microsoft_authentication), [solicitud oficial de acceso a las API Java Edition](https://help.minecraft.net/hc/en-us/articles/16254801392141-New-Java-Edition-Game-Service-API-Review-or-Application-Process).

## Eventos firmados y comprobación de precarga

El módulo `events` verifica la firma Ed25519 y el sello de datos del manifiesto. El nuevo comando de escritorio `event_preload_bundle` devuelve simultáneamente la fila pública y una comprobación de precarga obtenidas de **la misma** copia validada (incluida o remota en memoria). Se muestran versión, loader, Java estimado, número de entradas públicas y banderas de actividad, protección, bloqueo e inicio automático. Una copia firmada no demuestra que el evento esté activo en el momento de la consulta; el estado mostrado es el declarado por el manifiesto.

La revisión bloquea estados inactivos, protegidos, bloqueados, incompatibles o malformados. Incluso el estado `review` **no autoriza una instalación**. No expone URLs, hashes de mods, claves, datos protegidos ni comandos. No abre el juego ni ejecuta el inicio automático del manifiesto. El mecanismo de protección no se modifica. No hay caché persistente de la copia remota; el rechazo de rollback se mantiene dentro del proceso y frente a la copia incluida. La configuración oficial firmada conserva su flujo independiente y permanece de solo lectura.

Pruebas: `cargo test --locked --manifest-path native/Cargo.toml --lib events`, `node native-desktop/tests/event-preload.cjs` y smoke IPC. Las pruebas de UI usan respuestas simuladas; la precarga real de eventos públicos, la validación de artefactos y cualquier contenido protegido autorizado siguen pendientes.

## Descarga, caché y reparación

- `artifact`: nombres portables, SHA-256 y límites de lectura.
- `install`: verificación SHA-256, archivo temporal y publicación sin sobrescritura.
- `download`: HTTPS con orígenes explícitos, sin proxy ambiental ni redirecciones; descarga por lotes de hasta ocho trabajos.
- `download_resumable`: hasta tres intentos dentro de una llamada, Range/If-Range con ETag fuerte, comprobación Content-Range y SHA-256 final. No persiste descargas parciales entre reinicios.
- `repair` y `cache`: detección de ausencia/corrupción y sustitución verificada; el llamador controla y serializa el directorio.

Los digests deben proceder de metadatos confiables. No equivalen a firmas de código. No se garantiza seguridad contra modificaciones concurrentes por procesos externos.

## Java y archivos

`java` descubre instalaciones locales y valida metadatos de Java. La selección de versión es una heurística; falta comprobar paridad completa con Electron y lanzamiento de Minecraft.

`adoptium` consulta Eclipse Temurin (JRE, alternativa JDK) y Azul Zulu 8 para Linux x64 y macOS ARM64. Verifica SHA-256 y origen HTTPS. `archive` extrae ZIP/TAR.GZ en un directorio temporal con límites, rechaza rutas externas, colisiones y archivos especiales; materializa enlaces internos a archivos y directorios simples como copias, sin crear enlaces simbólicos. No admite todos los formatos de enlaces.

Versiones objetivo: 8, 16, 17, 21 y 25. La disponibilidad de Java 16 depende del proveedor y arquitectura; no se presume soporte actual. No instalar paquetes sin digest verificable.

## Mods

`providers` consulta Modrinth por versión Minecraft y loader, obtiene dependencias obligatorias transitivas con límites, y conecta el catálogo con `mods` para resolver versiones exactas. Opcionales y embebidas no se instalan automáticamente. Las dependencias sin ID de proyecto y conflictos específicos de versión no admitidos se rechazan. Se requiere aprobación del conjunto de mods antes de instalar. La instalación aislada verifica SHA-512 y tamaño y publica un directorio nuevo sin sobrescribir. No ejecuta JAR ni integra todavía el flujo de mods con Tauri. No interpreta todos los rangos Fabric/Forge ni inspecciona JAR.

## Perfiles, diagnóstico y escritorio

`profile` valida JSON esquema 1, sin credenciales, rutas locales ni URLs. `diagnostics` analiza registros locales con límite de 1 MiB y devuelve consejos estáticos.

`native-desktop/` es una vista Tauri 2 con frontend local, consulta y descarga Java a datos privados de la aplicación, diagnóstico y validación de perfiles. No expone rutas arbitrarias, shell, credenciales ni plugins. La prueba gráfica Linux activa el botón de instalación Java 21. Windows y macOS compilan, pero aún no tienen prueba gráfica equivalente. No genera instaladores ni lanza el juego.

## Evidencia de fase 2

- [CI del commit 55f56fa](https://github.com/javierroman94/Nova-PX-Event-Launcher/actions/runs/48541948870): 46 pruebas por plataforma, 14 instalaciones Java y resolución real de Mod Menu. Inventario actualizado con Cargo metadata --locked.

- Commit `887b1dd`: [CI nativo](https://github.com/javierroman94/Nova-PX-Event-Launcher/actions/runs/48537574936). Windows y Linux: 46 pruebas por plataforma, Java 8/17/21/25 reales, Modrinth y reparación exitosos. macOS cancelado en la primera ejecución; requiere revalidación.
- Commit `943c8ee`: Java 8/17/21/25 reales en macOS ARM64, incluido Zulu 8; Linux Java 8 falló entonces y se corrigió después.
- Pruebas de reanudación con interrupción HTTP local y resolución transitiva mediante fixtures superadas en Windows y Linux. HTTPS real de Modrinth validado; no se simula una interrupción TLS.
- SHA-256 en release: 8 MiB, 21 muestras; se registra la mediana y el rendimiento en CI. No permite afirmar mejoras de RAM, FPS o velocidad frente a Electron en hardware distinto.

## Antes de cerrar y publicar

Fase 2: validación técnica registrada en el commit 55f56fa; seis workflows exitosos. Java 8/17/21/25 en Windows x64, Linux x64 y macOS ARM64; Java 16.0.2 disponible en Windows/Linux, sin paquete compatible en el catálogo macOS ARM64. Mod Menu resolvió tres paquetes en cada plataforma. La reanudación durante una llamada se probó por HTTP local; HTTPS real se probó por separado. La distribución sigue pendiente. Consultar [inventario Rust](LICENSE-INVENTORY.md), generar avisos para distribución y revisar dependencias nativas, MPL y licencias de runtimes. La fase 3 deberá probar lanzamiento real de Minecraft y motores separados. No fusionar ni publicar automáticamente.

Referencias de arquitectura, sin incorporar código: [CubicLauncher](https://github.com/CubicLauncherDevs/CubicLauncher), [OneLauncher](https://github.com/Polyfrost/OneLauncher).

## Fase 3: motores externos

Horizon v0.2.97 permanece experimental y bloqueado para partidas. Los paquetes de cliente fijados por SHA-256 se descargan, extraen e instalan por separado. CI ejecuta `--help` del cliente y del preparador en una instalación temporal, no el juego. Según `packaging/PLAY.txt` del tag upstream, preparar recursos exige Minecraft Java Edition 26.3 legítimo, iniciado previamente mediante el launcher oficial, el server.jar correspondiente y Java 25. La CLI oficial usa `horizon-prepare --prepare --server-jar PATH --minecraft-dir PATH --root PATH`; los recursos resultantes se guardan bajo `.local/horizon-client/26.3`. No se redistribuyen esos recursos. La preparación real, verificación de propiedad, firma upstream y ejecución de una partida siguen pendientes. La prueba de proceso supervisa únicamente el hijo directo.

Referencia: https://github.com/horizon-rust/horizon/blob/v0.2.97/packaging/PLAY.txt

`horizon_resources` comprueba rutas y tamaños de entradas locales de Minecraft 26.3 y Java 25. Verifica los SHA-1 fijados del manifiesto (cinco variantes), cliente y servidor mediante ring; no acredita propiedad ni ejecuta el preparador. El selector Tauri expone información de motores por IPC de solo lectura; no habilita el juego ni acepta rutas del renderer.

CI del commit cc1f8bb: seis workflows exitosos, 58 pruebas Windows y 59 Linux/macOS, con verificación de corrupción mediante fixtures. `plan_preparation` exige consentimiento, valida los archivos y construye argumentos OS-native para la CLI oficial sin shell, con destino separado del juego. No ejecuta el preparador: falta supervisión de procesos descendientes (exportadores Java), autenticación y prueba con recursos reales. SHA-1 solo por compatibilidad upstream; no sustituye la firma del paquete.

Supervisor experimental: en Unix los probes crean un grupo de procesos propio y envían SIGKILL al grupo en timeout antes de recolectar al hijo directo. Se añaden pruebas con un descendiente y un timeout real. Windows mantiene el control del hijo directo. No es una sandbox, no garantiza detener procesos que abandonen el grupo ni limpiar descendientes después de una salida normal. Preparación completa y partidas siguen bloqueadas hasta completar la supervisión.

Windows: supervisor Job Object experimental, creación suspendida y asignación antes de reanudar, sin herencia de handles, entorno limitado y cierre que termina miembros del job. Pruebas de argumentos y timeout real. La integración necesita CI Windows y una prueba específica de descendientes antes de habilitar preparación real. Unix conserva los límites documentados.

Prueba Windows adicional: el propio ejecutable de tests crea un descendiente que intenta escribir un marcador tras el timeout. Se exige que arranque la fixture y que el marcador de supervivencia no exista tras la cancelación. La prueba aún necesita CI Windows.

CI 44b2b2b: seis workflows exitosos, Windows 64 pruebas, Linux/macOS 62 cada uno; Java 21 -version y Horizon cliente/preparador --help reales. El supervisor admite internamente argumentos OsString, un plazo máximo de cuatro horas para preparación y JAVA_HOME/PATH fijados al runtime administrado; los probes existentes siguen limitados a 60 segundos. No se habilita todavía la ejecución del preparador ni se afirma limpieza completa de descendientes Unix tras salida normal.

CI 7819e9e: seis workflows exitosos (64 pruebas Windows, 62 Linux/macOS), probes Java y Horizon reales. `horizon_resources::prepare_local` integra la ejecución nativa experimental con consentimiento explícito, entradas locales verificadas, extracción nueva del paquete fijado, Java 25 administrado y supervisor de hasta cuatro horas. Conserva el workspace únicamente tras salida exitosa y comprobación estructural del directorio de salida. No se expone en IPC/CLI y no valida propiedad ni esquema completo de recursos; prueba real con Minecraft legítimo, limpieza de descendientes Unix y lanzamiento siguen pendientes. No redistribuir el workspace ni los recursos.

CI 77970ee: seis workflows exitosos, 66 pruebas Windows y 64 Linux/macOS. Validación de recursos generados: esquema 7 de Horizon v0.2.97, hashes SHA-256 de 13 archivos declarados (4 individuales y 9 agrupados), presencia de exportaciones adicionales y directorios assets/data no vacíos. Se rechazan archivos faltantes, hashes incorrectos y enlaces en archivos comprobados. No es firma, no verifica exhaustivamente assets/data ni la semántica de JSON/NBT ni los hashes de origen; la ejecución real sigue pendiente. Referencia: https://github.com/horizon-rust/horizon/blob/v0.2.97/crates/horizon-prepare/src/lib.rs

CI ed61e71: seis workflows exitosos, 68 pruebas Windows y 67 Linux/macOS. Nuevo smoke Java: clase JVM propia de Nova, bytecode fijo, Java 21 administrado, heap y classpath explícitos, directorio/argumento con espacios y comprobación de salida 0/9. No ejecuta Minecraft ni usa credenciales. Validación pendiente en CI; Electron conserva íntegro el lanzamiento autenticado.

CI 106d26b: seis workflows exitosos; JVM real ejecutó clase propia en Windows/Linux/macOS con heap, classpath y código de salida comprobados. `mojang` introduce resolución HTTPS del índice oficial y manifiesto 1.21.11, comprobación SHA-1 del JSON y selección de bibliotecas con reglas OS/arquitectura simples. No descarga JAR, assets ni natives, no resuelve argumentos del juego ni autenticación; las reglas no soportadas se rechazan. Smoke real de metadatos pendiente de CI.

CI 9b8e4a2: seis workflows exitosos, 70 pruebas Windows y 69 Linux/macOS; metadatos reales resolvieron 75/61/71 bibliotecas respectivamente. Nueva caché separada SHA-1 de bibliotecas oficiales, tamaño exacto, descarga HTTPS sin redirecciones, reemplazo tras verificación, reutilización sin red y reparación. Límite 512 MiB por biblioteca y 2 GiB por plan. Smoke de una biblioteca real por plataforma y pruebas negativas pendientes. No descarga el JAR cliente, no extrae natives, no resuelve assets ni inicia Minecraft. Raíz privada y operaciones serializadas por el llamador.

CI 22e89ae: seis workflows exitosos, 71 pruebas por plataforma y smoke real de descarga/reutilización/reparación de una biblioteca. Nuevo flujo de descarga del cliente oficial con consentimiento explícito, URL fijada al SHA-1 declarado, verificación de tamaño e integridad y caché privada; sin IPC, CLI de cliente ni ejecución. CI prueba todas las bibliotecas seleccionadas por plataforma, vuelve a verificarlas y exige reutilización; no descarga ni redistribuye el cliente, no sube artefactos. Prueba real del cliente con usuario autorizado, autenticación, assets y ejecución pendientes.

CI bcbc7b5: seis workflows exitosos, 73 pruebas por plataforma; todas las bibliotecas oficiales seleccionadas verificadas y reutilizadas (Windows 75, Linux 61, macOS 71). Se añade validación de JAR nativos LWJGL modernos en la misma prueba de caché completa: clasificador por plataforma, SHA-1, límites ZIP, rutas, tipos de entrada, presencia de módulos principales y cabecera básica DLL/ELF/Mach-O. Los JAR conservan su lugar en el classpath; no se extraen ni cargan binarios. No valida todavía la arquitectura de cada cabecera ni demuestra funcionamiento de OpenGL/OpenAL. CI pendiente.

CI 7988abc: 5/6 workflows, 76 pruebas por plataforma; Linux OK, Windows/macOS fallaron en clasificadores adicionales GLFW tras validar FreeType. Se generaliza la aceptación de clasificadores suplementarios conocidos del mismo sistema operativo para todos los módulos LWJGL seleccionados por Mojang, con excepción específica del parche FreeType macOS. Se rechazan duplicados módulo/clasificador, se conservan SHA-1, comprobación ZIP y cabeceras básicas, y se exige presencia de los módulos principales del host. Los suplementarios no cuentan como binarios del host. Arquitectura interna y carga dinámica pendientes; CI pendiente.

CI f3ad4ca: seis workflows exitosos, 76 pruebas por plataforma y validación de todos los JAR LWJGL seleccionados. Se añade plan opaco de assets modernos con índice oficial verificado, deduplicación por SHA-1, límites de objetos/tamaño, rechazo de rutas inseguras y formatos legacy, destino objects/<prefijo>/<hash>, reutilización y reparación atómica. Descarga completa local exige consentimiento y publica el índice por digest al final. CI sólo descarga y repara un objeto pequeño en directorio temporal; no redistribuye recursos. ID oficial de índice, descarga completa real, paralelización, reintentos y lanzamiento pendientes. CI pendiente.

CI d41c5ba: seis workflows exitosos, 78 pruebas por plataforma; índice real 4593 objetos lógicos y únicos, descarga/reutilización/reparación de un objeto verificada en Windows/Linux/macOS. Nuevo procesamiento de assets por lotes con máximo ocho trabajadores, cliente HTTP compartido, espera de todos los trabajadores y propagación de errores. CI descarga ocho objetos pequeños simultáneamente, verifica reutilización de los ocho y reparación de uno, sin subir archivos. Descarga completa, reintentos, ID oficial del índice y lanzamiento pendientes. CI pendiente.

CI ed708ce: seis workflows exitosos, 79 pruebas por plataforma; ocho descargas paralelas reales, reutilización de los ocho objetos y reparación de uno, índice 4593 recursos. Nuevo reintento acotado para descargas de artefactos Mojang (máximo tres intentos; pausas 250/500 ms), timeout/conexión y HTTP 408/429/500/502/503/504. No reintenta errores de integridad, escritura, respuesta parcial o fallos durante lectura del cuerpo; no implementa todavía Retry-After, reanudación ni reintentos de metadatos. Pruebas deterministas de límites, éxito tras fallos, errores terminales y códigos HTTP; CI pendiente. ID oficial del índice y lanzamiento pendientes.

CI c6966df: seis workflows exitosos, 82 pruebas por plataforma, reintentos acotados validados. El identificador oficial moderno del índice se lee de assetIndex.id y se coteja con assets del manifiesto; sólo IDs numéricos acotados, URL oficial ligada a SHA-1 e ID, descriptor privado y plan opaco. Publicación verificada en assets/indexes/<id>.json tras completar objetos; smoke temporal prueba índice real y ocho objetos, no instalación completa. Preparación de argumentos --assetIndex, autenticación y lanzamiento pendientes. CI pendiente.

CI 3392095: seis workflows exitosos, 83 pruebas por plataforma, ID oficial 29 y 4593 recursos. Se integra prepare_vanilla para Minecraft 1.21.11 vanilla: consentimiento explícito, perfil/memoria validados, workspace temporal privado, runtime Temurin 21 verificado y sondeado, bibliotecas completas, validación nativa, cliente y assets completos con ID oficial. El workspace sólo se conserva al éxito; no hay IPC, CLI de descarga completa, autenticación ni ejecución del juego. El llamador debe comprobar derecho de uso y controlar en exclusiva los archivos. CI no descarga cliente ni todos los assets; pruebas de rechazo antes de E/S y compilación pendientes. Sin reutilización de workspace completo ni integración Electron todavía.

CI 7c9cd23: seis workflows exitosos, 84 pruebas por plataforma; preparación integral compila y rechaza perfiles no autorizados. Nuevo LaunchPreview sin credenciales ni capacidad de ejecución: RAM, classpath por separadores del host, rutas como argumentos OS, resolución, ID de assets y clase principal, flag macOS. Es un subconjunto fijo de argumentos, no interpretación completa del manifiesto. Horizon solicita JDK 25 explícito y comprueba javac. Supervisor Unix observa salida sin recolectar líder (waitid WNOWAIT), termina grupo y preserva código de salida, con prueba de descendiente tras salida normal. No es sandbox; procesos que escapan del grupo no se contienen. CI pendiente, no se habilita lanzamiento ni IPC de secretos. Integración con autenticación existente, argumentos completos, prueba local autorizada del cliente y preparación/ejecución real Horizon siguen pendientes; no cerrar fase 3 hasta validarlos.

CI c7026d2: Windows y Linux exitosos; macOS falla repetidamente en tres sondas con EPERM tras el cambio de supervisor. Se conserva WNOWAIT y la señal antes de recolectar el líder; únicamente macOS tolera EPERM después de salida confirmada y recoge el estado del hijo. No se tolera EPERM en timeout. La limpieza de descendientes en ese caso específico no está garantizada; prueba de grupo y regresión de salida normal conservadas. Hipótesis de causa pendiente de CI; no se relajan permisos ni se usa sudo.

CI 195a6b5: analizador de argumentos pasa sus dos pruebas en los tres sistemas. Windows 87/87, Linux 89/89, macOS 88/89; fallo WouldBlock en lectura del servidor HTTP de prueba de reanudación, después de aceptar conexiones desde listener no bloqueante. Se normaliza cada socket aceptado a modo bloqueante con plazos de lectura y escritura de 5 s. No se cambia transporte de producción ni se omiten pruebas. Hipótesis de herencia de modo no bloqueante pendiente de confirmación CI.

CI 7db92ca: los seis workflows de pull request finalizaron correctamente. Nova Native experimental completó todos los pasos en Windows, Ubuntu y macOS, incluido `cargo test --locked`, compilación release, ejecución de clase Java propia, instalación aislada de Horizon y comprobación de metadatos, bibliotecas e índice de recursos oficiales. Se confirma la corrección del fallo WouldBlock del socket de prueba en macOS. Evidencia: https://github.com/javierroman94/Nova-PX-Event-Launcher/actions/runs/48774988875. No acredita ejecución autenticada de Minecraft ni preparación o partida real de Horizon; la fase 3 sigue abierta.
