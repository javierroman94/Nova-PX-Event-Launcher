# Guía completa - Nova PX Event Launcher

<p align="center"><img src="../renderer/images/logo.png" alt="Logo de Nova PX" width="140" /></p>

Launcher de Minecraft Java para los eventos de Nova PX. Al abrirse muestra una animación de inicio con el logo (se salta con un clic o una tecla). Soporta jugadores **premium** (login Microsoft) y **no premium** (nick local), instala Fabric y los mods del evento automáticamente, y muestra noticias, historial de eventos y el equipo con sus skins.

## 1. Probarlo en tu computadora (paso a paso)

Necesitas internet la primera vez para `npm install`.

1. Instala **Node.js** (versión LTS) desde https://nodejs.org
2. Instala **Java 17 o 21** (necesario para que Minecraft 1.20.x arranque).
3. Abre una terminal dentro de esta carpeta (`event-launcher`) y ejecuta:

```
npm install
npm start
```

Se abrirá el launcher. Entra en **Cuenta**, elige premium o no premium y pulsa **JUGAR**.

## 2. Actualizaciones automáticas

Hay dos tipos de cambio y cada uno se actualiza de forma distinta. En los dos casos **el jugador no descarga nada a mano**: solo instala una vez el launcher.

| Qué cambias | Cómo llega a los jugadores | Qué haces tú |
|---|---|---|
| **Contenido**: noticias, eventos, equipo, evento actual, imágenes, lista de mods | Al abrir el launcher se lee directo de GitHub (carpeta `data/`). Sin internet usa la última copia guardada. | Editas el archivo en GitHub y lo guardas ("Commit changes"). Sin más pasos. |
| **El programa**: diseño, botones, funciones nuevas | El launcher detecta la versión nueva, la descarga solo y muestra un aviso "Reiniciar e instalar". | Publicas una versión (ver abajo). GitHub compila el instalador solo. |

### Primera vez: instalar el launcher en los jugadores
1. Sube el proyecto al repositorio `javierroman94/Nova-PX-Event-Launcher` (rama `main`).
2. Publica la primera versión (siguiente apartado). GitHub crea el instalador en la pestaña **Releases**.
3. Reparte el enlace de ese instalador (`.exe` para Windows, `.AppImage` para Linux). Los jugadores lo instalan una sola vez.

### Publicar una versión nueva del programa
Desde una terminal dentro de la carpeta del proyecto:

```
npm version patch
git push --follow-tags
```

- `npm version patch` sube el número (0.1.0 → 0.1.1) y crea la etiqueta `v0.1.1`. Usa `minor` para cambios grandes (0.1.0 → 0.2.0).
- Al llegar la etiqueta a GitHub, el flujo `.github/workflows/release.yml` compila los instaladores de Windows y Linux y los publica en **Releases**. Tarda unos 5 a 10 minutos.
- Los launchers instalados comprueban si hay versión nueva al abrir y cada 30 minutos. También hay un botón en **Ajustes > Actualizaciones**. Si el jugador está en partida, la instalación espera a que cierre Minecraft.

Para compilar un instalador en tu propia computadora (sin GitHub) sigue existiendo `npm run dist`; queda en la carpeta `dist/`. Esa vía no publica la actualización automática.

Notas:
- Las actualizaciones automáticas funcionan en **Windows y Linux (AppImage)**. En Mac exigen una cuenta de desarrollador de Apple de pago, así que no están incluidas.
- Sin firma de código, Windows muestra el aviso "editor desconocido" al instalar por primera vez. Las actualizaciones posteriores no lo repiten.
- El repositorio debe ser **público** para que los launchers lean los datos y las versiones sin iniciar sesión. No guardes contraseñas ni claves en él.
- **Quien pueda escribir en el repositorio controla lo que se descarga en los jugadores** (mods y versiones del programa). Activa la verificación en dos pasos en tu cuenta de GitHub y no des acceso de escritura a quien no sea de confianza.

## 3. Qué editar (sin saber programar)

| Archivo | Para qué sirve |
|---|---|
| `config/launcher.config.json` | Nombre del launcher, carpeta del juego, RAM por defecto, ruta de Java |
| `data/news.json` | Noticias de la pantalla de inicio |
| `data/events.json` | Historial de eventos realizados |
| `data/team.json` | Miembros del equipo (nick y rol; la skin se obtiene sola por el nick) |
| `data/manifest.json` | Nombre y frase del evento (`event`), versión de Minecraft, Fabric y lista de mods (la IP del servidor va dentro del modpack, en `servers.dat`, y nunca aquí: este archivo es público) |

Cada jugador también tiene su propia pantalla de **Ajustes** dentro del launcher: memoria RAM, ruta de Java, argumentos de Java, tamaño de ventana, pantalla completa, entrar directo al servidor y abrir la carpeta del juego. La pestaña **Consola** muestra el registro de Minecraft para detectar errores (con botones para copiar y limpiar). El estado del servidor (en línea y jugadores conectados) se consulta con el servicio público mcsrvstat.us.

`config/launcher.config.json` ya apunta a la carpeta `data/` del repositorio (`remoteBase`). Si algún día cambias el nombre del repositorio, actualiza esa dirección y `build.publish` en `package.json`.

### Agregar mods al evento

En `data/manifest.json`:

```
"mods": [
  {
    "name": "Mi mod de evento",
    "url": "https://tu-enlace-directo/mi-mod-1.0.jar",
    "sha1": "hash-opcional-del-archivo"
  }
]
```

- `sha1` es opcional pero recomendado: asegura que el archivo no cambió. Se calcula con `sha1sum archivo.jar` (Linux/Mac) o `certutil -hashfile archivo.jar SHA1` (Windows).
- El launcher descarga lo que falte, actualiza lo que cambie y borra solo los mods que él mismo instaló y ya no están en la lista. Nunca toca mods que el jugador haya puesto a mano.
- Los mods deben ser del mismo loader (Fabric o Forge) y de la misma versión de Minecraft que el manifiesto.

### Tipos de modpack: Vanilla, Fabric o Forge

Cada evento puede usar un tipo distinto. Se elige en `data/manifest.json` con `minecraftVersion` y `loader`:

```
"minecraftVersion": "1.20.1",
"loader": { "type": "forge", "version": "" }
```

| `type` | Qué instala | Notas |
|---|---|---|
| `vanilla` | Minecraft sin loader | Sin mods; el resto de la lista `mods` se ignora en la práctica |
| `fabric` | Fabric Loader | `version` vacío = el último estable |
| `forge` | Forge | `version` vacío = la versión recomendada de Forge para ese Minecraft (o la última si no hay recomendada). Puedes fijar una, por ejemplo `"47.2.0"`. Desde Minecraft 1.13 usa el instalador de Forge; 1.12.2 y anteriores usan el jar universal |

Para cambiar de un modpack a otro, cambia `minecraftVersion`, `loader` y la lista `mods` (con `npm run mods`). Al jugar, el launcher quita los mods que él instaló del evento anterior.

**Java:** cada versión de Minecraft pide un Java mínimo distinto. El launcher lo comprueba antes de descargar nada y avisa si no coincide.

| Minecraft | Java mínimo |
|---|---|
| 1.16.5 y anteriores | 8 |
| 1.17.x | 16 (sirve el 17) |
| 1.18 a 1.20.4 | 17 |
| 1.20.5 a 1.21.x | 21 |
| 26.1 y posteriores | 25 |

Si un jugador tiene varios Java instalados, puede elegir el correcto en **Ajustes > Ruta de Java**.

**Límites:**
- **NeoForge y Quilt todavía no están soportados.** Si el manifiesto los pide, el launcher muestra un aviso claro en lugar de fallar.
- Todos los modpacks comparten la misma carpeta de juego: mundos, configuraciones y mods que el jugador haya puesto a mano no se separan por evento. Separar cada modpack en su propia carpeta sería la siguiente mejora.
- El soporte de Forge está probado con una simulación de la descarga y verificación, pero **no con un Forge real**: la primera vez que lo uses, prueba el modpack completo en tu computadora antes de repartirlo.

## 4. Configurar el servidor (importante)

- **Jugadores premium:** funcionan con el servidor normal en `online-mode=true`.
- **Jugadores no premium:** el servidor necesita `online-mode=false`. Eso permite que cualquiera entre con cualquier nick, así que **instala un plugin de login** (por ejemplo AuthMe) para que cada jugador tenga contraseña y nadie suplante a otro. Si el servidor es detrás de un proxy (Velocity/BungeeCord), configúralo con la autenticación adecuada.
- El launcher descarga Minecraft desde los servidores oficiales de Mojang; no lo redistribuye.

## 4b. Contraseña de instalación (por si el launcher se filtra)

Como el repositorio es público, una simple "pantalla de contraseña" no serviría: cualquiera podría descargar los mods directamente. Por eso la contraseña **cifra** los mods:

1. Copia los `.jar` del evento en `mods-evento/`.
2. Sube los `.jar` **cifrados** a una Release de GitHub y genera la lista:
   `npm run mods -- https://github.com/javierroman94/Nova-PX-Event-Launcher/releases/download/evento-1 --password`
   (te pide la contraseña, mínimo 10 caracteres; una frase de varias palabras es lo mejor).
3. Sube a la Release los archivos de `mods-evento/cifrados/` (`.enc`). **Nunca** subas los `.jar` originales.
4. Sube `data/manifest.json` al repositorio. La lista de mods y sus enlaces quedan cifrados dentro.

El jugador escribe la contraseña una sola vez al instalar. Después ya no se la pide (se guarda cifrada con el llavero de su sistema) y se actualizan los mods solos. Si cambias la contraseña, tendrán que escribir la nueva en la siguiente actualización. No se puede recuperar una contraseña perdida: vuelve a generar con una nueva.

Límite honesto: quien conozca la contraseña puede instalar el modpack y sacar los `.jar` de su carpeta. Protege de filtraciones del launcher, no de un miembro que comparta los archivos.

## 4c. Novedades del launcher

- **Temas**: oscuro, claro, color principal a elección y decoración de temporada (Ajustes > Apariencia). Los jugadores ya no pueden subir una imagen de fondo propia (v1.0.45); el fondo lo decides tú desde el panel.
- **Efectos**: partículas, transiciones, tarjetas que se inclinan y brillo en Jugar. Se apagan con una casilla y se detienen solos cuando la ventana está oculta.
- **Ahorro de memoria**: al abrir Minecraft el launcher cierra su ventana y deja un icono en la bandeja (o se minimiza, a elección). Al cerrar el juego vuelve con la sesión y la consola intactas.
- **Skin en 3D**: tu muñeco aparece en 3D en el launcher (sin librerías, con WebGL). Se gira arrastrando y hace animaciones: camina, saluda, pica un bloque de tierra con partículas, salta y gira. Con un clic saluda o salta. Si WebGL no está disponible, usa una vista 2D.
- **Skins**: ves tu skin, eliges un PNG de 64x64 con vista previa y cambias skin y capa (solo cuentas premium; las no premium las define el servidor).
- **Java automático**: si falta el Java que pide el evento, el launcher descarga Temurin verificado y lo guarda solo para él (Ajustes > Memoria y Java).
- **Discord Rich Presence**: tu perfil de Discord muestra que usas el launcher y, al jugar, el nombre del evento con el tiempo jugado y un botón para unirse a tu Discord. Se puede apagar en Ajustes > Al jugar. Para que se vea la imagen, en https://discord.com/developers/applications > tu aplicación > Rich Presence > Art Assets sube una imagen con el nombre `logo`. El ID de la aplicación y el enlace de invitación están en `config/launcher.config.json` (`discordAppId`, `discordInvite`). Si Discord no está abierto, no pasa nada.
- **Instancias por evento**: cada evento se instala en su propia carpeta (`instancias/<id>`), con sus mods, mundos y `options.txt`. Los mods de un evento no chocan con los de otro y tus teclas y sensibilidad no se tocan al actualizar el modpack (el launcher solo borra los mods que él mismo instaló). Para un evento nuevo pon un `"id"` distinto dentro de `"event"` en `data/manifest.json` (por ejemplo `"id": "oneblock"`). Las librerías y assets de Minecraft se comparten para no descargarlos otra vez.
- **Portada "Próximamente"**: si no hay evento activo, pon `"active": false` dentro de `"event"` en `data/manifest.json`. La portada muestra "Próximamente" con un cubo misterioso y el botón Jugar queda desactivado. Cuando haya un nuevo evento, quita esa línea (o pon `true`) y llena el nombre, la versión y los mods. Mueve el evento terminado a `data/events.json` para el historial.
- **Cuenta atrás y enlaces**: en `data/manifest.json` pon `"event": { "startsAt": "2026-12-01T20:00:00-05:00" }` y `"links": [{ "name": "Discord", "url": "https://..." }]`.
- **Ayuda ante fallos**: si Minecraft se cierra con error, el launcher explica la causa más probable (poca RAM, Java incorrecto, mods incompatibles...).
- Se muestra el tiempo jugado en tu tarjeta de jugador.

## 4d. Reparar, avisos y consola (v1.0.11)

- **Reparar instalación** (Ajustes → Juego): borra los mods del evento actual y sus marcas; la próxima vez que pulses Jugar se descargan de nuevo. No toca ajustes, cuenta ni mundos. Si el modpack tiene contraseña, el launcher ya la recuerda.
- **Avisos de evento:** si `event.startsAt` en `data/manifest.json` tiene fecha (por ejemplo `2026-11-07T20:00:00-05:00`), el launcher avisa 1 hora antes y cuando empieza. Se apaga en Ajustes.
- **Consola:** filtros Todo/Avisos/Errores, búsqueda, seguir el final y botón Guardar (descarga un .txt).
- **Errores de actualización:** el mensaje dice la causa real (sin internet, límite de GitHub, sin versión publicada…).

## 4e. Pestaña Mods (Modrinth)

La pestaña **Mods** lista los `.jar` instalados del evento con nombre, icono y versión, reconocidos por su huella en la API pública de [Modrinth](https://modrinth.com). Los mods que Modrinth no conoce aparecen con el nombre del archivo.

Si el modpack es **protegido** (con contraseña), la lista se mantiene privada y solo se muestra el total. Para mostrarla, agrega `"showMods": true` en `data/manifest.json`.

## 4f. Modpacks de Modrinth

La pestaña **Modpacks** permite a cualquier jugador buscar, instalar y jugar modpacks aparte del evento. Cada modpack se instala en su **propia carpeta** (`instancias/mp-…`), así no se mezcla con el evento ni con otros modpacks.

- **Modrinth** funciona sin configurar nada. Soporta `.mrpack` con Fabric, Forge o Vanilla.
- Los modpacks que usan **NeoForge o Quilt** aparecen marcados como "no compatible".
- Si un autor de Modrinth bloquea la descarga fuera de su web, el launcher lo avisa.
- Seguridad: solo se descargan archivos de los sitios oficiales de cada plataforma, se comprueba su huella (SHA) y se rechaza cualquier ruta que intente salir de la carpeta del modpack.
- Los modpacks instalados forman tu **Biblioteca**. Al abrir uno ves sus pestañas:
  - **Contenido:** lista de mods, shaders y texturas con nombre e icono (de Modrinth). Cada uno se puede **activar/desactivar** con el interruptor (el archivo pasa a `.disabled`) o **quitar**. Con **Explorar contenido** buscas en Modrinth solo lo compatible con la versión de Minecraft y el loader del modpack; al instalar un mod se añaden también sus dependencias obligatorias. **Cargar archivos** copia tus propios `.jar` o `.zip`.
  - **Mundos:** los mundos guardados de ese modpack.
  - **Registros:** el final de `logs/latest.log`, para resolver problemas.
- Desde la ficha del modpack puedes **jugar**, **abrir su carpeta** y **eliminarlo** (borra mods, mundos y ajustes de ese modpack).
- Mientras Minecraft está abierto no se puede cambiar el contenido.

## 4g. Tus propios modpacks, importar y exportar (v1.0.19)

La **Biblioteca** no es solo para modpacks descargados: la comunidad puede crear y compartir los suyos.

- **Crear instancia:** nombre, emoji, versión de Minecraft y loader (Fabric, Forge o Vanilla). Se crea una carpeta vacía y propia.
- **Ajustes de cada modpack** (pestaña *Ajustes*): nombre, icono, notas, y RAM, ruta de Java, argumentos y ventana **solo para ese modpack** (lo que dejes vacío usa los Ajustes globales). En las instancias propias también se cambia la versión de Minecraft y el loader. En los de Modrinth/CurseForge, **Cambiar versión del modpack** conserva mundos y ajustes.
- **Duplicar** (con o sin mundos), **Respaldar** cada mundo en un zip (carpeta `backups` de la instancia) y **Buscar actualizaciones** de mods (Modrinth, con comprobación de huella).
- **Importar** (botones *Importar archivo* / *Importar carpeta*, arrastrar y soltar, o doble clic en un `.novapx`):
  - `.novapx` (formato propio), `.mrpack` (Modrinth), `.zip` de instancia exportada de Prism/MultiMC.
  - Carpetas de instancia de **Prism/MultiMC** y del **CurseForge App** (solo copia la carpeta; no usa la API de CurseForge). Los `.zip` de CurseForge no se importan. Se copian sin mundos de `saves`, registros ni capturas.
  - NeoForge y Quilt aún no están soportados. El formato `.gdlpack` de GDLauncher todavía no se importa: exporta desde GDLauncher como CurseForge/Modrinth, o copia la carpeta de la instancia a una instancia propia.
- **Exportar `.novapx`** (pestaña *Ajustes* → *Exportar*): un zip con `novapx.json` y la carpeta `overrides/` (configuración, shaders, texturas, mods propios). Los mods que Modrinth reconoce van **por enlace con huella** (el archivo pesa poco); el resto va dentro. Con *Meter todos los mods dentro* el archivo no necesita internet. Nunca incluye mundos ni cuentas.
- Seguridad: al importar solo se aceptan descargas de `cdn.modrinth.com`, se verifica el SHA-1 de cada mod y se rechaza cualquier ruta que salga de la carpeta del modpack. Aun así, un modpack ajeno ejecuta sus mods: importa solo de gente de confianza.

## 4h. Recomendados y capturas (v1.0.20)

- **Recomendados por Nova PX:** en *Modpacks → Explorar* (Modrinth, sin búsqueda) aparece una sección con los modpacks que tú elijas. Se edita en `data/recommended.json` y se ve al instante en todos los jugadores, sin publicar versión nueva:

  ```json
  [ { "provider": "modrinth", "id": "fabulously-optimized", "note": "Por qué lo recomiendas" } ]
  ```

  `id` es el *slug* de la URL de Modrinth (`modrinth.com/modpack/<slug>`). Si un id no existe o no es un modpack, simplemente no se muestra.
- **Capturas:** pestaña *Capturas* en cada modpack con las miniaturas de las 60 más recientes (se sacan con F2 dentro del juego) y botón para abrir la carpeta.

## 4i. Modo administrador (v1.0.22)

Solo tú (o quien tenga un token tuyo) puede publicar. **No hay un "modo admin" escondido en el launcher**: la llave es un token de GitHub con permiso de escritura en el repositorio. Sin él nadie puede cambiar nada, aunque modifique el programa.

**Colaboradores (repositorio de otra persona):** GitHub no deja crear tokens *fine-grained* para repositorios ajenos, así que deben usar un token **classic** (Settings → Developer settings → Tokens (classic)) con el permiso `public_repo`.

**Activarlo:** GitHub → Settings → Developer settings → *Fine-grained personal access tokens* → token **solo para este repositorio** con **Contents: Read and write** y caducidad razonable. En el launcher: **Ajustes → Modo administrador** → pegar y *Activar* (se guarda cifrado en tu PC). Aparece la pestaña **Admin**.

**Flujo para un evento**
1. En **Modpacks → + Crear instancia** arma el modpack del evento (versión, loader, mods desde *Explorar contenido*) y pruébalo jugando. Tus compañeros pueden hacer lo mismo y pasártelo como `.novapx` (Exportar → Importar).
2. En **Admin → Evento**: *1 Modpack* eliges la instancia; *2 Datos* nombre, fecha, servidor, activo; *3 Publicar* escribes la contraseña y pulsas **Publicar evento**. Un solo botón cifra los mods, los sube a un release de GitHub (`evento-<id>`, marcado como pre-release) y actualiza `manifest.json`. La versión de Minecraft y el loader salen de la instancia.
3. Los jugadores lo reciben al abrir el launcher (GitHub puede tardar unos minutos en refrescar su caché).

Se publican los mods activos; configuración, shaders y texturas no viajan. Guarda la contraseña: no se puede recuperar. **Equipo** y **Noticias** se editan en las otras pestañas de Admin.

**Historial de eventos (Admin → Eventos):** añade, edita o elimina eventos pasados. Cada uno lleva título, fecha, información, participantes, imagen y ganadores. La imagen se elige desde tu PC (PNG, JPG o WEBP, máx. 3 MB; se comprueba por su contenido) y se sube sola a `data/images`. Los ganadores se escriben por nick (hasta 12) y en la pestaña **Historial** aparecen con su **skin 3D**: uno grande si es uno solo, o varios juntos si son más. Al pulsar *Guardar y publicar* se actualiza `data/events.json`.

**Quién ve el modo administrador:** los dueños (`adminOwners` en `config/launcher.config.json`, ahora `javierroman94`) y las cuentas **premium** que autorices en **Admin → Permisos** (se guardan en `data/admins.json` con su UUID de Mojang). Para los demás jugadores ni aparece la opción en Ajustes. Esto solo decide quién *ve* el panel; la seguridad real sigue siendo el token de GitHub: sin él nadie publica nada.

Si varias personas del equipo publican, cada una crea su propio token (y se las añade como colaboradoras del repo). Si pierdes un token: revócalo en GitHub y crea otro. Para ver quién usa el launcher (pestaña **Admin → Usuarios**) hace falta el contador gratis de Cloudflare: guía en [`docs/CLOUDFLARE.md`](CLOUDFLARE.md).

## 4j. Asistente de primer uso (v1.0.28)

La primera vez que abres el launcher aparece un asistente de 4 pasos: bienvenida, cuenta (Microsoft o solo un nombre), memoria RAM recomendada según tu equipo y un resumen. Puedes omitirlo; no vuelve a aparecer (se guarda en tus ajustes).

## 4k. Idiomas, tema Nova Neón y temporadas (v1.0.34)

- **Idioma:** Ajustes → Idioma. «Automático» usa el idioma de tu sistema si hay paquete; si no, español. El inglés viene incluido.
- **Añadir un idioma:** Ajustes → Idioma → «Añadir idioma…» abre una carpeta con una plantilla. Un paquete es un `.json` con `code`, `name`, `strings` (texto en español → traducción) y, opcional, `patterns` para frases con números. Lo que no esté traducido se queda en español. Copia `renderer/lang/en.json` como modelo.
- **Contenido del evento** (noticias, historial, equipo): se traduce igual si agregas su texto exacto a `strings`.
- **Tema:** Ajustes → Apariencia → Nova Neón (por defecto en la 1.0.34; puedes volver a Oscuro, Claro u OLED).
- **Temporada:** Ajustes → Apariencia → Decoración de temporada. Automática (calendario de Ecuador): San Valentín 7–14 feb, Carnaval (cambia cada año), Día de la Madre (semana del 2.º domingo de mayo), 10 de Agosto 1–10 ago, Halloween 15 oct–2 nov, Navidad 1–26 dic, Año Nuevo 27 dic–6 ene. El resto del año no hay decoración. Se apaga con «Sin decoración» o quitando «Efectos animados».

## 4l. Novedades 1.0.44 a 1.0.49

En 1.0.49 el manifiesto del evento admite `event.status` (`soon`, `active`, `ended`), `event.image` (banner) y `event.logo`.


- **Modo streamer** (Ajustes > Privacidad): oculta tu nick de forma manual o automática al detectar OBS, Streamlabs, XSplit y similares.
- **Ajustes** rediseñados con buscador, perfil y grupos. Estas secciones llevan "Mi cuenta" y "Privacidad".
- **Modpack del evento bloqueado**: al jugar el evento se quitan los mods, resourcepacks y shaders añadidos o modificados. Se desactiva por evento con la casilla del editor (`lockPack: false`). "Ver mods del evento" es solo para admins.
- **Admins con su propio nombre**: en **Admin → Permisos** invita a cada persona como colaboradora de GitHub; cada una crea su token y sus cambios salen con su nombre, sin compartir el tuyo.
- **Sesión premium**: vuelve a pedir inicio de sesión a los 30 días. Los no premium no caducan.
- **Skins guardadas**: elige un archivo, pulsa "Guardar en mi lista" y cámbiate con un clic.
- **Eventos (1.0.48)**: un evento acepta además `background` (imagen de fondo de la publicación), `commissioner` (`{ "name": "LaosOneView", "url": "https://youtube.com/@…" }`, sale primero como "Comisionado por…") y `posts` (hasta 4 botones `{ "name": "Tráiler", "url": "https://…" }`). Se editan en **Admin → Eventos**.
- **Skins sin premium (1.0.47)**: eligen una skin local; en Fabric/Forge el launcher instala CustomSkinLoader para verla en el juego (solo quien la usa). En `team.json` y en `roster`/`collabs` de los eventos puedes poner `"skin": "images/nombre.png"` (y `"slim": true`) para quien no tenga cuenta premium.
- **Intro, logos y temporadas (1.0.47)**: intro animada (se desactiva en Ajustes), iconos de marca en Comunidad y las temporadas `sanvalentin`, `carnaval`, `madres` y `ecuador`.
- **Anuncios (1.0.46)**: las noticias (`data/news.json`) aceptan `image` y `links`; el anuncio global acepta `image` y `urlLabel`.
- **Botones laterales del mouse**: atrás y adelante. Los diálogos tienen ✕ y las confirmaciones usan la estética del launcher.

## 4m. Novedades 1.0.50 a 1.0.65

- **Inicio tipo Lunar**: bloque grande con tu modpack reciente (imagen, nombre, última partida y **JUGAR**), «Continuar», comunidad, amigos y novedades. El evento va aparte y solo sube arriba si está activo.
- **Barra lateral compacta** (botón ⇤ abajo), **inicio de sesión** en dos columnas y **amigos con estado en línea** (Worker de Cloudflare, ver `docs/CLOUDFLARE.md`).
- **Modpacks → Explorar** como Modrinth: filtros de loader, versión y orden; pestañas para mods, resource packs y shaders con «Instalar en…».
- **Discord y X** (Admin → Control): avisos automáticos por webhook de Discord (se guarda cifrado) y botón para compartir en X.
- **Crear instancia (1.0.62)**: asistente con tarjetas **Nova**, Fabric, Forge, **OptiFine** y Vanilla, buscador de versiones (con snapshots opcionales) y resumen con la versión de Java. Fabric y Nova se bloquean antes de Minecraft 1.14.
  - **Nova** = Fabric + Sodium, Lithium, FerriteCore, ModernFix, Entity Culling, ScalableLux, Immersive Optimization, BadOptimizations, Saturn, Reese's Sodium Options e Iris (basado en packs optimizados como Keo Optimized) + **Nova Client**. Lo que no exista para esa versión se salta.
  - **OptiFine** crea un perfil Forge; el `.jar` oficial lo descargas tú de optifine.net y lo añades en Mods (su licencia no permite repartirlo).
- **Nova Client** (repo `javierroman94/Nova-Client`): mod de Fabric con menú en el juego (**Shift derecho**) y módulos FPS, CPS, coordenadas, teclas, armadura y zoom (**C**). Se compila en GitHub Actions; al subir un tag `vX.Y.Z` se publica el `.jar` y el launcher lo baja solo en los perfiles Nova. Por ahora solo Minecraft 1.21.1; para otra versión se cambian las versiones en `gradle.properties`.
- **Intro animada** más viva (órbitas, partículas, mensajes de estado).
- **Temporadas con fechas de Ecuador (1.0.61)**: San Valentín 7–14 feb, Carnaval (se calcula cada año), Día de la Madre (semana del 2.º domingo de mayo), 10 de Agosto 1–10 ago, Halloween 15 oct–2 nov, Navidad 1–26 dic, Año Nuevo 27 dic–6 ene. Fuera de esas fechas no hay decoración (`renderer/seasons.js`).
- **Admin (1.0.63)**: «Editar evento» en tarjetas y miembros del equipo con avatar. **Patrocinadores y créditos**: Admin → Evento → «+ Patrocinador o crédito» (se ven en la pestaña Evento).

**Temas populares (1.0.64):** Ajustes → Apariencia ahora tiene 18 temas, con búsqueda y filtros por estilo. Los 14 adicionales viven en `renderer/styles.css` (bloques `:root[data-theme="id"]`) y su lista en `lib/themes.js`. Para añadir uno más: agrega el bloque de CSS y `.tc-id`, la tarjeta en `#theme-seg` de `index.html` (con `data-accent`), la opción en `#lk-preset` y su entrada en `lib/themes.js`; `node test/themes.test.js` te avisa si falta algo.

**Idiomas y banderas (1.0.65):** los paquetes viven en `renderer/lang/<código>.json` (`strings` con el texto en español como clave). Cada código necesita su bandera en `renderer/flags.js` (si no la tiene sale un globo) y su nombre propio en `LANG_NATIVE` de `app.js`. Para añadir uno: copia `en.json`, traduce los valores, y `node test/lang.test.js` revisa que esté completo. Los jugadores también pueden dejar paquetes en la carpeta que abre «Añadir idioma…».

## 5. Límites de esta primera versión

- No instala Java automáticamente: el jugador debe tenerlo instalado (o poner la ruta en `javaPath`).
- Soporta **Vanilla, Fabric y Forge**. NeoForge y Quilt se pueden añadir después.
- El login premium no se recuerda: hay que iniciar sesión cada vez que se abre el launcher.
- Sin firma de código: Windows puede mostrar un aviso de "editor desconocido" al instalar.
- Las pantallas se probaron en un navegador con datos simulados, pero no dentro de Electron ni lanzando Minecraft de verdad: el primer arranque en tu PC puede requerir pequeños ajustes.
- Las skins se cargan desde minotar.net por el nick; si el nick no existe en Mojang, se ve la skin por defecto o ninguna.

## Logo e icono

- `renderer/images/logo.png`: logo que se ve en la animación de inicio y en la barra superior (fondo transparente, se muestra sobre una ficha blanca).
- `build/icon.png`: icono de la aplicación (ventana e instalador). Si cambias el logo, reemplaza ambos archivos.
- El nombre del launcher se cambia en `config/launcher.config.json` (`launcherName`). Si lo escribes como "Nombre - Subtítulo", se muestra en dos líneas.

## Guía rápida: dónde cambio cada cosa

### Evento actual (título, frase e imagen de portada)
Archivo `data/manifest.json`, bloque `event`:

```
"event": {
  "name": "Torneo de Halloween",
  "tagline": "Sobrevive tres noches y llévate el premio.",
  "image": "images/halloween.png"
}
```

- Sube la imagen a la carpeta `data/images/` del repositorio (recomendado 1600 x 600 px) y escribe su ruta en `image`. También puedes usar un enlace `https://` completo. Si lo dejas vacío, se usa el paisaje por defecto. Los jugadores la ven al abrir el launcher, sin reinstalar.
- La versión de Minecraft y Fabric están en el mismo archivo (`minecraftVersion`, `loader`). La IP del servidor no: va dentro del modpack (`servers.dat`), el launcher la usa para "Entrar directo" y para el estado del servidor, y nunca la muestra (también se oculta en la consola).

### Modpack del evento (mods)
1. Crea la carpeta `mods-evento/` dentro del proyecto y copia ahí todos los `.jar` del evento (deben ser de Fabric y de la misma versión de Minecraft).
2. Sube esos mismos `.jar` a un lugar con enlace de descarga directa. Lo más sencillo es un **Release de GitHub** (gratis, hasta 2 GB por archivo): crea un release con una etiqueta como `evento-1` y adjunta los `.jar`. **Marca la casilla "Set as a pre-release"**: así el actualizador del launcher no lo confunde con una versión del programa. La etiqueta no debe empezar con `v`, para que no se compile un instalador.
3. Ejecuta el comando con la dirección base de ese release:

```
npm run mods -- https://github.com/TU-EQUIPO/TU-REPO/releases/download/evento-1
```

Esto escribe automáticamente nombre, enlace y `sha1` de cada mod en `data/manifest.json`. Sube ese archivo a GitHub y, al abrir el launcher o pulsar Jugar, cada jugador descarga lo que falte y actualiza lo que cambie. Solo se aceptan enlaces `https` y archivos `.jar`.

Para el siguiente evento, vacía `mods-evento/`, copia los nuevos `.jar`, sube un release nuevo (`evento-2`) y vuelve a ejecutar el comando. Los mods del evento anterior se borran solos de la carpeta del jugador.

Este sistema instala solo mods (`.jar`). Configuraciones (`config/`), shaders y paquetes de recursos aún no se instalan automáticamente.

### Historial de eventos (título, descripción e imagen)
Archivo `data/events.json`. Cada evento es un bloque; copia uno y cambia los datos:

```
{
  "name": "Torneo de Halloween",
  "date": "2026-10-31",
  "image": "images/halloween-torneo.png",
  "description": "Tres noches de supervivencia con 40 jugadores.",
  "participants": 40,
  "winners": ["NickDelGanador"],
  "roster": [ { "nick": "Jugador1", "links": [ { "name": "Twitch", "url": "https://twitch.tv/jugador1" } ] } ],
  "collabs": [ { "nick": "OtroCreador", "role": "Mapa", "links": [ { "name": "YouTube", "url": "https://youtube.com/@otro" } ] } ]
}
```

- `roster` (participantes con nombre) y `collabs` (personas con las que Nova PX colaboró) son opcionales; cada uno muestra su skin, un texto (`role`) y enlaces `https`. Se editan en **Admin → Eventos**.

- `image` es opcional (recomendado 1280 x 720 px, formato 16:9). Sube el archivo a `data/images/` del repositorio.
- Se ordenan solos por fecha, del más reciente al más antiguo. Usa siempre el formato `AAAA-MM-DD`.
- Cada bloque va separado por coma, menos el último. Si el launcher muestra "No se pudo cargar el historial", casi siempre falta o sobra una coma.

### Equipo
Archivo `data/team.json`:

```
{ "nick": "TuNickDeMinecraft", "role": "Desarrollo de mods",
  "name": "Nombre real", "bio": "Presentación corta", "avatar": "images/mi-foto.png",
  "links": [ { "name": "Instagram", "url": "https://instagram.com/tu_usuario" } ] }
```

`name`, `bio`, `avatar` (foto que no es de Minecraft) y `links` (solo `https`, hasta 6) son opcionales. Al hacer clic en una persona el launcher abre su perfil con todo eso. Se editan sin tocar el archivo en **Admin → Equipo → Perfil y enlaces**.

La skin y el modelo 3D salen solos a partir del `nick` (debe existir como cuenta premium para ver su skin real; si no, se ve la de Steve). Para agregar a alguien, copia una línea; para quitar a alguien, bórrala.

### Noticias
Archivo `data/news.json`, con `title`, `date` y `text`.

### Cuándo se ven los cambios de contenido
- Los cambios en `data/` (textos, imágenes, mods, servidor) se ven al abrir el launcher. GitHub guarda una copia temporal de unos 5 minutos, así que puede tardar un poco en reflejarse.
- Si pruebas el launcher en tu computadora con `npm start`, también lee de GitHub. Para probar cambios sin subirlos, deja `remoteBase` vacío en `config/launcher.config.json` (entonces usa los archivos de la carpeta `data/` local, y las imágenes se buscan en `renderer/images/`).

## Ideas para la siguiente versión

Skins para no premium (CustomSkinLoader), instalar Java automáticamente, soporte NeoForge y Quilt, carpeta separada por modpack, selector de eventos (varios modpacks a la vez), instalar configuraciones y shaders del modpack, y estadísticas de jugadores en el historial.


## Panel administrador: cambiar el launcher sin reinstalar

Con el modo administrador activo, la pestaña **Admin** tiene estas secciones (todo se publica en `data/` de GitHub y llega a los jugadores al abrir el launcher):

- **Apariencia:** nombre y subtítulo, tema, temporada, color principal y mensaje de bienvenida. Mientras editas ves el cambio en tu propio launcher (*vista previa en vivo*); hasta pulsar **Publicar cambios** nadie más lo ve. Un jugador que elige su propio tema no se ve afectado.
- **Ajustes:** RAM por defecto, enlaces (Discord, X, YouTube, web) y funciones que se pueden apagar (no premium, importar modpacks, contador).
- **Control:** anuncio global (franja arriba para todos), modo mantenimiento (nadie puede jugar; el administrador sí, para probar) y versión mínima del launcher.
- **Recomendados:** la lista de *Modpacks → Explorar*, ordenable arrastrando.
- **Estado:** versión, mantenimiento, servidor y últimos cambios.
- **Homenaje (Equipo):** en la fila de una persona marca 🕊 y escribe años y un mensaje; se muestra arriba de todo en la pestaña Equipo en una tarjeta especial.
- **Equipo, Noticias y Eventos:** se ordenan arrastrando el asa ⠿ (en Eventos el orden se publica al soltar).

**Deshacer y borradores.** Cada sección tiene **Historial**: lista las versiones publicadas y permite restaurar una (se publica como un cambio nuevo). El botón **Deshacer** vuelve a lo último publicado. Lo que editas se guarda como borrador en tu equipo: si cierras el launcher sin publicar, al volver te ofrece recuperarlo.

Todo lo remoto se valida al leer y al guardar (solo enlaces https, colores válidos, textos acotados). La configuración está en `data/launcher.json`.
