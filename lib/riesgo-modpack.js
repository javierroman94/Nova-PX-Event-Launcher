'use strict';
// Antes de importar un modpack desde un archivo: ¿trae programas o mods DENTRO del archivo?
// Lo que se baja de Modrinth o CurseForge se comprueba con su huella; lo que viene metido en el zip no se puede
// comprobar con nadie, así que el launcher avisa y pide confirmación (como la Modrinth App desde 2026).
const CODE_RE = /\.(jar|exe|dll|so|dylib|bat|cmd|ps1|vbs|msi|scr|com|sh|command|app)$/i;

// zip: el lector de lib/zip.js. Devuelve { bundled: [nombres], total } con los archivos de código del zip.
function revisarZip(zip) {
  const bundled = [];
  for (const name of zip.names()) {
    if (name.endsWith('/')) continue;
    if (CODE_RE.test(name)) bundled.push(name);
  }
  return { bundled, total: bundled.length };
}

// Texto del aviso. Muestra como mucho 5 nombres (solo el nombre del archivo, sin la ruta del zip).
function aviso(report) {
  if (!report || !report.total) return '';
  const names = report.bundled.slice(0, 5).map((n) => String(n).split('/').pop().slice(0, 80));
  const more = report.total > names.length ? `\n…y ${report.total - names.length} más.` : '';
  return `Este modpack trae ${report.total === 1 ? '1 archivo de código' : `${report.total} archivos de código`} dentro del archivo ` +
    'que el launcher no puede comprobar con Modrinth ni con CurseForge:\n\n' +
    names.map((n) => `• ${n}`).join('\n') + more +
    '\n\nInstálalo solo si confías en quien te lo pasó. Un mod puede hacer lo mismo que cualquier programa de tu PC.';
}

module.exports = { CODE_RE, revisarZip, aviso };
