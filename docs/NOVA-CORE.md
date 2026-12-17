# Nova Core: primera fase

GET `/api/v1/servers` en el Worker existente devuelve `{schemaVersion:1, servers:[]}`. Cada futura entrada tendrá `id`, `name`, `address` (dirección pública del juego) y `mc` (versión compatible). El catálogo queda vacío hasta validar y desplegar un servidor real. No se publican tokens, IP de administración ni datos de jugadores. No acepta escrituras.

La siguiente fase conecta el catálogo al flujo de servidores recomendados del Launcher, conservando la validación de redes privadas y el ping directo. Nova Client puede usar el mismo contrato sin credenciales administrativas. No sustituye OAuth de Microsoft. No hay D1 ni infraestructura nueva en esta fase.

Antes de habilitar entradas, verificar el dominio público, la versión de Minecraft, el ping y el inicio de sesión real. Revisar npm test, npm run lint, npm run smoke y el preview del Worker antes de fusionar.
