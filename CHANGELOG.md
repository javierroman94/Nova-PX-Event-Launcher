# Historial de cambios

Todas las versiones se publican en [Releases](https://github.com/javierroman94/Nova-PX-Event-Launcher/releases).

## 1.2.17
- Pexy queda oculto por ahora: el launcher vuelve a lo esencial.
- Nuevo en el panel de administración: el dueño puede ocultar o mostrar secciones del launcher (modpacks, eventos, amigos, skins, versiones, capturas, estadísticas, consola, novedades y Pexy). Ajustes siempre queda visible y solo el dueño puede cambiar estas casillas.
- Seguridad: se actualizó una librería del sistema de actualizaciones por un aviso de seguridad.

## 1.2.16
- Editor de skins: en Skins → «Editar…» pintas sobre la plantilla y el muñeco 3D cambia al instante. Trae lápiz, borrador, cubeta, cuentagotas, espejo, deshacer, colores recientes y modelo Default o Slim, y la skin se aplica, se guarda en tu lista o se exporta como PNG.
- Cuando el juego se cierra con error, cada causa trae su botón para arreglarla: ajustar la memoria (la del perfil si tiene la suya), elegir Java, reparar el perfil o la instalación, abrir la carpeta del perfil o volver a intentar.
- Sonidos de aviso en Ajustes → Notificaciones: elige el sonido de una descarga terminada, un mensaje de un amigo y un amigo que se conecta. Hay seis tonos propios, «Sin sonido» o tu propio audio (se usan sus primeros 10 segundos). El aviso de Windows ya no suena dos veces.
- Ajustes recomienda la RAM según tu equipo y el selector de versiones muestra mejores portadas.
- Los botones de minimizar, maximizar y cerrar toman el color del tema, Cuenta ya no muestra el panel del banner cuando tienes sesión, y un nick sin skin se ve con Steve.
- Por dentro: el código principal se ordenó en módulos (administrador, servidores, modpacks, instancias y skins) sin cambiar lo que hace, y el README explica la estructura y cómo se publica.

## 1.2.15
- Rediseño del launcher: el menú lateral se ordena en Jugar, Tú y tus amigos, «Más» y Sistema, y el inicio de sesión ocupa toda la ventana con el banner de Nova PX.
- Ya no está la barra de abajo con las teclas 1-9: el avance de las descargas y de «Preparando…» se ve en el botón de descargas de arriba.
- Inicio con «Seguir jugando» y «Vuelve a donde lo dejaste», botón «Gestionar» y tarjeta para crear un modpack en la biblioteca.
- Versiones con «Lanzamientos» y «Con versiones de prueba», y etiqueta «Instalada» en lo que ya tienes.
- Skins: élitros, segunda capa por partes, animaciones de caminar y saludar, y las skins oficiales de Minecraft leídas de tu juego instalado.
- Eventos junta Evento actual, Historial y Equipo con pestañas. En Explorar salen primero las versiones de tus partidas.
- Ajustes nuevos: página al abrir el launcher, consola al jugar, sonido al terminar una descarga, silencio mientras juegas y aceleración por hardware. «Inicio y bandeja» y «Descargas» ya se pueden abrir.
- La consola muestra cuántos avisos y errores hay.
- Ventana compacta para tener junto al juego, desde el pie del menú o la bandeja.
- Accesos directos de partidas en el escritorio, control con mando, datapacks por mundo y mejor aplicación de cambios compartidos de un modpack.

## 1.2.14
- Los cuartos de la casa de mascotas ahora están hechos de bloques en 3D pixelado, al estilo Minecraft.
- Nueva comida en pixel art: manzana, sandía, filete, pollo asado, pan, pastel, galleta, tarta de calabaza, manzana dorada y más. Lo que ya tenías en la despensa pasa a su equivalente nuevo.
- La mesa de la cocina, la cama, la lámpara, la ducha y el váter también tienen forma de bloque.

## 1.2.13
- Inicio con portada de Nova PX y un menú lateral ordenado en Jugar, Tu perfil, Comunidad y Sistema.
- Pexy vuelve a la casa de mascotas: puedes adoptarlo junto al perro y el gato.
- Las mascotas ahora tienen estilo Minecraft, hechas de bloques y píxeles.
- Cuentan chistes, te asustan, se enojan si las molestas y puedes agarrarlas y lanzarlas con el mouse.

## 1.2.12
- La casa de mascotas se renueva: ahora adoptas un perro o un gato en 3D, le pones nombre y lo cuidas en habitaciones ilustradas (sala, cocina, baño, dormitorio, juegos y armario).
- Reacciona según dónde lo toques, tiene lámpara en el dormitorio y un mercado con categorías y saldo a la vista.
- La casa nueva empieza desde el nivel 1, con cero monedas y experiencia, y con su propia tabla de récords entre amigos. La partida anterior no se borra.

## 1.2.11
- Biblioteca de modpacks con búsqueda, filtros, perfiles fijados y vistas de lista y cuadrícula. El catálogo y la ficha de cada instancia también se renovaron.
- Interfaz del launcher renovada, incluidas las ventanas flotantes y los accesos de la barra superior.
- Servidores con búsqueda y filtros. Versiones con filtros, detalles y portadas oficiales de Mojang cuando están disponibles.
- Selección de temas simplificada en Ajustes.
- Las actualizaciones de mods de eventos públicos conservan los archivos instalados si se interrumpe la descarga. Se reforzó la validación de firmas cuando está configurada como obligatoria.

## 1.2.10
- En Versiones aparecen ahora 1.7.10, 1.8.9 y 1.12.2 con los loaders Nova y Fabric (Legacy Fabric). Nova Client en esas versiones es experimental: menú, HUD y pantalla de inicio, sin Sodium ni Iris.

## 1.2.9
- Búsqueda rápida (Ctrl + K) más completa: además de páginas y modpacks, encuentra cada sección de Ajustes y la abre directamente, también con el launcher en otro idioma.
- Nuevo centro de avisos en la campana: historial de la sesión (hasta 50 avisos), filtros por errores, advertencias e información, contador de no leídos, botón para borrar el historial y acceso directo a Ajustes → Notificaciones. El historial no se guarda en el disco.
- En modo streamer, el historial de avisos también oculta tu nick.
- Arreglado: abrir una sección de Ajustes desde la búsqueda con Enter la cerraba al instante.
- Arreglado: las tarjetas del resumen de Ajustes no abrían su sección con el launcher en otro idioma.

## 1.2.8
- El launcher puede instalar Fabric en versiones antiguas de Minecraft (1.7.10, 1.8.9, 1.12.2…) mediante Legacy Fabric, además de las versiones modernas.
- Si el perfil fija una versión de Fabric ya instalada, se reutiliza sin consultar la red.
- Nova Client añade soporte experimental para 1.7.10, 1.8.9 y 1.12.2: menú, HUD y pantalla de inicio. Aún sin pruebas amplias en Windows.

## 1.2.7
- La casa de Pexy, renovada a pantalla completa: Pexy ahora es un panda 3D que respira, parpadea, te sigue con la mirada y reacciona según dónde lo toques.
- Habitaciones propias: en la cocina le das de comer arrastrando la comida hasta su boca (o con el teclado), en el baño lo enjabonas con espuma y burbujas, y en el dormitorio apagas la luz para que recupere energía.
- Mercado con 6 categorías de comida, armario con gorra, sombrero, corona, lazo, gafas, bufanda y sudaderas de colores, y un camino de niveles del 1 al 20 con un regalo cada 3 niveles.
- La primera vez le pones nombre a tu panda. Tus monedas, experiencia, accesorios, récords y misión diaria se conservan.
- En equipos sin aceleración 3D, Pexy se muestra en versión dibujada.

## 1.2.6
- Vuelve Pexy con su propia casa (pestaña «Pexy»): cinco habitaciones para darle de comer, dormir, bañarlo y jugar con él, con hambre, energía, cariño e higiene que bajan con el tiempo.
- Ocho minijuegos con tres dificultades, experiencia, niveles, monedas, misión diaria (3 partidas con puntos = 30 monedas) y una tienda de accesorios y decoraciones para la casa.
- Clasificación de récords con tus amigos: ves tus mejores marcas y las de tus amigos en cada minijuego, y se actualiza cuando alguno mejora. Si eliminas o bloqueas a alguien, dejáis de ver vuestros récords.
- El launcher pasa a Electron 45, con las correcciones de seguridad de Chromium más recientes.
- Arreglado: el tiempo jugado de Inicio y Estadísticas no se cargaba.
- Arreglado: copiar una captura al portapapeles.

## 1.2.5
- Galería de temas renovada en Ajustes → Apariencia: buscador (sin importar tildes), filtros Nova, Minimalistas, Creativos y Retro, contador de temas y marca en el tema activo. Se maneja también con el teclado.
- Decoraciones de temporada más vistosas (Navidad, Halloween, Año Nuevo, San Valentín, Carnaval, Día de la Madre y 10 de Agosto) sin tapar la barra ni el nombre del launcher.
- Interfaz principal renovada: barra lateral, barra superior, portada, panel de JUGAR, perfil y tarjetas. En ventanas bajas la barra lateral se compacta para que se vean todas las secciones.
- Si Windows tiene activado «reducir movimiento», el launcher quita partículas y transiciones, y lo sigue al momento si lo cambias.
- Textos nuevos traducidos a todos los idiomas.

## 1.2.4
- Nuevo botón «Cerrar Minecraft» en la pantalla de juego: si el juego se queda colgado (por ejemplo en la pantalla de carga), lo cierras desde el launcher y se libera el modpack.
- Ahora puedes instalar mods, texturas y shaders (desde Modrinth o archivos tuyos) con Minecraft abierto, sin cerrarlo. El mod se activa la próxima vez que inicies el juego; las texturas y los shaders se eligen desde las opciones del juego.
- Quitar, desactivar y actualizar contenido sigue necesitando el juego cerrado.

## 1.2.3
- Si Nova Client no se puede instalar en un perfil, el launcher ahora dice por qué (sin versión para esa Minecraft, huella o firma sin verificar, o falta de conexión) y lo anota en la consola.
- Textos más honestos: se quitan las promesas de «muchos más FPS».

## 1.2.2
- Capas propias: en Administración → Capas el administrador dibuja una capa o sube una imagen y elige quién la puede usar (todos, una lista de jugadores o nadie).
- Las capas exclusivas aparecen en Skins → Capas de Nova, en «Exclusivas», solo para quien tiene acceso.

## 1.2.1
- Pexy se va del launcher: ya no aparece el panda en pantalla, su ventana, su chat ni su botón en la barra.
- Los avisos de amigos y el recordatorio de eventos siguen igual, ahora con el logo de Nova PX.

## 1.2.0
- Estadísticas: nueva pestaña con tu racha de días seguidos jugando, la mejor racha, el tiempo total, tus partidas y gráficos por día, por hora y por día de la semana.
- Liberar espacio (Ajustes → Archivos del juego): muestra lo que ya no se usa y lo borra si lo confirmas. Incluye mods de eventos pasados, registros viejos, perfiles borrados y la caché de imágenes.
- Chats de grupo en Amigos: hasta 16 personas. Puedes sumar a tus amigos, cambiarle el nombre al grupo y salir cuando quieras.
- Armario de capas de Nova (Skins): colección Nova, capas de temporada que solo se consiguen en su fecha y una capa por cada evento que juegas. Tus amigos la ven en tu perfil.
- Usa tu mismo nick en otro PC o laptop con un código de 8 letras, desde Amigos → «Vincular otro PC».
- Nova Client suma mods nuevos: comparte tu mundo con amigos por internet (e4mc), chat de voz (Simple Voice Chat), soporte para mando (Controlify) y HUD con FPS y coordenadas, BetterF3, AppleSkin y Jade.
- Nueva versión para Mac (Apple y procesadores Intel). En Mac las actualizaciones se bajan desde la web.

## 1.0.198
- Si el juego se cierra con error, el launcher ahora explica más causas: archivo dañado, fallo fuera de Java (driver gráfico u overlay), mod que no encaja con la versión y cierre demasiado lento.

## 1.0.197
- Nuevo modo Rendimiento de Nova (distancia 6, simulación 5) y el diálogo «¿Cómo vas a jugar?» ya no se corta.
- Consola: el botón Copiar funciona (copia desde Electron) y el texto del registro se puede seleccionar.
- Una sola barra de descarga (la de abajo) y la barra inferior queda fija abajo, también en Amigos.
- Verificar nick: ahora dice el motivo real cuando falla (por ejemplo, tiempo de espera con Mojang).

## 1.0.196
- Nuevo Inicio: «Tus partidas» muestra tus perfiles con su portada y el tiempo que jugaste en cada uno (últimas dos semanas y total).
- Barra de abajo en todo el launcher: tus 9 últimos perfiles como en la barra de Minecraft (teclas 1 a 9 para elegir y Enter para jugar), lo que se está descargando y tus amigos conectados con sus mensajes.
- Pexy te avisa: los mensajes, solicitudes e invitaciones de amigos salen con Pexy y un botón para responder o ver.
- Amigos: accesos rápidos de chat arriba, grupos con contador y los que están jugando destacados. En tu tarjeta ya sale tu propia cabeza (antes podía salir la de otro jugador).
- Nova PX se abre al iniciar Windows y, al cerrar la ventana, sigue junto al reloj para avisarte de amigos y eventos. Se puede apagar en Ajustes → Inicio y bandeja.
- Microsoft Store: arreglado el paquete que Microsoft rechazaba; desde esta versión la Store también recibe las actualizaciones.
- Precarga del evento: el botón «Precargar ahora» baja Minecraft, el loader y los mods antes de que empiece, y el launcher lo hace solo 3 días antes. El día del evento se entra al instante.
- Recordatorio: Pexy y Windows te avisan 1 hora y 15 minutos antes del evento y cuando empieza, con un botón para entrar.
- Inscripción al evento desde el launcher, con cupo («23 de 64 lugares ocupados»). Los administradores ven la lista de inscritos.
- Estado del servidor junto a Jugar (en línea, jugadores y ping). Si el servidor está apagado, te avisa antes de abrir el juego.
- Insignias: cada evento que juegas te da una insignia que ven tus amigos en Amigos y en tu perfil.
- Clasificación de cada evento en el historial (puestos y detalle).
- Servidores recomendados en Inicio, con jugadores, ping y botón para entrar con uno de tus perfiles.
- Reparar perfil: revisa los archivos de un modpack, vuelve a bajar los que falten o estén dañados y aparta los .jar rotos.
- Deshacer actualización: si actualizas mods y algo se rompe, vuelves a la versión de antes con un clic.
- Límite de velocidad de descarga en Ajustes → Descargas, para no dejar sin internet al resto de la casa.

## 1.0.195
- Arreglo: en el tema Nova los botones principales («Aceptar», «Agregar», «Crear party», «Guardar»…) se veían transparentes y casi no se leían. Ya vuelven a tener su color.

## 1.0.194
- Pexy en 3D: el panda ahora es un modelo 3D que camina, corre, baila, come, duerme y parpadea según lo que hace y cómo se siente. Puedes elegir su diseño en el armario: Rosa (el original) o Sudadera (blanco y negro con sudadera morada). Los accesorios se le ven puestos.
- Pexy tiene felicidad y una personalidad propia (juguetón, glotón, dormilón o cariñoso) que le hace disfrutar más una acción. La experiencia que da cada día tiene un tope, para que no se pueda subir de nivel solo con clics.
- Cuatro minijuegos con Pexy 3D: Lluvia de estrellas (nuevo), Bambú saltarín, Memoria y Carrera. Se juegan también con el teclado.
- Estilo visual más pulido: bordes, sombras y botones más uniformes en todo el launcher. Si tienes activada la opción de reducir animaciones, se respeta.
- Desde esta versión el launcher también se envía a Microsoft Store.

## 1.0.193
- Evento: el «logo» ahora es el título en imagen. Reemplaza al nombre en grande del evento (por ejemplo «Murder Mistery»), con un control de tamaño en Administración, y la descripción queda debajo sin taparse. Ya no se muestra a la derecha de la portada.
- Amigos: las cabezas de los jugadores ya no tapan el texto de abajo y el botón «Agregar» muestra su texto dentro.

## 1.0.192
- Los modos PvP y Clásico también se cambian dentro del juego: en el menú de Nova Client (Shift derecho) hay dos interruptores, y encender uno apaga el otro y ajusta los gráficos al momento (Nova Client 0.6.1). El launcher marca el modo que elegiste para que el menú lo muestre.

## 1.0.191
- Modos Clásico y PvP: la primera vez que juegas un perfil Nova eliges cómo vas a jugar. Clásico trae gráficos según tu PC, animaciones suaves, coordenadas y el texture pack Nova; PvP va a lo máximo de FPS (sin nubes, sombras ni balanceo de cámara) con CPS y teclas en pantalla. Se cambia desde el perfil.

## 1.0.190
- Loader Nova: los perfiles Nova instalan una lista fija de mods de rendimiento probados entre sí para cada versión de Minecraft (36 versiones), cada archivo verificado con su huella. Se renueva sola cada semana.
- «Actualizar Nova» en un clic: cada perfil Nova muestra su versión de Nova y avisa cuando hay una nueva. Solo cambia los mods que puso Nova; los tuyos se quedan.
- Gráficos ajustados a tu PC la primera vez que abres un perfil Nova (bajo, medio o alto según RAM, procesador y tarjeta de video).
- Nova Client 0.6.0: la ventana se llama «Nova PX · Minecraft…», F3 muestra «nova», animaciones suaves del jugador y texture pack Nova.

## 1.0.189
- Nueva sección Amigos: lista por estado (jugando, en línea, ausentes, desconectados), búsqueda y aviso con número en la barra lateral.
- Todo en tiempo real: mensajes, solicitudes, invitaciones y conexiones llegan al instante, con aviso del sistema si el launcher está en segundo plano.
- Invitar a jugar: tu amigo recibe «Unirme» y entra a tu evento o a tu perfil (se le instala con un código y entra a tu servidor).
- Party de hasta 8 amigos con líder, invitaciones y «Jugar juntos».
- Estados: Disponible, Ausente (también automático tras 10 min sin usar la PC), No molestar e Invisible, más un mensaje propio.
- Chat mejorado: «escribiendo…», «Visto», emojis, enlaces que se abren en el navegador y mensajes más largos.
- Bloquear y silenciar amigos, y límites contra el spam.
- Nick verificado con la cuenta premium: el dueño real recupera su nick y nadie más puede usarlo.

## 1.0.188
- Más rápido y ligero: el muñeco 3D de Inicio y los efectos se pausan mientras juegas, el launcher abre antes y la intro completa sale solo la primera vez del día.
- Modo rendimiento en un clic (Modpacks → tu perfil → Contenido): instala Sodium, Lithium, FerriteCore, ModernFix y EntityCulling (Embeddium en Forge) y ajusta la RAM a tu PC.
- Aviso de actualizaciones de mods en la biblioteca y botón «Actualizar todo»; las actualizaciones bajan varias a la vez.
- Nueva sección Capturas: todas tus capturas de todos los perfiles, con visor grande, copiar, guardar y borrar (a la papelera).
- Pestaña Servidores en cada perfil: ping real desde tu PC, jugadores en línea, mensaje del servidor y botón «Jugar aquí».
- Compartir un modpack con un código corto (NPX-XXXXXXX) y «Usar código» en la biblioteca para importarlo.
- Tarjeta de perfil de tus amigos: skin, qué están jugando y sus horas jugadas (se puede ocultar en Ajustes).
- Copias automáticas de tus mundos al jugar (se guardan las 3 últimas de cada mundo).
- Descargas en paralelo con reintentos: los mods del evento, los .novapx y los archivos del juego bajan más rápido.
- Entrar directo al servidor ahora funciona también en Minecraft 1.20 o más nuevo.

## 1.0.187
- Inicio rediseñado: portada enmarcada con brillo del tema, saludo y botón de evento sobre la imagen.
- Pulido general de la interfaz: barras finas, foco visible, botones con brillo y entrada suave de pestañas.
- Dos temas nuevos en Ajustes → Apariencia: Windows XP y Windows 7 Aero.
- Sonidos renovados (más limpios y con eco suave), avisos ok/info/error en todos los temas y sonidos clásicos propios para XP y Windows 7.

## 1.0.186
- Editar el evento publicado (nombre, descripción, imágenes o patrocinadores) y guardar ahora actualiza también la pestaña Evento.

## 1.0.185
- Eventos guardados: tarjetas rediseñadas, con banner, insignia de estado y una acción principal.
- Publicar o finalizar un evento se refleja al instante en el panel (antes podía mostrar el estado anterior).
- Lo que publica otro administrador se ve en menos de un minuto (antes hasta 5 minutos).

## 1.0.184
- Inicio: la portada de NovaPX ocupa todo el ancho y cerca del 65 % del alto visible, se ve completa en cualquier resolución y se va al bajar.
- Modpacks: textos más generales al instalar y en los ajustes de Java, sin detalles internos.

## 1.0.183
- La vista previa del editor de eventos es una copia de la pestaña Evento (portada, logo, textos, datos y patrocinadores), para acomodar texto e imágenes.

## 1.0.182
- Ajustes se abre como una capa sobre toda la ventana, también encima del menú lateral.
- La portada de Inicio se reduce al 60 % y usa la imagen de mayor calidad.
- Eventos guardados se pueden ver como lista o como tarjetas.
- Panel de administrador: Usuarios separa en línea y desconectados, con contador (requiere el Worker actualizado).

## 1.0.181
- Las fotos de Hosting, Patrocinadores y Créditos salen redondas, y el recortador las acomoda con un círculo.
- La portada de Inicio es siempre la imagen fija de NovaPX a pantalla completa.
- Texto del evento: la descripción admite 220 caracteres y el nombre 60, en una sola línea, con contadores en el editor. La cabecera recorta lo que sobre y deja espacio sobre el panel de Jugar.

## 1.0.180
- Ajustes se abre como ventana superpuesta sobre la pantalla actual (se cierra con Cerrar, Esc o pulsando fuera).
- Administrador: permisos rediseñados, con rol en dos opciones e interruptores por permiso. Al elegir Moderador se aplican sus permisos, y si falla el guardado (por ejemplo sin llave de firma) sale un aviso visible.
- Inicio: nueva portada de bienvenida cuando no hay imagen de evento.
- Al jugar, todos los loaders abren la consola en vivo; la pantalla de carga queda solo para Nova Client.
- El recortador de imágenes muestra la imagen entera con un marco de la proporción real de cada sitio, y guías de otros sitios donde sale la misma imagen. El icono de modpack también se acomoda.

## 1.0.179
- Administrador: Eventos se rehace en tres pantallas. Lista con el banner de cada evento de fondo, insignia ACTIVO y botón Publicar; configuración con vista previa para los jugadores.
- Publicar un evento ahora o programarlo para una fecha: los jugadores lo ven como Próximamente con cuenta atrás y se abre solo a la hora.

## 1.0.178
- Administrador: la pestaña Eventos ahora es una biblioteca con una tarjeta por evento. Cada una guarda información, fecha, banner, logo, patrocinadores y modpack, y se puede crear, editar, duplicar, eliminar y publicar.
- Administrador: roles y permisos por persona (Dueño, Administrador y Moderador, más casillas sueltas). Cada acción del panel comprueba el permiso y las pestañas sin permiso se ocultan.
- Administrador: se quita el selector rápido de estado del encabezado; el estado se cambia en los datos del evento. La pestaña de eventos pasados se llama Historial.
- Un evento finalizado deja de verse en Inicio y en la pestaña Evento (queda en el Historial).
- Seguridad: la lista de administradores ahora va firmada.

## 1.0.177
- Seguridad: los tokens ya no aparecen en la consola ni en los informes, y los informes de eventos protegidos se sellan con una llave pública.
- Seguridad: los datos de eventos, plugins, modpacks recomendados y ajustes van firmados; el launcher rechaza lo que no esté firmado por el administrador. Para publicar, el administrador importa su llave de firma en Ajustes.
- Seguridad: los eventos nuevos usan un cifrado más fuerte (los antiguos siguen funcionando) y todo mod necesita su huella para instalarse.
- Seguridad: las ventanas no pueden navegar fuera del launcher y los canales internos solo atienden a las páginas propias.
- Servidor del contador: límite de peticiones por IP y bloqueo tras intentos fallidos de la clave de administrador.

## 1.0.176
- Administrador: los patrocinadores y los créditos ahora pueden llevar skin de Minecraft (usuario premium o skin PNG). Si no tienen logo, se muestra su cabeza 3D.

## 1.0.175
- Administrador: la contraseña de instalación ahora se puede ver (ojo), comprobar contra la del evento publicado, generar una nueva segura, copiar y, si quieres, recordar cifrada en este equipo.
- Pexy más didáctico: dice qué necesita y el botón que toca se ilumina, cada botón explica su efecto, la comida y el jabón se arrastran directo sobre Pexy dentro de la ventana, tocarlo lo acaricia y hay una mini guía con el botón ?.
- Pexy sin tiempos de espera, como Talking Tom: si la barra está llena ya no quiere más y no suma puntos.

## 1.0.174
- Modpacks: los mods bloqueados por su autor que bajas a mano ya cuentan como parte del modpack (antes aparecían como "contenido extra tuyo", también tras actualizar). Al actualizar, lo que el modpack vuelve a traer sigue protegido y no pasa a ser tuyo.
- Menú lateral: el logo y el nombre de Nova PX quedan centrados.

## 1.0.173
- Pexy es ahora la mascota oficial: se le puede agarrar y lanzar, tiene reacción a las cosquillas, y una bandeja para darle de comer (frutas) y bañarlo (jabón) arrastrando hasta él.
- Ventana de Pexy rediseñada, y el perfil de abajo a la izquierda pasa a ser la ventana de la mascota. Control de volumen para los sonidos.
- 3 minijuegos nuevos con Pexy. Las frutas también cuentan dentro del minijuego.
- Mobs en 3D que deambulan por el launcher, pacíficos y hostiles. La intro ya no se repite.
- Sonidos propios para los temas Nether, End, Sakura, Cyberpunk y Synthwave.
- Versiones / crear instancia: los iconos oficiales de Fabric, Quilt, NeoForge y Forge reemplazan a los dibujos.
- Mundos: nueva pestaña con buscador, orden, ícono (bloque de pasto si no tiene), versión, modo, peso y última vez jugado. Ahora se pueden importar mundos de otros launchers (Minecraft oficial, Prism, MultiMC, ATLauncher, Modrinth, CurseForge, GDLauncher), de un .zip o de una carpeta.
- Si el juego se cierra con error o al instante, la Consola muestra lo último que escribió Minecraft.
- Mejoras internas: revisión automática del código (ESLint), prueba de arranque y código dividido en módulos, sin cambiar lo que hace el launcher.

## 1.0.172
- Archivos bloqueados por su autor (CurseForge): el launcher detecta en Descargas los que bajas y los mueve solo a la carpeta de mods.

## 1.0.171
- Versiones / crear instancia: cada loader muestra su propio icono (Nova con el logo de NovaPX, Fabric, Quilt, NeoForge, Forge, OptiFine y Vanilla con un bloque de pasto) en lugar de un emoji cualquiera.

## 1.0.170
- Inicio: la portada de NovaPX queda siempre arriba y ocupa todo el ancho y alto visible (desde el menú hasta el borde derecho). Muestra la imagen del evento o, si no hay, el logo de NovaPX; arriba a la izquierda «Bienvenido» y abajo a la derecha «Próximo evento», que lleva a la pestaña Evento. Jugar, Continuar y lo demás quedan debajo y la portada se va al bajar.
- Modpacks: la pantalla de carga de un modpack muestra su propia portada (o la de su versión de Minecraft) en lugar del logo del evento.

## 1.0.169
- Instancias: los perfiles nuevos (también los Nova) usan el fondo vanilla de su versión de Minecraft en lugar del fondo de Nova.

## 1.0.168
- Intro: por ahora va sin audio (solo la animación); se oculta la opción de sonido en Ajustes.
- Inicio · Comunidad: Discord, X y el sitio web ya no muestran el subtítulo con el dominio; el título queda centrado.

## 1.0.167
- Eventos protegidos: si el launcher se cerró a la fuerza, al abrir limpia los mods sueltos del evento (solo si hay copia cifrada para restaurarlos).
- Seguridad: tope de 1,5 GB por archivo descargado.

## 1.0.166
- Admin: la fecha de inicio del evento muestra la zona horaria de tu PC y avisa que cada jugador la ve en su hora local.
- Intro: se silencia el tramo donde suena la voz (se conservan los efectos de antes y después).

## 1.0.165
- Eventos protegidos: los mods se guardan en disco con nombres neutros (no se ven los nombres reales en la carpeta mods).
- Eventos protegidos: al cerrar el juego se borran los mods y la config de la carpeta del evento; quedan solo cifrados en una caché y se restauran al abrir (sin descargar ni pedir la clave otra vez).

## 1.0.164
- Seguridad: los modpacks importados (.novapx) ya no pueden traer ruta de Java propia ni argumentos que ejecuten código; se niegan los permisos del navegador interno; la config del evento exige https.

## 1.0.163
- Novedades y soporte: por ahora solo visible para administradores (pestaña, ayuda, aviso tras actualizar).
- La ventana de contraseña del evento queda siempre por encima de la pantalla de carga.

## 1.0.162
- Contraseña del evento: botón Ver/Ocultar y aviso de qué hacer si se olvida.

## 1.0.161
- Eventos protegidos: la contraseña se pide antes de la pantalla de carga, cada vez que hay que instalar o actualizar el evento.

## 1.0.160
- Inicio: la tarjeta del evento muestra la foto del evento, no el logo.
- Eventos protegidos: la consola oculta líneas con mods y los errores se guardan cifrados.
- Eventos protegidos: el admin publica también la carpeta config de la instancia (FancyMenu, layouts) cifrada, y los jugadores la reciben.

## 1.0.159
- Corregido: al darle Jugar al evento salía «No se pudo iniciar: Cannot read properties of null (reading 'ramGb')». El evento no tiene ajustes propios y el launcher no lo esperaba.
- Eventos protegidos: al descargar los mods ya no se muestran sus nombres (solo «Mods 120/129»), ni en los errores.

## 1.0.158
- Corregido: con el tema Nova la imagen del evento no se veía en la portada (el borde de colores la tapaba). Ahora se ve igual en todos los temas.

## 1.0.157
- Amigos y chat con diseño más limpio: filas con estado en línea/jugando/desconectado, iconos en vez de emojis, botón de quitar que aparece al pasar el cursor; el chat con burbujas más claras, cabecera ordenada y botón de cerrar bien ubicado.

## 1.0.156
- Diseño más sobrio: barra lateral con grupos en texto normal, selección discreta, línea separadora y cuenta abajo; Inicio con portada limpia (nombre, versión, botón Jugar y evento), títulos de sección simples, listas y tarjetas con bordes finos y sin brillos. El huevo de la mascota queda centrado.
- Evento próximamente: en lugar del botón apagado, la portada muestra una cuenta atrás grande (días, horas, minutos y segundos), la fecha de inicio y un aviso de que Jugar se activa al empezar.

## 1.0.155
- Administrador: al finalizar un evento, el launcher pregunta si quieres guardarlo en el apartado Historial (no lo duplica si ya está).

## 1.0.154
- Corregido: Nova en Minecraft 26.3 no abría ("Incompatible mods"). Al cambiar Sodium para que encaje con Iris, el complemento Reese's Sodium Options pedía otra versión exacta. Ahora se revisan también los mods que dependen de Sodium: si solo falla un complemento de interfaz se quita, y los perfiles ya afectados se arreglan al abrirlos.
- Las versiones previas (beta) se comparan bien con las finales.
- Modpacks de CurseForge con mods que su autor bloquea: ahora se abre una lista con cada archivo, un botón para bajarlo desde la web y otro para abrir la carpeta de mods.
- Corregido: Nova Client no abría en Minecraft 1.15.2 a 1.19.1 ("Instala fabric-api"). En esas versiones la Fabric API se llama «fabric» y el mod pedía otro nombre. El launcher lo detecta, busca el Nova Client corregido y, si aún no existe, lo desactiva en ese perfil para que el juego abra.
- Historial: tarjetas de eventos cuadradas e iguales; el detalle muestra la imagen a todo el ancho; las cabezas de ganadores y participantes ya no tapan el nombre.
- Equipo: tarjetas centradas fila por fila y con nick, cargo y redes alineados.
- Mascota: el huevo sale solo después del asistente de bienvenida y, al romperlo, la mascota aparece sin activarla en Ajustes.

## 1.0.153
- Ajustes de la instancia completos: Instalación (desvincular y reinstalar el modpack, se conserva tu contenido extra), General (canal Release/Beta/Alpha para actualizaciones, icono grande), Java y memoria (barra de memoria, Detectar Java, variables de entorno, ↺ en cada campo), Ventana, Comandos de inicio (antes de abrir y al cerrar; nunca se exportan) y Sincronización (opciones, servidores, texturas, historial y barras creativas).
- Contenido del modpack: ventana con casillas, interruptores para activar/desactivar, filtro por estado y acciones en bloque. Lo original se puede desactivar pero no quitar.
- Pestañas nuevas: Archivos (abrir carpetas de la instancia) y Compartir (exportar).
- Contenido extra con estado vacío ilustrado y botón 🔧 a la instalación.

## 1.0.152
- Inicio en dos columnas: contenido a la izquierda y jugador, servidor y amigos a la derecha.
- Modpacks descargados: sus mods, texturas y shaders quedan protegidos y aparte ("Contenido del modpack"); lo que instales va en "Contenido extra" y no los modifica.
- "Ver contenido" abre una ventana con buscador, orden y filtros (solo lectura).
- Ajustes de la instancia: ahora es una ventana con menú lateral (General, Instalación, Java y memoria, Ventana, Cuenta), que se abre con el engranaje ⚙️.

## 1.0.151
- **Perfil Nova con los mods que usa Lunar Client**: ahora también instala MoreCulling, Ixeris, Mod Menu y Cloth Config (junto a Sodium, Lithium, Iris, FerriteCore, Fabric API y los demás). Lo que no exista para esa versión de Minecraft se salta. Se aplica a los perfiles Nova que crees de ahora en adelante.
- Las pestañas de la instancia llevan iconos.

## 1.0.150
- **Inicio con portada**: la tarjeta grande de «Última partida» ya muestra la imagen del perfil (la de Nova Client o la de su versión de Minecraft) en vez de una letra.
- **Cabecera de instancia más completa**: banner con la imagen del perfil, icono grande y cuatro cuadros de datos (última partida, Minecraft y loader, mods y tamaño).
- **Modpacks ya no te deja dentro de la última instancia**: al volver a la pestaña Modpacks desde otra, se ve la biblioteca.

## 1.0.149
- **Panel de juego como ventana**: ya no ocupa toda la pantalla; es una ventana centrada (clic fuera para ocultarla) y ahora se abre con **todos** los perfiles y el evento, no solo con los Nova. La pantalla de carga sigue a pantalla completa.
- **Nova Client sin Fabric API (error «Instala fabric-api»)**: los perfiles Nova ahora instalan Fabric API, y los que ya tenías la reciben solos antes de jugar.

## 1.0.148
- **Sodium e Iris que no se llevan (Minecraft 26.3)**: Sodium 0.9.3 salió declarando que rompe con Iris hasta 1.12.0 y la última Iris estable es la 1.11.7, así que el juego no abría («Incompatible mods found»). En los perfiles Nova, el launcher ahora revisa la pareja al crearlos y antes de jugar: prueba versiones anteriores de Sodium hasta encontrar una compatible y, si no existe ninguna, quita Iris (los shaders) y lo avisa en la consola.

## 1.0.147
- **Panel lateral de Versiones al estilo Lunar**: arriba la imagen, el título y la descripción (con «Leer más»); abajo, siempre a la vista, la versión, los loaders como iconos (el nombre sale al pasar el mouse), el estado de tu perfil y una fila con ajustes y el botón grande de jugar.

## 1.0.146
- **NeoForge 1.21.11 y 26.x**: usan el instalador oficial y se lanzan como versión propia, con los argumentos de Java que trae NeoForge (antes fallaban con `NoClassDefFoundError: cpw/mods/modlauncher/Launcher`). Forge y NeoForge dejan en la consola una línea `[Nova]` que dice qué motor se usó.

## 1.0.145
- **Actualizaciones más rápidas y automáticas**: el launcher busca nuevas versiones al abrirse, cada 10 minutos (antes 30) y cada vez que vuelves a su ventana. Si hay una, la descarga sola y te avisa con el botón de arriba; ya no hace falta buscarla a mano.

## 1.0.144
- **Forge 1.21.11 y los Forge nuevos (61.x)**: ya no usan el motor que fallaba con `NoClassDefFoundError: cpw/mods/modlauncher/Launcher`. Ahora se instalan con el instalador oficial de Forge (la primera vez tarda unos minutos) y se lanzan como versión propia.
- **Minecraft muy viejo (1.10 y anteriores, snapshots viejos)**: si `options.txt` traía un idioma moderno (como `es_ec`), el juego se cerraba con un NullPointerException; ahora se cambia a `en_US` antes de iniciar.
- Portada original de Nova Client para los perfiles Nova.
- **Pantalla de carga y panel de juego para Nova Client**: al abrir un perfil Nova aparece una pantalla completa con fondo borroso, logo, estado y barra de progreso; al arrancar Minecraft pasa sola a un panel con la consola en vivo, los datos de la instancia, el tiempo de sesión y promos propias (Discord, evento, novedades). Se oculta con Ocultar o Esc y se puede desactivar en el propio panel.

## 1.0.143
- **Portadas por defecto en tus perfiles**: los perfiles que creas (Vanilla, Fabric, Quilt, NeoForge…) sin imagen propia ahora usan la imagen oficial de su versión de Minecraft, igual que en Versiones; los snapshots usan la de su versión final. Los modpacks siguen con su propia imagen. Los perfiles **Nova** (con Nova Client) estrenan una portada original propia.

## 1.0.142
- **Tema nuevo: Vice Sunset** (Ajustes → Apariencia): atardecer neón en rosa, naranja, morado y turquesa, con sol y palmeras de fondo, cursor propio, estela de chispas y sonidos de sintetizador retro al pasar el cursor (se apagan en Ajustes).

## 1.0.141
- **Quilt ya se puede jugar**: antes el launcher decía «el loader quilt todavía no está soportado» al pulsar Jugar. Ahora prepara Quilt y abre el juego.

## 1.0.140
- **La ventana de novedades ya no sale encima de la intro**: aparece cuando termina la animación de inicio.
- **Botones de la ventana durante la intro**: minimizar, maximizar y cerrar se ven sobre el fondo blanco y vuelven a los colores del tema al terminar.

## 1.0.139
- **CurseForge en Explorar modpacks**: ya puedes buscar e instalar modpacks de CurseForge desde el launcher (junto a Modrinth y FTB). Los mods cuyo autor bloquea las descargas externas se avisan y se omiten.

## 1.0.138
- **Mods que chocan en Fabric**: si el juego no abre porque dos mods no son compatibles (por ejemplo Sodium e Iris tras una actualización), el aviso ahora dice cuáles son y qué hacer.

## 1.0.137
- **Forge 1.12.2 (RLCraft y otros)**: se descargaba el archivo equivocado de Forge y el juego abría Vanilla. Ahora usa el instalador correcto y abre con Forge y sus mods.

## 1.0.136
- **Aviso de actualización discreto**: ya no sale la franja verde grande; ahora es un botón pequeño arriba («Actualizar a …») y también está en Ajustes → Actualizaciones.
- **Logo de la barra lateral**: ya no se corta en pantallas grandes; queda siempre visible.

## 1.0.135
- **Modpacks de Forge que abrían como Vanilla** (ej. RLCraft de CurseForge): ahora se comprueba el instalador de Forge antes de jugar; si está dañado se vuelve a descargar y, si es demasiado viejo, se usa la versión recomendada de Forge para ese Minecraft. Si algo falla, se ve el motivo en la Consola en vez de abrir Vanilla sin avisar.

## 1.0.134
- **Animación de inicio completa**: el sonido ya no se corta en «Nova»; ahora suena la animación entera (~9 s) y el launcher espera a que termine.

## 1.0.133
- **Una sola pantalla de carga**: mientras suena la animación de inicio ya no se ve la animación vieja por detrás; solo vuelve si el video no puede reproducirse.
- **Panel de Versiones**: se arregló que el título, las etiquetas y la descripción quedaran tapados por la imagen.

## 1.0.132
- **Pexy y sus amigos ya no tapan el contenido**: con las mascotas activas queda una franja libre abajo para que caminen sin pisar títulos.
- **Pexy reacciona al internet**: comenta cuando se va y cuando vuelve la conexión.

## 1.0.131
- La barra superior ya no repite el nombre de usuario (sale en la tarjeta de abajo a la izquierda); arriba queda solo el avatar con su menú.

## 1.0.130
- **Quilt y NeoForge**: ya puedes crear perfiles con Quilt (desde 1.14) y NeoForge (desde 1.20.2), en Versiones y en el asistente de perfiles.
- **Versión del loader**: en los ajustes de un perfil puedes escribir la versión exacta de Fabric, Quilt, Forge o NeoForge; vacía usa la recomendada.
- **Nova Client en 1.15.2** (ahora de 1.15.2 y de 1.16.5 a 26.3).
- **Barra superior**: botón de ayuda con accesos a novedades, consola y búsqueda.
- Textos nuevos traducidos a los 7 idiomas.

## 1.0.129
- **Acceso obligatorio**: después de la animación de inicio, si no has iniciado sesión solo se ve la pantalla para entrar (Microsoft o sin premium) o elegir una cuenta guardada. Al entrar o registrarte aparece el launcher. Al cerrar sesión vuelve esa pantalla.

## 1.0.128
- **Nueva animación de inicio**: al abrir el launcher se reproduce el logo animado NOVA PX con su sonido (5 segundos). Se salta con un clic. En Ajustes > Apariencia puedes quitar el sonido o la animación completa.

## 1.0.127
- **Versiones más claras**: con Nova solo salen las versiones que ya tienen Nova Client (1.16.5 a 26.3); con Fabric, Forge y OptiFine solo las que de verdad funcionan con ese loader; con Vanilla salen todas, de la 1.0 a la más reciente.
- **Versiones de prueba**: en Vanilla hay un interruptor «Mostrar versiones de prueba» (apagado por defecto) que muestra snapshots, pre-releases y release candidates en una sección aparte, agrupados por año.
- **Panel derecho renovado**: imagen grande, etiquetas (estable/prueba, Java, Nova Client), fecha de lanzamiento, si ya tienes perfil y los loaders como tarjetas con su descripción.

## 1.0.126
- **Nova Client para Minecraft 26.x**: el perfil Nova ahora incluye el Nova Client en 26.1, 26.1.1, 26.1.2, 26.2 y 26.3 (menú con Shift derecho, FPS, CPS, teclas, zoom, coordenadas y armadura). Ya cubre de 1.16.5 a 26.3.

## 1.0.125
- **Barra superior nueva**: búsqueda rápida de páginas y modpacks (también con Ctrl+K), campana con los últimos avisos y tu cuenta con menú (cuenta, skins, ajustes, cerrar sesión).

## 1.0.124
- **OptiFine solo, sin Forge**: el perfil OptiFine baja el .jar oficial de optifine.net y, al pulsar Jugar por primera vez, ejecuta su instalador oficial sin ventana (crea una versión «<mc>-OptiFine_…»). Ya no instala Forge. Los perfiles OptiFine anteriores con Forge siguen funcionando.
- **Nova Client** disponible de 1.16.5 a 1.21.11 (ver 1.0.121).

## 1.0.123
- **Ajustes**: nuevas secciones **Discord** y **Notificaciones**, el espacio que ocupa cada carpeta del juego, la RAM libre y los extremos del deslizador de memoria, y **«Usar estos ajustes en todos mis perfiles»** para sincronizar RAM, ventana y Java.

## 1.0.122
- **Imágenes oficiales también en las versiones antiguas**: 1.12 y anteriores (hasta 1.1) usan la portada oficial de cada versión, leída en vivo de minecraft.wiki (no se guardan en Nova PX). Si una versión no tiene imagen sigue el paisaje propio.

## 1.0.121
- **Nova Client para más versiones**: ahora existe de Minecraft 1.16.5 a 1.21.11 (antes solo 1.20 en adelante). El perfil Nova lo instala solo.

## 1.0.120
- **OptiFine se instala solo**: al crear un perfil OptiFine el launcher baja el .jar oficial directamente de optifine.net y lo deja en Mods (ya no tienes que descargarlo tú). No se guarda ni se redistribuye.
- **Versiones bien ordenadas**: «Más nuevas primero» ya no mezcla 1.9 con 1.21.
- **Tarjetas sin imagen oficial**: las versiones que Mojang no ilustra ahora tienen un paisaje propio en lugar de solo un degradado.

## 1.0.119
- **Imágenes oficiales de Minecraft en «Versiones»**: cada tarjeta y el panel de la derecha muestran la imagen oficial de esa versión. Se cargan en línea del contenido que publica Mojang para su launcher y no se guardan en Nova PX; si una versión no tiene imagen (las anteriores a la 1.13) se ve el degradado de siempre.

## 1.0.118
- **Nueva página «Versiones»** (menú lateral): una tarjeta por versión de Minecraft (26, 1.21, 1.20…) con buscador y orden. A la derecha eliges la versión exacta y el loader (Nova, Fabric, Forge, OptiFine o Vanilla) y pulsas **Jugar**: si ya tienes un perfil así lo abre, y si no lo crea al momento.
- **Nuevo perfil con tarjetas grandes**: cada opción (Asistente, Instalar modpack, Importar archivo, Importar de otros launchers, Importar carpeta y Servidor de prueba) ahora es una tarjeta con icono grande.
- **Importar desde otros launchers en cuadrícula**: primero eliges el launcher (Modrinth App, CurseForge, Prism, MultiMC, ATLauncher, GDLauncher) y ves cuántos perfiles encontró de cada uno; luego marcas cuáles traer.
- **Menos tirones al jugar**: con Java 17 o más nuevo (Minecraft 1.18 en adelante) el juego usa ahora un recolector de memoria afinado y arranca con la memoria ya reservada. Si pones tus propios argumentos en Ajustes, se respetan.

## 1.0.117
- **La descarga de actualizaciones del launcher ahora va en el botón de descargas de arriba**, con su porcentaje y su historial, y ya no como una barra grande que ocupaba la pantalla. Cuando termina, solo queda el aviso para reiniciar e instalar.
- **Tus servidores de prueba se ven en la Biblioteca** (sección «Mis servidores de prueba», con un clic se abren) y el menú lateral vuelve a tener «Servidores». Antes, al crear uno no quedaba claro dónde estaba.

## 1.0.116
- **Crear instancia y servidor en un mismo cuadro, más compacto**: icono con **Subir** (tu imagen), **Aleatorio** y **Personalizar** (emoji), nombre, loader en botones y versión de Minecraft en una lista. Arriba eliges **Instancia** o **Servidor de prueba** (este último con su tipo, versión y memoria), y desde «Nuevo perfil» → «Servidor de prueba» se abre ya en ese modo.
- **Ya no se abre la ventana negra de comandos al jugar** (salía con Forge 1.16.5 y Java 8 del sistema): en Windows el juego se inicia con javaw, el mismo Java pero sin consola.

## 1.0.115
- **Servidor de prueba dentro de «Nuevo perfil»**: ahora se crea desde el cuadro de Nuevo perfil (tarjeta «Servidor de prueba»), junto a Asistente e Importar. Ya no ocupa un botón aparte en el menú lateral.
- **Ajustes del servidor rediseñados**: agrupados en tarjetas (General, Reglas del juego, Acceso, Mundo), con interruptores en vez de listas Sí/No, ayuda en cada opción y valores por defecto (antes PvP, volar, spawn, distancia y mundo salían vacíos).
- La pestaña de contenido ya no dice «mods» cuando tu servidor solo usa plugins y datapacks: se llama «Plugins y datapacks», «Mods y datapacks» según el tipo.

## 1.0.114
- **Servidores de prueba → Plugins, mods y datapacks**: ahora la lista de lo más descargado aparece sola al abrir la pestaña y al cambiar de tipo (antes había que pulsar «Buscar» y con versiones nuevas como la 26.3 salía vacía). Cada resultado muestra su icono, la tienda de donde viene y cuántas descargas tiene.
- **Más tiendas**: los plugins se buscan a la vez en **Modrinth, Hangar y SpigotMC** (solo los gratuitos que se pueden bajar directo). Los datapacks y mods siguen en Modrinth.
- **Versiones muy nuevas de Minecraft**: si todavía no hay nada marcado para tu versión, se muestra igual lo más descargado con un aviso, y al instalar se avisa si el archivo puede no ser compatible.

## 1.0.113
- **Panel de descargas**: el botón de descargas de arriba ahora abre una lista con lo que se está descargando (con barra de avance) y el **historial** de lo ya terminado (se puede borrar). La importación de instancias, la instalación de modpacks y la descarga del juego se ven ahí, ya no en un cuadro abajo a la derecha.
- **Novedades y soporte rediseñado**: cabecera con tu versión, tarjetas de ayuda (Discord, copiar reporte, guía, carpeta) y el historial con etiquetas «Nuevo» y «Arreglo»; las versiones viejas se despliegan al pulsarlas.
- **Nuevo servidor más claro**: eliges el tipo en tarjetas con una descripción (Vanilla, Paper, Purpur, Spigot, Fabric, Forge, NeoForge) y la memoria con botones rápidos.
- **Inicio más limpio**: el recuadro grande ya no usa el icono del modpack ampliado y borroso; ahora lleva un degradado con el color principal del icono.

## 1.0.112
- **Administración → Historial**: al editar un evento ya se ven los participantes con nombre que tiene guardados (por ejemplo los 64 de RubroCraft Nations) y se pueden quitar uno por uno con «Quitar». Antes esa lista estaba oculta y no se podía tocar.

## 1.0.111
- **Importar instancias muestra el avance real**: ahora dice qué instancia copia y «n de m archivos» con barra que avanza, y el launcher ya no se congela mientras copia.
- **Las instancias importadas traen su imagen**: se usa la miniatura de la instancia de CurseForge o, si no tiene, la del modpack del mismo nombre en Modrinth.
- **Perfil del equipo más ordenado**: los enlaces van de dos en dos y, si queda uno solo, se centra en lugar de quedarse pegado a la izquierda.

## 1.0.110
- **Modpacks de FTB ya se pueden instalar**: todas sus versiones salían como «descarga bloqueada» y el botón Instalar no se activaba. Era un error de la lista; ahora se eligen e instalan normal.

## 1.0.109
- **La mascota ya se ve en pantalla completa**: la ventana flotante de PX se vuelve a poner por encima del juego cada segundo, así no se queda detrás cuando Minecraft pasa a pantalla completa (F11).

## 1.0.108
- **Plugins propios con ficha**: cada plugin puede llevar imagen, descripción, información, creador (con enlace) y hasta 2 enlaces. Todo eso se ve en «Servidores → Plugins de Nova PX» aunque el plugin esté **bloqueado**; solo la descarga queda protegida hasta que se escriba la clave. En administración hay un botón **Editar** para cambiar la ficha sin volver a subir el archivo.

## 1.0.107
- **Plugins propios de Nova PX** (administración → pestaña Plugins): sube tus `.jar` y aparecen en «Servidores → Plugins, mods y datapacks» para instalarlos en un clic. Cada plugin puede ser **público** o **bloqueado**: los bloqueados se publican cifrados y solo se instalan con la contraseña de la biblioteca (el archivo público no sirve sin ella). Puedes bloquear, hacer público o quitar un plugin cuando quieras.

## 1.0.106
- **Servidores de prueba** (por ahora solo para administradores): nueva pestaña para crear un servidor en tu computadora, configurarlo, encenderlo con consola y comandos, y probarlo entrando a `localhost`. Soporta Vanilla, Paper, Purpur, Spigot, Fabric, Forge y NeoForge; descarga la versión y el Java que hagan falta. Editas `server.properties` con una lista de opciones, instalas plugins, mods y datapacks desde Modrinth, y al terminar exportas todo en un `.zip` listo para subir a tu host. El EULA lo aceptas tú.
- **Novedades y soporte**: nueva pestaña con el historial de cambios del launcher y accesos de ayuda (Discord, copiar reporte, guía para reportar errores, carpeta del juego). Tras actualizar, el launcher muestra una ventana con lo nuevo.

## 1.0.105
- **Copiar reporte** (pestaña Consola): copia un resumen corto listo para pegar en el canal de comentarios: versión, sistema, tipo de cuenta, qué se estaba jugando y las últimas 40 líneas del registro (ocultando tu usuario y recortando las líneas larguísimas). Nueva guía `docs/REPORTAR-ERRORES.md` con la plantilla para beta testers.

## 1.0.104
- **La mascota se llama Pexy**: es su nombre oficial. Cambia en los textos del launcher (charla, «Cuidar a Pexy», ajustes, ventana flotante) y es el nombre que trae al nacer. Si alguien le había puesto un nombre propio, se respeta.

## 1.0.103
- **Revisión general del código**: sin errores de sintaxis ni referencias rotas; los datos publicados (eventos, equipo, noticias, anuncios, administradores, nicks) pasan una prueba nueva que comprueba formato, nicks, fechas, enlaces https e imágenes existentes.
- **Revisión de nicks por turnos**: con más de 150 nicks se revisan primero los nuevos y luego los más antiguos, en vez de dejar fuera a los últimos. Ya no se publican cambios innecesarios (solo se avisa a todos cuando hay un cambio real).
- **Aviso de contenido nuevo** respeta «compartir uso»: con esa opción apagada lee el aviso directo del repositorio, sin contactar al Worker.
- **Rendimiento**: la mascota deja de recalcular su posición cuando la ventana está en segundo plano. Se evita abrir dos veces el nacimiento de PX.
- Política de privacidad actualizada (IA de PX solo para administradores, datos locales de PX, avisos de contenido).

## 1.0.102
- **Cambios del administrador, casi al instante**: cuando publicas algo (evento, modpack, noticia, ajustes), los demás launchers lo reciben en unos 20 segundos en lugar de hasta 10 minutos. El launcher consulta un aviso diminuto del Worker cada 20 s y, si cambió, recarga los datos. Además el reloj normal de ajustes remotos baja de 10 a 3 minutos. El aviso se guarda automáticamente al publicar (sin claves extra).

## 1.0.100
- **Skin secreta «Sombra» para PX** (solo con el modo administrador activo): un encapuchado oscuro con ojos rojos brillantes, una X roja en el pecho, mangas rayadas, un resplandor rojo bajo los pies y brasas que suben. Se elige en «Cuidar a PX» y también aparece en la ventana flotante sobre Minecraft. Los demás usuarios no la ven.

## 1.0.99
- **PX te acompaña mientras juegas** (opcional, apagado por defecto, en Ajustes → Apariencia): una ventanita transparente con PX y su accesorio flota en la esquina inferior derecha sobre Minecraft y muestra lo que dice (incluidas sus reacciones a tu partida). Los clics pasan al juego, no roba el foco, solo aparece mientras Minecraft está abierto y se cierra con él. Funciona con el juego en ventana o ventana sin bordes (no con pantalla completa exclusiva).

## 1.0.98
- **Accesorios para PX**: moño, sombrero, bufanda, gafas y corona, dibujados en píxeles como el panda. Se desbloquean subiendo de nivel o con rachas de días y se eligen en «Cuidar a PX».

## 1.0.97
- **PX ve tu partida** (opcional, apagado por defecto, en Ajustes → Apariencia): lee solo el texto del registro de Minecraft, en tu PC, y reacciona cuando mueres (según cómo: lava, caída, creeper…), logras un avance o desafío, entras a un servidor o te mencionan en el chat. No usa IA ni envía nada a internet.

## 1.0.96
- **El nacimiento de PX**: la primera vez que abres el launcher aparece un huevo que se mueve; lo tocas tres veces, PX nace y le pones su nombre. Pasa una sola vez.

## 1.0.95
- **Minijuego «Atrapar estrellas»** con PX (en Cuidar a PX): 20 segundos moviendo el cursor para atrapar estrellas y esquivar rocas. Da cariño y puntos, cansa un poco a PX y guarda tu récord.

## 1.0.94
- **PX cobra vida**: ahora tiene hambre, energía y cariño que bajan con el tiempo. Desde Ajustes → Apariencia → «Cuidar a PX» (o con doble clic sobre PX) le das de comer, juegas, lo acaricias o lo dejas dormir, y le pones nombre. Gana puntos y sube de nivel, lleva una racha de días seguidos y gana puntos extra cuando juegas Minecraft. Si se descuida, te lo hace saber (poco y sin molestar).

## 1.0.93
- **PX con IA solo para administradores**: la charla con IA de la mascota (y su opción en Ajustes) solo aparece con el modo administrador activo. Los demás siguen con las reglas locales de PX.

## 1.0.92
- **Acomodar la foto antes de subirla** (administración): después de elegir una imagen se abre un recuadro para moverla y acercarla, como en Instagram o X; solo se sube lo que ves dentro del cuadro. Aplica a la imagen y el fondo de eventos, banner/logo, foto de perfil del equipo, noticias, anuncios y patrocinadores. También puedes «Subir sin recortar». Las skins no se recortan.
- **Cambios de nombre**: si un jugador cambia su nick de Minecraft, el launcher muestra el nuevo (y por tanto su skin actual) en ganadores, participantes, colaboraciones, comisionados y equipo.
- **Advertencias** (nueva pestaña de administración): revisa los nicks contra Mojang, avisa de quién cambió de nombre o ya no existe, y permite marcarlo como revisado, quitarlo del launcher (nombres inapropiados) o asignarle su nick actual.

## 1.0.91
- **Tema Nova Eclipse**: el antiguo tema secreto de un creador externo pasa a ser un tema de NovaPX para todos (azul noche con rojo). Trae fondo con estrellas y el logo de Nova, **color de selección** rojo, **cursor propio** (flecha con estrella) y **sonidos suaves** al pasar el cursor (un tic musical en botones y un susurro cósmico en tarjetas grandes). Los sonidos se generan en el equipo, solo suenan con este tema y se apagan en Ajustes → Apariencia.
- Se quita el desbloqueo de temas secretos por persona: las menciones a otros creadores quedan solo en los eventos.

## 1.0.90
- **Ajustes**: el botón «Guardar ajustes» solo aparece cuando cambias algo y desaparece al guardar.
- **Eventos**: las portadas rellenan su marco sin bordes difuminados; el desenfoque queda solo en el detalle del evento, detrás de las imágenes que no llenan el cuadro (como los logos verticales). Los enlaces del evento (post de X, tráiler…) van centrados justo debajo de la descripción.
- **Inicio**: la imagen de NovaPX se ajusta al marco sin bordes difuminados, sea cual sea la resolución.

## 1.0.89
- **Clic derecho**: el menú ahora es solo texto, sin emojis de Windows, para que se vea más serio y uniforme.
- **Criaturas pixeladas**: vienen **apagadas por defecto**; quien las quiera las activa en Ajustes → Apariencia.
- **Cabezas 3D**: un poco más pequeñas en Participantes y Ganadores para que las esquinas ya no se salgan del cuadro ni tapen el texto.
- **Administración**: el alta de participantes con nombre queda en pausa (los ya guardados se siguen mostrando).
- Se quitan las menciones a «Proyecto PX»: somos NovaPX.

## 1.0.88
- **Eventos**: los participantes con grupo (como las 4 naciones de RubroCraft Nations) ahora se muestran **separados por grupo**, cada uno con su título, en vez de todos pegados.
- **PX con IA**: ya está publicada y funcionando con Workers AI de Cloudflare (sin clave de pago, con tope diario). Es una IA más sencilla que Claude: sirve para charlar y chistes; si algún día se pone una clave de Anthropic, el mismo servidor pasa a usar Claude solo.

## 1.0.87
- **Eventos**: los participantes (y colaboradores) ahora se ven como la **cabeza del jugador en 3D**, igual que los ganadores, y todas las cabezas 3D del launcher quedan **fijas** (sin balanceo ni giro).
- **PX con IA (opcional, apagado por defecto)**: en Ajustes → Apariencia puedes activar que PX charle contigo con IA (Claude), sea bromista, aprenda gustos y te ayude a entender un error de Minecraft («Revisar mi último error»). Haz clic en PX para abrir su chat. Tiene tope diario de mensajes, no guarda las conversaciones en el servidor, quita tu usuario y claves de los registros antes de enviarlos y guarda lo aprendido solo en tu PC (botón «Olvidar todo»). Sin internet o sin cupo, PX sigue con sus reglas locales.

## 1.0.86
- **Eventos**: añadidos los participantes de RubroCraft Nations (64 jugadores, por nación) y de Cobblemon PX, el evento «PX Play's», y corregidas las fechas de OneBlock Deathmatch y OneBlock 1000 días (eran de 2025). La lista de participantes de un evento ahora admite hasta 80 nombres.

## 1.0.85
- **PX, la mascota, ahora tiene personalidad**: te saluda por tu nick según la hora (y se acuerda de cuánto llevas sin venir), te mira cuando pasas el cursor, salta si le haces clic, se deja acariciar, se duerme si no tocas nada y se despierta al volver. Comenta cuando abres o cierras Minecraft (avisa si jugaste mucho rato o si se cerró con error y te manda a la Consola) y cuando termina de instalarse un modpack. Ya no huye del cursor.
- Todo funciona sin internet y no envía nada: la memoria (visitas, caricias) queda solo en tu PC. Se apaga en Ajustes → Apariencia → «PX, la mascota, habla y reacciona», o con «Criaturas pixeladas».

## 1.0.84
- **NeoForge** (Minecraft 1.20.2 en adelante): el launcher descarga el instalador oficial, elige la versión adecuada y juega modpacks de NeoForge. Antes salían como «no soportados». Función nueva: pruébala y avisa si algún modpack da problemas.
- **Modpacks de CurseForge**: ya se pueden importar los `.zip` descargados de la web de CurseForge (Importar archivo o arrastrándolos). Los mods cuyo autor bloquea las descargas externas se avisan y se omiten. La clave de CurseForge vive en un servidor intermedio, nunca dentro del launcher.
- **Catálogo FTB (Feed The Beast)**: en Explorar modpacks hay un selector Modrinth / FTB para buscar e instalar modpacks de FTB.
- Los modpacks, instancias de Prism/MultiMC/ATLauncher/Modrinth App y `.mrpack` de NeoForge ya se importan (Quilt sigue sin soporte).

## 1.0.83
- Tema secreto «Laos ✦ Edición secreta» (azul noche con rojo): solo aparece en Ajustes → Apariencia para la cuenta premium de LaosOneView (se comprueba su UUID, no el nick) y para los administradores.
- Estela del cursor distinta para cada tema y temporada (copos en Navidad, brasas en Halloween, corazones en San Valentín, pétalos, confeti, chispas, píxeles…) y ráfaga al hacer clic.
- Criaturas pixeladas de diseño propio (conejo, pollito, zorro, pingüino, fantasma, calabaza, abeja y robot Nova) que pasean por abajo según el tema y la temporada; huyen si les acercas el cursor. La mascota de Proyecto PX (el panda rosa de bloques, diseño de @DekerModMaker) pasea siempre con ellas. Se apagan con «Efectos animados» o por separado en Ajustes → Apariencia.

## 1.0.82
- Varias cuentas: guarda cuentas de Microsoft y nicks sin conexión a la vez y cambia entre ellas con un clic en Cuenta → «Tus cuentas». Cada cuenta conserva su skin, amigos y tiempo de juego. «Cerrar sesión» quita solo la cuenta activa.
- Cada modpack puede recordar con qué cuenta se juega (Ajustes del modpack → Cuenta): al pulsar Jugar el launcher cambia solo. Esa elección no se exporta.
- Arreglo: el logo de la barra lateral se veía raro (recuadro punteado y fondo oscuro) por un estilo del editor de patrocinadores que lo pisaba.
- Ventana pequeña: la barra lateral ya no se corta (se compacta según la altura) y el botón de cuenta se ve también en modo compacto.

## 1.0.81
- Actualizaciones en un clic también para shaders y texturas (antes solo mods). La lista muestra el tipo de cada elemento.
- Al abrir el contenido de un modpack, el launcher busca solo las versiones nuevas y las cuenta en el botón «Buscar actualizaciones (N)».

## 1.0.80
- Nueva zona de Publicidad: banners de anunciantes en Inicio y Evento, siempre con la etiqueta «Publicidad». Admin → Publicidad: anunciante, imagen, enlace, texto, fechas, dónde sale y activar/desactivar; se rota entre los anuncios activos.
- Vistas y clics por anuncio (contador anónimo, respeta la opción de compartir uso) visibles en el panel con el porcentaje de clics.

## 1.0.79
- Importación directa desde otros launchers: el launcher busca solo tus instancias de Prism, PolyMC, MultiMC, ATLauncher, CurseForge App y Modrinth App en sus carpetas habituales, las lista con versión, loader y número de mods, y copia las que marques (las originales no se tocan). Las de NeoForge/Quilt salen avisadas como no soportadas.
- "Nuevo perfil" rediseñado al estilo Modrinth: buscador con foco, divisor "o" y una columna de opciones con icono (Asistente, Instalar modpack, Importar archivo, Importar desde otros launchers, Importar una carpeta).
- Biblioteca rediseñada: encabezado con descripción, tarjetas de resumen (modpacks, creados por ti, loader más usado, último jugado), barra de filtros en panel y tarjetas más grandes.

## 1.0.78
- Admin → Noticias rediseñado: tarjeta por noticia con imagen en miniatura, título grande, selector de fecha, texto con contador, enlaces a la vista y vista previa en vivo de cómo se ve en Inicio.

## 1.0.77
- Aviso de actualización rediseñado: tarjeta con icono, barra de progreso con porcentaje y, al terminar, aviso verde con botón para reiniciar e instalar.

## 1.0.76
- Permisos: las instrucciones para colaboradores ahora indican un token **classic** con permiso `public_repo` (GitHub no muestra repositorios ajenos al crear tokens fine-grained). El launcher acepta ambos tipos.

## 1.0.75
- Evento: el hosting, los patrocinadores y los créditos ahora son tres grupos separados. El hosting oficial (por ejemplo Holi Hosting) sale con una tarjeta grande y destacada con botón "Visitar"; los patrocinadores del evento con su logo; los créditos como etiquetas pequeñas.
- Admin → Evento: editor nuevo por grupos con logo en miniatura, rol, enlace y mensaje/promo; el modpack, los datos y la publicación quedan en 4 pasos.
- Compatible con los datos anteriores (se clasifican por su rol).

## 1.0.74
- Permisos rediseñado: tarjetas de personas con cabeza 3D y rol, estadísticas, vista previa del nick al escribir, pasos de invitación en línea de tiempo y confirmación al quitar permiso.
- Paneles de administración: interruptores en lugar de casillas y listas de noticias/recomendados con más espacio.
- Barra superior compacta estilo Modrinth: título en línea, botón de descargas con progreso, estado del juego siempre visible.

## 1.0.73
- Pantalla de inicio rediseñada: portada con brillo y fondo de color, icono del modpack grande con efecto, botón Jugar con destello, secciones con acento, tarjetas de "Continuar" en dos columnas y noticias/amigos más cuidados.

## 1.0.72
- Paneles de administración rediseñados: pestañas con iconos, tarjetas con encabezado e icono, campos y botones más cuidados, barras de acciones fijas.
- Homenaje: sin líneas, tarjeta más limpia; ahora sirve también para quien tuvo que dejar el proyecto (💛 Siempre parte de Nova).

## 1.0.71
- Actualizar mods: ahora es un cuadro con una fila por mod (icono, nombre, versión vieja → nueva) y casillas para elegir cuáles actualizar, con «Marcar todos» y «Quitar todos». Antes era un texto largo con nombres de archivo.

## 1.0.70
- Clic derecho en mundos: duplicar y eliminar (antes de eliminar se guarda un respaldo), y «Activar/Desactivar todo» en el contenido. Solo funcionan en los modpacks que crea el usuario (perfil propio, copia o importado), nunca en los de Modrinth ni en los de eventos; el launcher lo comprueba también por dentro.
- La biblioteca nunca muestra instancias protegidas de eventos.

## 1.0.69
- Clic derecho en todo el launcher: biblioteca de modpacks (jugar, abrir, carpeta, duplicar, exportar, fijar arriba, ocultar, eliminar; en el fondo: nuevo perfil, importar, mostrar ocultos), mods/shaders/texturas (activar o desactivar, copiar nombre, quitar; en el fondo: cargar, explorar, activar o desactivar todo), mundos, skins guardadas y eventos del administrador (editar, duplicar, eliminar).
- Detalle del modpack rediseñado: cabecera con banner difuminado de su icono, fichas (versión, loader, origen, último juego, cuántos mods/shaders/texturas y peso), pestañas subrayadas, etiquetas de tipo y de desactivado, y ajustes en tarjetas con barra de acciones fija.
- Skins: la fila de capas ya no se sale de la tarjeta al ocultarla.

## 1.0.68
- Amigos con solicitudes: envías una solicitud por nick y la otra persona la acepta o rechaza; solo entonces ven el estado del otro.
- Estado en línea arreglado: ahora se guarda en el servidor (antes se perdía al reiniciarse y salía "Desconectado"); también muestra "Activo hace…". El latido es cada minuto y también al iniciar sesión.
- Chat entre amigos: botón 💬 con aviso de mensajes nuevos y ventana de conversación.
- Cada instalación usa un token secreto para que nadie pueda hacerse pasar por tu nick. Los amigos guardados antes se convierten en solicitudes automáticamente.
- Cabezas de jugadores en 3D (ganadores del historial, administración y amigos) y "Comisionado por" muestra la cabeza 3D de su nick a la derecha (campo nuevo en el editor de eventos).

## 1.0.67
- Historial rediseñado: las imágenes ahora rellenan la tarjeta (fondo difuminado, sin barras negras), evento destacado, estadísticas, filtro por año y tarjetas con hover.
- Administración › Eventos: tarjetas con portada, ganadores y avisos, búsqueda y botón de evento nuevo.

## 1.0.66
- **Perfil del Equipo rediseñado**: al pulsar a alguien se abre una tarjeta con banner (con su foto difuminada), foto con aro de color, nombre, @nick, rol, presentación en cita, enlaces como botones con su icono y botón «Copiar nick». Los destacados llevan aro dorado y los homenajes un diseño propio.
- **Equipo en Administración rediseñado**: cada persona es una tarjeta plegable con su foto, rol y etiquetas; al abrirla se edita por secciones (datos, presentación con contador, foto con vista previa, skin, enlaces, etiquetas). A la derecha, una vista previa en vivo de cómo se verá su perfil. Buscador, contadores, botones ↑↓ y arrastrar para ordenar (el arrastre no funcionaba antes).
- Al abrir la pestaña Equipo se vuelve a pedir lo publicado, para ver al instante los cambios que hizo otra persona del equipo.

## 1.0.65
- **Idiomas con banderas**: el selector de Ajustes → Idioma ahora son tarjetas con la bandera de cada país. Nuevos idiomas: Português, Français, Deutsch, Italiano, Русский y 日本語 (además de Español y English). Las banderas son dibujos propios, así se ven bien también en Windows. Lo que aún no esté traducido sigue saliendo en español.
- **Ajustes rediseñado**: cabecera con tu perfil y resumen (memoria, Java, idioma y tema) con atajos, cada sección con su icono y descripción, interruptores en lugar de casillas, atajos de memoria (2/4/6/8 GB) y de resolución de ventana, y una barra de guardado fija que avisa de los cambios sin guardar.

## 1.0.64
- **10 temas nuevos** de lo que está en tendencia: Catppuccin, Tokyo Night, Dracula, Rosé Pine, Synthwave, Cyberpunk, Sakura (claro), Deep Dark, Nether y The End. Cada uno trae su paleta, su fondo y su color principal propio (puedes cambiar el color después).
- Los administradores también pueden poner cualquiera de ellos como tema por defecto de todos los jugadores.
- Arreglo: en los temas claros el botón «Próximo evento» del bloque de Inicio se leía mal.

## 1.0.63
- **Inicio**: el bloque grande ahora es de tu modpack reciente (su imagen, nombre, última partida y JUGAR). El evento ya no tapa tu modpack: en «Continuar» va después de tus modpacks, salvo que esté activo.
- **Skins**: la fila de capas ya no se sale de la pantalla por la derecha.
- **Admin**: «Editar evento» ordenado en tarjetas (datos, resultado, comisionado, enlaces, personas) con botones siempre visibles; los miembros del equipo ahora son tarjetas con avatar, roles y opciones tipo etiqueta.

## 1.0.62
- **Crear instancia rediseñado como asistente**: tarjetas por tipo de perfil (Nova, Fabric, Forge, OptiFine, Vanilla) con descripción, buscador y lista de todas las versiones, iconos rápidos, vista previa en la cabecera y resumen con la versión de Java. Los tipos que no funcionan en esa versión (Fabric/Nova antes de 1.14) se bloquean solos. Si no escribes nombre, se pone uno automático.

## 1.0.61
- **Fechas de temporadas corregidas** (calendario de Ecuador): San Valentín 7–14 feb, Carnaval (se calcula cada año según la Pascua), Día de la Madre (semana del 2.º domingo de mayo), 10 de Agosto 1–10 ago, Halloween 15 oct–2 nov, Navidad 1–26 dic, Año Nuevo 27 dic–6 ene. Fuera de esas fechas no hay decoración (antes la Navidad empezaba el 1 de noviembre).
- Arreglo: una marca de conflicto de git olvidada en los estilos hacía que la imagen de la instancia en Admin saliera enorme y tapara el texto.
- Inicio: el arte del evento se ve completo y el botón JUGAR pasa abajo a la izquierda.

## 1.0.60
- Los perfiles **Nova** ahora instalan también **Nova Client** (mod propio, repo javierroman94/Nova-Client): menú en el juego con Shift derecho y módulos FPS, CPS, coordenadas, teclas, armadura y zoom (tecla C). Por ahora solo para Minecraft 1.21.1.

## 1.0.59
- Pantalla de carga animada: órbitas, halo giratorio, partículas, barra con flujo de color y mensajes de estado.
- Crear instancia: nuevo perfil **Nova** (Fabric + Sodium, Lithium, FerriteCore, ModernFix, Entity Culling, ScalableLux, Iris… basado en packs optimizados como Keo Optimized), opción **OptiFine** (perfil Forge + .jar oficial que añade el jugador) y casilla para ver también snapshots.

## 1.0.58
- **Discord y X desde Admin → Control**: guarda el webhook de tu canal de Discord (cifrado, nunca se muestra) y el launcher puede avisar solo cuando publiques una noticia nueva o cambies/publiques el evento. También hay un mensaje manual y el botón "Compartir en X", que abre X con el texto listo (sin claves de API ni costo).
- Los avisos no mencionan a @everyone ni a roles aunque el texto lo lleve.

## 1.0.57
- **Explorar como Modrinth**: pestañas Modpacks, Mods, Texturas y Shaders. En las tres últimas pulsas "Instalar en…", eliges la instancia y se instala la versión compatible (con sus dependencias).
- **Skins**: ya no falla si Mojang devuelve las capas incompletas, y el aviso de cuenta no premium tiene su espacio.
- **Admin**: el campo de enlace del anuncio tiene el mismo estilo que los demás, las tarjetas de Control ya no se pegan y las casillas del equipo muestran su texto (Destacado, Homenaje).

## 1.0.56
- **Amigos y estado en línea**: en Inicio añade el nick de un amigo y verás si está en línea, jugando o desconectado. La lista se guarda solo en tu equipo. Aparecer en línea usa el mismo permiso de "Compartir uso" de Ajustes; si lo apagas, no apareces.
- El Worker de Cloudflare ahora incluye el servicio de estado (en memoria, sin gastar escrituras de KV).
- Todavía no hay chat: requiere moderación y lo dejamos para después.

## 1.0.55
- **Explorar con filtros** (como el Centro de contenido): loader (Fabric, Forge, NeoForge, Quilt), versión del juego y orden (descargas, seguidores, nuevos, actualizados).
- **Pantalla de entrada** en dos columnas con las ventajas del launcher, botón de Microsoft y opción sin premium.
- **Barra lateral compacta** (solo iconos) con botón en la parte baja; se recuerda tu elección.
- Arreglado el icono del modpack que se encimaba en Admin y un buscador de Ajustes duplicado.

## 1.0.54
- **Inicio rediseñado (Launchpad)**: saludo con tu nombre, contador de jugadores en línea, portada grande con el banner del evento entero y botón JUGAR para tu último modpack.
- Las novedades ahora se muestran como tarjetas con imagen.

## 1.0.53
- **Imágenes de eventos completas**: el banner de Inicio, las noticias y las imágenes de eventos ya no se recortan (se ven enteras, con fondo difuminado).
- **Nuevo perfil**: asistente con cuatro opciones (Asistente, Instalar modpack, Importar archivo, Desde otros launchers) y buscador, inspirado en Lunar.
- **Versiones populares** en forma de cuadrícula al crear una instancia.
- **Buscador en Ajustes** para encontrar rápido cada opción.

## 1.0.52
- **Más rápido**: los datos del evento se descargan una sola vez al abrir (antes se repetían), con espera máxima de 4 s si GitHub tarda; la lista de mods se muestra al instante cuando no cambió.
- **Estado del evento**: en Admin hay botones Próximamente / Activo / Finalizado que cambian el estado al momento, sin volver a subir los mods.
- **Contador de la comunidad** en Inicio (jugadores activos hoy y total), con cifras públicas sin nombres.
- Incluye la dirección del contador de Cloudflare para que empiece a registrar usuarios.

## 1.0.50
- **Skins que no cargaban**: si Mojang limita o falla, el launcher reintenta y usa servicios alternos; un fallo ya no se recuerda 10 minutos.
- **Finalizar evento**: botón "Finalizar evento" en el panel de administración (publica el evento como finalizado de un clic).
- **Evento**: se quitó "Ver mods del evento". Nuevo apartado de **patrocinadores y créditos** ("Servidor hospedado por…", "Evento creado por…") con nombre, enlace, logo y texto; se edita desde Admin y, sin datos, muestra un espacio "Tu marca aquí".

## 1.0.49
Correcciones del tablero de pruebas:
- **Equipo**: al hacer clic en una persona ya no se congela la pantalla (la ventana de información estaba dentro de una pestaña oculta).
- **Eventos**: al publicar, el administrador elige el estado (Próximamente, Activo o Finalizado) y puede subir el banner y el logo del evento; Inicio los muestra y marca "Evento finalizado" cuando corresponde.
- **Skins guardadas**: cada skin se ve con el cuerpo completo en 3D (girable), con su capa si se guardó con una, su nombre editable y botón Usar.

## 1.0.48
Cambios pedidos desde el tablero de pruebas:
- **Eventos**: los ganadores salen solo como cabezas en una fila horizontal; nuevo recuadro "Comisionado por…" (va primero y abre el canal de quien comisionó); botones de tráiler, tweet o póster; fondo propio para la publicación del evento. Los colaboradores se ven en pequeño.
- **Skins**: la capa se guarda junto con la skin y se vuelve a poner al usarla; puedes ponerle nombre a cada skin al guardarla y cambiarlo después (clic en el nombre); las capas se muestran en una fila plegada con una flecha para desplegarlas todas.

## 1.0.47
- **Skins**: el visor 3D ya no se anima, solo gira con el mouse. La skin que tienes puesta en tu cuenta premium se guarda sola en tu lista (Mojang no da el pasado, así que el historial se arma desde ahora).
- **Sin premium, sin Steve**: eliges una skin local que se ve en el launcher y, en Fabric y Forge, dentro del juego mediante el mod CustomSkinLoader (solo la ve quien la usa). El administrador también puede subir una skin PNG para personas del Equipo y de los eventos que no tengan cuenta premium.
- **Comunidad**: logos reales de Discord, YouTube, X, Twitch, TikTok, Instagram, GitHub y Facebook; la web de Nova PX usa el logo del launcher.
- **Intro animada**: el logo aparece con anillos de luz y destello, y se cierra cuando el launcher termina de cargar. Se puede desactivar en Ajustes > Apariencia o saltar con un clic.
- **Más temporadas**: San Valentín, Carnaval, Día de la Madre y 10 de Agosto, con su decoración y un banner en Inicio.

## 1.0.46
- **Anuncios con imágenes y enlaces**: las noticias pueden llevar imagen y varios botones de enlace; la franja global puede llevar imagen y un texto propio en el botón. Se editan en el panel administrador.

## 1.0.45
Correcciones y mejoras pedidas en el tablero de pruebas:
- Inicio: las miniaturas de eventos ya no muestran ganadores (se ven al abrir el evento). Enlaces de la comunidad grandes, con icono y brillo.
- Se quitó la imagen de fondo personalizada. "Ver mods del evento" ahora es solo para administradores.
- Skins: nombres Default / Slim; elegir una capa ya no borra la skin cargada; **skins guardadas** con cambio de un clic.
- Modpacks: el filtro de tipo filtra de verdad y muestra un mensaje si no hay nada; confirmaciones con la estética del launcher; la descarga de texturas ya no deja el aviso colgado.
- Ventana: la barra superior sigue el estilo elegido (Windows). Los diálogos grandes tienen botón ✕. Signo "?" centrado. Sin la línea que cortaba la skin en Equipo.
- Equipo: clic en un miembro abre su **perfil** (foto, nombre, presentación y enlaces).
- Botones laterales del mouse: atrás y adelante.

## 1.0.44
- **Modo streamer**: oculta tu nick manualmente o automáticamente al detectar OBS, Streamlabs, etc.
- **Ajustes rediseñados** al estilo Discord (buscador, perfil, grupos).
- **Modpack del evento bloqueado**: se quitan mods/resourcepacks/shaders añadidos o modificados (se puede desactivar por evento).
- **Colaboradores de GitHub**: invita admins desde el panel para que sus cambios salgan con su nombre, sin compartir tu token.
- Los usuarios premium deben volver a iniciar sesión a los 30 días; los no premium quedan permanentes.
- **Equipo y eventos**: enlaces (redes/portafolio) por persona, participantes con nombre y colaboradores con skin y enlaces.

## 1.0.43
- Lo que publicas desde el panel (equipo, noticias, eventos, evento, configuración) se ve **al instante** en tu launcher.
- Todos los launchers abiertos se actualizan solos cada 3 minutos y al volver a la ventana, sin tener que reiniciarlos.

## 1.0.42
- **Homenaje en Equipo**: una persona puede marcarse como homenaje (🕊) en el panel administrador; aparece en una tarjeta grande y dorada arriba de todo, con su skin 3D, años y un mensaje.

## 1.0.41
- **Panel administrador ampliado**: nuevas secciones Apariencia, Ajustes, Control, Recomendados y Estado. Cambia nombre, tema, temporada, color, bienvenida, enlaces, RAM por defecto, anuncio global, mantenimiento, versión mínima y funciones sin reinstalar (`data/launcher.json`).
- **Más interactivo**: vista previa en vivo, arrastrar y soltar (equipo, noticias, eventos, recomendados), historial con restauración de versiones, botón Deshacer y borradores que se recuperan.

## 1.0.40
- Vuelve el launcher **Nova PX** (diseño, nombre y logo de la 1.0.34). Se retiran la marca Sagitta, las comunidades por código y la portada nueva.

## 1.0.34
- Nuevo diseño **Nova Neón** (futurista y animado) como tema por defecto.
- Decoración de temporada automática: Halloween, Navidad (nieve y luces) y Año Nuevo (confeti).
- Paquetes de idioma en Ajustes, con inglés incluido y carpeta para añadir más.

## 1.0.33
- Animación de inicio nueva: sobria y de menos de 2 segundos.
- Guía sobre el registro de una app de Microsoft (`docs/MICROSOFT.md`).

## 1.0.32
- Estado del servidor de cada modpack (activo y jugadores conectados) leyendo su `servers.dat`. La IP nunca se muestra.

## 1.0.31
- Los modpacks importados buscan su icono en Modrinth; se puede poner o quitar una imagen propia por instancia.

## 1.0.30
- Tarjeta de progreso global al importar, instalar o publicar. Las descargas se reintentan hasta 4 veces.

## 1.0.29
- El token de administrador se valida con una escritura real (los permisos que informa GitHub son los del usuario, no los del token).

## 1.0.28
- Asistente de primer uso: cuenta, RAM recomendada y resumen.

## 1.0.27
- Ajustes con menú lateral y temas Oscuro, Claro y OLED.
- Editor de eventos en el modo administrador, con imagen y ganadores con skin 3D.

## 1.0.26
- Diseño renovado: barra superior con historial, «Continuar jugando», recientes y biblioteca con orden, agrupación y filtros.

## 1.0.25
- Contador de usuarios opcional con Cloudflare Worker y pestaña Admin › Usuarios.

## 1.0.22 – 1.0.24
- Panel de administración en 3 pasos: publicar un evento con un botón (mods cifrados + manifest).
- El modo administrador solo aparece para cuentas premium autorizadas.
- Se quita CurseForge.

## 1.0.18 – 1.0.21
- Instancias propias, ajustes por modpack, duplicar, respaldos de mundos y actualización de mods.
- Importar de Prism/MultiMC, CurseForge App y Modrinth; exportar `.novapx`.
- Modpacks recomendados y pestaña de capturas.

## 1.0.1 – 1.0.17
- Sesión recordada, equipo con skins 3D, instancias por evento, Discord Rich Presence, consola con diagnóstico, historial de eventos y biblioteca de modpacks de Modrinth.
