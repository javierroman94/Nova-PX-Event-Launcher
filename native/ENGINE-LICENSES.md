# Licencias de motores — fase 3

Revisión 2026-12-11. NOVA PX mantiene MIT. Horizon se fija exclusivamente en v0.2.97: el LICENSE y README de ese tag declaran MIT. Conservar copyright y licencia si se redistribuye su software; no extender MIT a recursos de Minecraft. Una actualización de Horizon exige revisar nuevamente el tag y las dependencias.

- Horizon: https://github.com/horizon-rust/horizon/blob/v0.2.97/LICENSE
- Requisitos: https://github.com/horizon-rust/horizon/blob/v0.2.97/packaging/PLAY.txt
- Temurin: https://adoptium.net/what-we-do — GPLv2 con excepciones aplicables a OpenJDK.
- Zulu: https://www.azul.com/articles/azul-zulu-vs-eclipse-temurin/ — GPLv2 con Classpath Exception. Revisar avisos del paquete exacto.
- Minecraft: https://www.minecraft.net/en-us/eula y https://www.minecraft.net/en-us/usage-guidelines — no redistribuir archivos del juego ni recursos derivados de Horizon. Exigir copia legítima y autorización local; un hash no demuestra propiedad.

## Puerta de distribución

Revisión preliminar de licencias de motores completada. No equivale a auditoría de todos los componentes ni autorización de publicación. Antes de distribuir: revisar inventario LICENSE-INVENTORY.md, licencias transitivas, avisos de cada binario y paquete exacto, obligaciones de código fuente cuando correspondan, contenido de instaladores y ausencia de recursos del juego. Mantener Horizon experimental y Java predeterminado. Pendientes evidencia de preparación real y arranque/cierre de ambos motores. No fusionar ni publicar automáticamente.
