<div align="center">

<img src="docs/img/banner.png" alt="Nova PX Event Launcher" width="100%" />

<h1><img src="docs/img/titulo.png" alt="Nova PX Event Launcher" width="78%" /></h1>

**El launcher de Minecraft para los eventos de la comunidad Nova PX.**<br />
Instálalo una vez y juega: eventos, modpacks, Nova Client, skins, capas y amigos en un solo lugar.

[![Última versión](https://img.shields.io/github/v/release/javierroman94/Nova-PX-Event-Launcher?style=for-the-badge&color=f2b84b&labelColor=0e1220&label=versi%C3%B3n)](https://github.com/javierroman94/Nova-PX-Event-Launcher/releases/latest)
[![Descargas](https://img.shields.io/github/downloads/javierroman94/Nova-PX-Event-Launcher/total?style=for-the-badge&color=9d6bff&labelColor=0e1220&label=descargas)](https://github.com/javierroman94/Nova-PX-Event-Launcher/releases)
[![Compilación](https://img.shields.io/github/actions/workflow/status/javierroman94/Nova-PX-Event-Launcher/release.yml?style=for-the-badge&labelColor=0e1220&label=build)](https://github.com/javierroman94/Nova-PX-Event-Launcher/actions)
[![Licencia MIT](https://img.shields.io/badge/licencia-MIT-5fd38d?style=for-the-badge&labelColor=0e1220)](LICENSE)
![Electron](https://img.shields.io/badge/Electron-45-4cc9f0?style=for-the-badge&labelColor=0e1220&logo=electron&logoColor=white)

### [🪟 Obtener en Microsoft Store](https://apps.microsoft.com/detail/9mvjl4gf5wj8) · [⬇️ Descargar para Windows, Mac y Linux](https://github.com/javierroman94/Nova-PX-Event-Launcher/releases/latest)

[🌐 Web](https://novapx.pages.dev) · [📖 Guía completa](docs/GUIA.md) · [💬 Discord](https://discord.gg/VAfuFEQtjv) · [𝕏 @NovaPX_](https://x.com/NovaPX_) · [🧾 Historial de cambios](CHANGELOG.md)

<br />

<img src="docs/img/home.png" alt="Pantalla de inicio del launcher" width="92%" />
<br /><sub>Capturas con datos de ejemplo.</sub>

</div>

---


## Ecosistema NOVA PX

| Proyecto | Función | Estado |
|---|---|---|
| [Nova PX Launcher](https://github.com/javierroman94/Nova-PX-Event-Launcher) | Eventos, perfiles, mods y acceso a servidores | Disponible; integración Core en revisión |
| [Nova Client](https://github.com/javierroman94/Nova-Client) | Cliente Fabric y módulos HUD | Disponible; identificación Red Nova en revisión |
| [Nova Server](https://github.com/javierroman94/Nova-Server) | Administración, panel web, métricas y respaldos | Alpha experimental |
| [Nova Deploy](https://github.com/javierroman94/Nova-Deploy) | Instalación, integridad, actualizaciones y rollback | Alpha experimental |
| [Nova Core](https://github.com/javierroman94/Nova-PX-Event-Launcher/pull/95) | Catálogo público de servidores mediante Cloudflare Workers | En revisión, sin despliegue de producción confirmado |

La red de servidores oficiales todavía no está abierta a jugadores. Horizon es un motor externo, no desarrollado por NOVA PX; su ejecución real y la conexión multijugador siguen pendientes de validación. [Web de NOVA PX](https://novapx.pages.dev/).

### Red Nova (en revisión)

El [PR #95](https://github.com/javierroman94/Nova-PX-Event-Launcher/pull/95) añade `GET /api/v1/servers` al Worker existente, identifica los servidores oficiales que también figuran en la lista firmada y comunica la selección a Nova Client. Si la API falla, se conserva la lista habitual. No se envían credenciales de administración ni de Microsoft. El catálogo está vacío hasta que existan servidores validados. Más información: [Nova Core](docs/NOVA-CORE.md).

## 🆕 Lo nuevo en la 1.2

| Versión | Qué trae |
|---|---|
| **1.2.7** | **Pexy en 3D**: la casa renovada a pantalla completa con un panda 3D animado, cocina con comida que se arrastra, baño con espuma, dormitorio, mercado, armario y camino de niveles 1–20. |
| **1.2.6** | **La casa de Pexy**: cinco habitaciones, ocho minijuegos con dificultades, monedas, misión diaria, tienda de accesorios y **récords con tus amigos** · el launcher pasa a **Electron 45**. |
| **1.2.5** | **Galería de 18 temas** con buscador y filtros · **decoraciones de temporada** (Navidad, Halloween, Año Nuevo, San Valentín, Carnaval, Día de la Madre, 10 de Agosto) · interfaz renovada. |
| **1.2.4** | Botón «Cerrar Minecraft» si se cuelga y añadir mods, texturas y shaders con el juego abierto. |
| **1.2.3** | Si Nova Client no se instala, el launcher explica la causa; descripciones sin promesas de FPS. |
| **1.2.2** | **Capas exclusivas**: en Administración → Capas el equipo dibuja una capa (o sube una imagen) y elige quién la puede usar: todos, una lista de jugadores o nadie. |
| **1.2.1** | El launcher queda más limpio: sin mascota en pantalla. Los avisos de amigos y eventos siguen, con el logo de Nova PX. |
| **1.2.0** | **Estadísticas** con tu racha de días seguidos · **chats de grupo** · **liberar espacio** · mismo nick en **otro PC** · mods nuevos en Nova Client · versión para **Mac**. |

Todo el detalle en el [historial de cambios](CHANGELOG.md).

## ✨ Por qué Nova PX Launcher

El jugador lo instala **una sola vez**. Después, las noticias, los eventos, el equipo y los mods se actualizan solos desde este repositorio, y el propio programa se actualiza cuando publicamos una versión nueva. Sin instalar Java, sin descargar mods a mano.

<table>
<tr>
<td width="33%" valign="top">

### 🎮 Jugar
- Sesión con **Microsoft o nick local**, y **varias cuentas** a un clic
- Loader y versión del evento sin tocar nada (**Vanilla, Fabric, Quilt, Forge, NeoForge**)
- **Java automático** si falta
- Una carpeta por evento, sin choques entre mods
- **Estado del servidor** junto a Jugar, con jugadores y ping
- **Precarga del evento** días antes, para entrar al instante
- **Inscripción con cupo** desde el launcher
- Recordatorio **15 minutos antes** del evento

</td>
<td width="33%" valign="top">

### 📦 Modpacks
- Biblioteca con **Modrinth**, filtros y grupos
- **Importa desde Prism, MultiMC, ATLauncher, CurseForge y Modrinth App** con un clic, y modpacks `.zip` de CurseForge, `.mrpack` de Modrinth y el catálogo de FTB
- **Fabric, Quilt, Forge y NeoForge** (NeoForge desde 1.20.2) y Vanilla de la 1.0 a la última, con snapshots aparte; puedes fijar la versión exacta del loader
- Mods, shaders y texturas: activa, quita y **actualiza** (con aviso y **Deshacer**)
- **Reparar perfil**: vuelve a bajar lo que falta o está dañado
- **Límite de velocidad** de descarga
- RAM, Java y cuenta **por modpack**; respaldo de mundos
- Exporta un `.novapx` para compartir
- **Crear instancia** con icono propio, loader en botones y versión de Minecraft
- **Panel de descargas** arriba, con historial (modpacks, importaciones y actualizaciones)

</td>
<td width="33%" valign="top">

### 🌐 Comunidad
- **Skins en 3D**, cambio de skin y capa
- **Amigos y chat**, chats de **grupo**, party e invitaciones
- Tu mismo nick en **otro PC** con un código
- **Insignias** por cada evento que juegas
- **Armario de capas** de Nova, con colecciones de temporada y capas exclusivas que el administrador dibuja y reparte a quien quiera
- **Estadísticas** con tu racha de días seguidos jugando
- **Liberar espacio** con lo que ya no se usa
- **Servidores recomendados** con ping
- Equipo, historial de eventos con **clasificación** y noticias
- **Discord Rich Presence**
- **La casa de Pexy**: cuida a tu mascota, juega 8 minijuegos y compite por récords con tus amigos

</td>
</tr>
</table>

## ⚡ Nova Client

[**Nova Client**](https://github.com/javierroman94/Nova-Client) es el cliente propio de Nova PX: un mod de Fabric con su menú dentro del juego (**Shift derecho**), HUD que puedes mover y una pantalla de inicio con el evento de Nova PX en curso. Funciona en **36 versiones** de Minecraft: la 1.15.2 y de la 1.16.5 a la 26.3.

Al crear un perfil elige el loader **Nova**: el launcher instala Fabric, Nova Client y **23 mods** probados entre sí, con los gráficos ajustados a tu PC. Luego eliges cómo vas a jugar:

| Modo | Para qué |
|---|---|
| 🏡 **Clásico** | Construir y explorar: gráficos bonitos, nubes, sombras, coordenadas y animaciones suaves del jugador. |
| ⚔️ **PvP** | Lo máximo de FPS para pelear: gráficos bajos, sin nubes ni balanceo de cámara, con CPS y teclas en pantalla. |
| ⚡ **Rendimiento** | PC modestos: distancia de dibujo corta, partículas al mínimo y solo los FPS en pantalla. |

**Los mods del perfil Nova**, todos de Modrinth y comprobados con su huella:

- **Rendimiento:** Sodium, Lithium, FerriteCore, ModernFix, Entity Culling, ScalableLux, Immersive Optimization, BadOptimizations, Saturn, More Culling, Ixeris e Iris Shaders.
- **Jugar con amigos:** e4mc (comparte tu mundo por internet), Simple Voice Chat y Controlify (mando).
- **Pantalla e info:** ASH 2 (HUD), BetterF3, AppleSkin, Jade, Reese's Sodium Options y Mod Menu, más Cloth Config y Fabric API.

La lista se revisa cada semana para cada versión de Minecraft: si un mod todavía no existe para la tuya, se salta y el resto se instala igual.

## 🖼️ Capturas

<p align="center"><img src="docs/img/pexy.png" alt="La casa de Pexy" width="92%" /><br /><sub><b>La casa de Pexy</b> · habitaciones, necesidades, panda 3D, minijuegos y récords con tus amigos</sub></p>

<table>
<tr>
<td width="50%"><img src="docs/img/estadisticas.png" alt="Estadísticas" /><br /><sub><b>Estadísticas</b> · racha de días seguidos, tiempo total y gráficos</sub></td>
<td width="50%"><img src="docs/img/capas.png" alt="Skins y capas" /><br /><sub><b>Skins y capas</b> · skin en 3D y armario de capas de Nova</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/img/versiones.png" alt="Versiones de Minecraft con Nova Client" /><br /><sub><b>Versiones</b> · solo lo que funciona con cada loader, con las portadas oficiales</sub></td>
<td width="50%"><img src="docs/img/versiones-vanilla.png" alt="Versiones Vanilla" /><br /><sub><b>Vanilla</b> · de la 1.0 a la última, con versiones de prueba aparte</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/img/library.png" alt="Biblioteca de modpacks" /><br /><sub><b>Biblioteca</b> · resumen, filtros y tarjetas grandes</sub></td>
<td width="50%"><img src="docs/img/nuevo-perfil.png" alt="Nuevo perfil" /><br /><sub><b>Nuevo perfil</b> · crea, instala o importa desde otros launchers</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/img/cuentas.png" alt="Varias cuentas" /><br /><sub><b>Cuentas</b> · cambia entre Microsoft y sin conexión</sub></td>
<td width="50%"><img src="docs/img/publicidad.png" alt="Panel de publicidad" /><br /><sub><b>Admin</b> · patrocinadores, publicidad y estadísticas</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/img/events.png" alt="Historial de eventos" /><br /><sub><b>Eventos</b> · historial con búsqueda y ficha</sub></td>
<td width="50%"><img src="docs/img/instance.png" alt="Contenido de un modpack" /><br /><sub><b>Modpack</b> · mods, shaders y texturas</sub></td>
</tr>
</table>

## 🔧 Más funciones

| | |
|---|---|
| 🛡️ **Mods protegidos** | Los mods del evento viajan cifrados (AES-256-GCM); la contraseña se pide solo en la primera instalación. |
| 🎨 **Temas y temporadas** | Oscuro, claro, OLED y **Nova Neón** (animado). Decoración automática por temporada (Halloween, Navidad, San Valentín, Carnaval…), estela del cursor propia de cada tema y criaturas pixeladas paseando por la pantalla. |
| 🌍 **Idiomas** | Paquetes de idioma (inglés incluido); la comunidad puede añadir más con un `.json`. |
| 🧭 **Asistente de primer uso** | Te guía: cuenta, RAM recomendada según tu equipo y listo. |
| 🎬 **Inicio y acceso** | Animación de inicio con el logo NOVA PX (con sonido opcional) y pantalla de acceso: hasta que inicias sesión o te registras no se muestra el launcher. |
| 🩺 **Diagnóstico** | Consola con filtros, análisis de cierres inesperados, **Reparar instalación** del evento y **Reparar perfil** de cada modpack. |
| 🪶 **Siempre a mano** | Se abre al iniciar Windows y se queda junto al reloj para avisarte de amigos y eventos (se apaga en Ajustes). Mientras juegas libera memoria. |
| 📊 **Estadísticas opcionales** | Contador anónimo gratis en Cloudflare, sin IP; cada jugador puede apagarlo. Ver [`docs/CLOUDFLARE.md`](docs/CLOUDFLARE.md). |
| 🛰️ **Modo administrador** | Crea el modpack, pruébalo y publícalo como evento con un botón; edita equipo, noticias, eventos, patrocinadores y publicidad. |
| 🖥️ **Servidores de prueba** | Para administradores: crea un servidor Vanilla, Paper, Purpur, Spigot, Fabric, Forge o NeoForge en tu PC, instala plugins, mods y datapacks desde Modrinth, Hangar y SpigotMC, pruébalo y expórtalo a tu host. |

## 📥 Instalación (jugadores)

**Windows (recomendado):** instálalo desde la **[Microsoft Store](https://apps.microsoft.com/detail/9mvjl4gf5wj8)**. Lo distribuye Microsoft, sin el aviso de «editor desconocido» del instalador suelto, y se actualiza solo.

**Otras opciones:**

1. Entra a **[Releases](https://github.com/javierroman94/Nova-PX-Event-Launcher/releases/latest)** y descarga el instalador (`.exe` en Windows, `.dmg` en Mac, `.AppImage` en Linux).
2. Ábrelo e instala. El `.exe` de GitHub aún no está firmado y Windows puede avisar de «editor desconocido»: pulsa **Más información → Ejecutar de todas formas**.

Después, inicia sesión y pulsa **Jugar**.

## 🛠️ Para el equipo (desarrollo)

Requisitos: [Node.js](https://nodejs.org) LTS.

```bash
npm install
npm start        # abre el launcher en modo desarrollo
npm test         # pruebas automáticas
npm run lint     # revisión de estilo
npm run smoke    # arranque simulado de la interfaz (necesita Playwright)
```

El contenido se edita **sin tocar el programa**, en la carpeta [`data/`](data):

| Archivo | Qué controla |
|---|---|
| `manifest.json` | Evento actual, versión de Minecraft, loader, servidor, mods y patrocinadores |
| `events.json` | Historial de eventos (nombre, fecha, imagen, descripción) |
| `team.json` | Miembros del equipo y sus cargos |
| `news.json` | Noticias de la pantalla de inicio |
| `ads.json` | Publicidad (anunciante, imagen, enlace, fechas) |
| `launcher.json` | Marca, tema, avisos y funciones (se edita desde el panel administrador) |

Para publicar una versión nueva del programa: sube la versión en `package.json` y `package-lock.json`, agrega su entrada en `CHANGELOG.md` y une el cambio en `main`. El flujo «Publicar versión» crea la etiqueta `vX.Y.Z` solo.

GitHub Actions compila el instalador y lo publica en **Releases**; los launchers instalados lo descargan solos. Detalles (mods cifrados, Forge, servidor, instancias, Discord) en la **[Guía completa](docs/GUIA.md)**.

### 🛰️ Modo administrador

No aparece para los jugadores normales. Se activa en **Ajustes → Modo administrador** con un token de GitHub de acceso limitado y una cuenta premium autorizada. Los colaboradores de otra cuenta usan un token *classic* con permiso `public_repo` (los fine-grained no pueden apuntar a repositorios de otra persona). Más detalle en la [Guía](docs/GUIA.md); Microsoft en [`docs/MICROSOFT.md`](docs/MICROSOFT.md).

## ❓ Preguntas frecuentes

**¿Windows dice «editor desconocido»?** El instalador aún no está firmado. Pulsa *Más información → Ejecutar de todas formas*.

**¿Necesito instalar Java?** No, el launcher descarga el que cada versión necesita.

**¿Puedo usar mis modpacks de otros launchers?** Sí: *Nuevo perfil → Importar desde otros launchers* busca tus instancias de Prism, MultiMC, ATLauncher, CurseForge App y Modrinth App y las copia (las originales no se tocan). También acepta `.mrpack`, `.novapx` y zips.

**¿Puedo tener varias cuentas?** Sí, de Microsoft y sin conexión, y cada modpack puede recordar con cuál se juega.

**¿Qué datos se envían?** Solo un contador anónimo opcional que puedes apagar en Ajustes. Ver [PRIVACY.md](PRIVACY.md).

## 🧱 Estructura

```
main.js                   Proceso principal: arranque, ventanas (lockWindow), bandeja y conexión de módulos
preload.js                Puente seguro entre la interfaz y el proceso principal (solo canales con nombre)
lib/                      Lógica sin Electron: loaders, cifrado, Java, skins, instancias, importadores, firma…
lib/main/                 Canales IPC y piezas del proceso principal, un archivo por tema:
  ipc-admin.js              modo administrador, plugins, nicks y avisos a Discord
  ipc-instancias.js         instancias propias, Java y versiones de Minecraft
  ipc-modpacks.js           buscar e instalar modpacks de Modrinth y FTB
  ipc-servidores.js         servidores de prueba
  ipc-skins.js              skins, capas y texturas del visor 3D
  ipc-amigos.js             amigos, estados, invitaciones y party
  ipc-extras.js             servidores con ping, rendimiento, capturas, compartir y respaldos
  ipc-nova.js               Nova Client
  loader-*.js, java.js      Fabric, Quilt, Forge, NeoForge y Java
renderer/                 Interfaz (HTML, CSS, JS, visor 3D en WebGL)
data/                     Contenido editable que se lee desde GitHub (los archivos clave van firmados)
config/                   Configuración pública y llaves públicas (nunca llaves privadas)
worker/                   Worker de Cloudflare: contador, amigos y presencia (worker/pet: PX con IA)
functions/, web-editor/   Editor de la web (Pages Function en /editar)
build/                    Iconos, instalador y archivos de Microsoft Store
tools/                    Utilidades: firmar datos, generar mods cifrados, pruebas de arranque
test/                     Pruebas automáticas (npm test)
docs/                     Página web, guías y capturas
```

## 👥 Equipo y comunidad

Hecho por el equipo de **Nova PX** · [Cómo colaborar](CONTRIBUTING.md) · [Discord](https://discord.gg/VAfuFEQtjv) · [X](https://x.com/NovaPX_)

## 📄 Licencia

El código es de código abierto bajo la licencia [MIT](LICENSE). El nombre «Nova PX», su logo y las imágenes de los eventos son de sus autores y no están incluidos en esa licencia. Política de firma: [CODE_SIGNING_POLICY.md](CODE_SIGNING_POLICY.md) · Privacidad: [PRIVACY.md](PRIVACY.md).

<sub>Nova PX Event Launcher no está afiliado a Mojang Studios ni a Microsoft. Minecraft es una marca de Mojang Studios.</sub>

## Code signing

Free code signing provided by [SignPath.io](https://about.signpath.io/), certificate by [SignPath Foundation](https://signpath.org/).
