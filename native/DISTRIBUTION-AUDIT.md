# Auditoría preliminar de distribución — NOVA PX 2.0

Base revisada: 121c056, rama revision-nova-rust-core, 11/12/2026.

## Dependencias

El package-lock.json declara 89 entradas de paquetes no marcadas dev, excluida la raíz. Todas declaran licencia: MIT 71; Apache-2.0 5; BSD-3-Clause 3; ISC 3; una de cada Python-2.0, (AFL-2.1 OR BSD-3-Clause), MIT/X11, BlueOak-1.0.0, 0BSD, Unlicense y BSD-2-Clause. No es un inventario del binario instalado. Verificar textos, copyright, elección de licencia dual y componentes Electron/Chromium incluidos por el empaquetador.

El inventario Rust existente registra 165 entradas native y 460 native-desktop, con plataformas alternativas y posibles duplicados entre ambos. Revisar vigencia de hashes de Cargo.lock antes de publicación. En particular: cssparser, cssparser-macros, dtoa-short, option-ext y selectors (MPL-2.0); ring (Apache-2.0 AND ISC); ICU/Unicode y raíces de certificados CDLA. Verificar obligaciones por componente efectivamente distribuido y modificaciones, no asumir que una licencia global MIT las sustituye.

## Empaquetado

package.json permite main.js, preload.js, config/**, lib/**, data/**, renderer/**, build/icon.png y CHANGELOG.md, además de componentes incluidos por electron-builder. Los patrones amplios requieren inspeccionar el contenido real. No se inspeccionaron instaladores ni se obtuvo configuración Tauri en native-desktop/src-tauri/tauri.conf.json (ruta no encontrada); localizar configuración efectiva antes de aprobar distribución nativa.

## Criterios obligatorios previos a publicación

- Generar inventario de dependencias y avisos de terceros por plataforma desde versiones exactas.
- Incluir licencia propia MIT y textos/avisos de terceros aplicables; verificar obligaciones de fuente de MPL y runtimes.
- Inspeccionar instaladores desempaquetados y descartar credenciales, claves privadas, archivos de usuario, JAR de Minecraft, assets derivados, caches y recursos sin permiso.
- Verificar licencia y procedencia de mods, imágenes, fuentes y demás recursos empaquetados; no asumir permiso por disponibilidad pública.
- Verificar paquetes Java/Horizon exactos y conservar avisos correspondientes si se distribuyen. Preferir descarga autorizada independiente cuando corresponda.
- Registrar plataforma, hash del instalador, inventario y resultados; no publicar automáticamente.

Estado: revisión preliminar de metadatos y reglas Electron completada. Auditoría de artefactos reales, avisos completos, configuración nativa y validación jurídica final pendientes. No equivale a aprobación de distribución ni a cierre de fase 3.


## Automated distribution review (experimental branch)

The `Nova distribution review` workflow builds only an unpacked Linux x64 application with `--publish never`. It uploads review reports, not installers or game assets. The npm collector includes complete MIT grants found in README; missing notices remain release blockers. The Cargo collector inventories resolved external crates and preserves available license files. Electron and Chromium notices are copied from the installed runtime. The ASAR inspector checks archive metadata and filenames, not arbitrary embedded content; manual asset provenance review and platform installer verification remain necessary.

To reproduce after installing locked dependencies:

```sh
node tools/third-party-notices.js > npm-notices.txt
cargo metadata --locked --format-version 1 --manifest-path native/Cargo.toml > native-metadata.json
node tools/collect-rust-notices.js native-metadata.json > rust-notices.json
node node_modules/electron/install.js
node node_modules/electron-builder/cli.js --linux --x64 --dir --publish never
node tools/audit-unpacked.js dist/linux-unpacked
```

Do not publish with outstanding notice gaps. Windows/macOS installer inspection, combined distribution notices, source obligations and authorized Java/Horizon gameplay evidence are still required before issue #99 closure. A green development CI or Linux filename audit is not a release approval.

## Phase 3 consolidated acceptance boundary — 2026-12-12

Evidence: distribution run 48974627751 (all three unpacked platform jobs successful), notice run 48970460317 (seven reviewed upstream grants accepted), and native/NOTICE-REVIEW-PENDING.md. The full-source register has 29 unresolved entries: 26 Rust desktop and 3 npm; native Rust reports zero unresolved. No waiver is granted.

The actual Tauri configuration is native-desktop/tauri.conf.json; bundle.active=false and Cargo publish=false. The preview is not an approved distributable. Electron packaging is a separate target. Do not enable Tauri bundling or publish preview binaries until its obligations are resolved. Ten SDK entries are absent from the three filtered target resolutions, which does not establish absence in every binary, source release or macOS x64 target. Keep them in the full-source register.

The remaining release blockers are exact npm notices for checksum, lazy-val and tr46; remaining Rust obligations if native desktop is distributed; asset provenance and actual installer inspection; authorized local preparation and startup/shutdown for both engines. Record commit, platform, engine/version, result and sanitized error category only. No game files or credentials in CI. The issue #99 acceptance criteria remain mandatory; no merge, publication or phase 4 transition.
